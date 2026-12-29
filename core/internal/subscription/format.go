package subscription

import (
	"encoding/base64"
	"fmt"
	"net"
	"net/url"
	"regexp"
	"strconv"
	"strings"
)

// Format is a subscription output format. There are eight: FormatDefault
// (resolved from the client User-Agent) plus seven concrete formats.
type Format string

const (
	// FormatDefault detects the concrete format from the User-Agent.
	FormatDefault Format = "default"
	// FormatClash is a Clash/Mihomo YAML config.
	FormatClash Format = "clash"
	// FormatSingBox is a sing-box 1.14+ JSON config (typed DNS servers).
	FormatSingBox Format = "singbox"
	// FormatSingBoxLegacy is a sing-box 1.12–1.13 JSON config (legacy DNS
	// server "address" form, removed in 1.14).
	FormatSingBoxLegacy Format = "singbox-legacy"
	// FormatSurge is a Surge config.
	FormatSurge Format = "surge"
	// FormatLoon is a Loon config.
	FormatLoon Format = "loon"
	// FormatV2Ray is the base64-encoded list of vless:// share links.
	FormatV2Ray Format = "v2ray"
	// FormatQuantumultX is Quantumult X server lines.
	FormatQuantumultX Format = "quantumultx"
)

// AllFormats lists every format, default first — for building a format
// picker in a panel.
func AllFormats() []Format {
	return []Format{
		FormatDefault, FormatClash, FormatSingBox, FormatSingBoxLegacy,
		FormatSurge, FormatLoon, FormatV2Ray, FormatQuantumultX,
	}
}

// ParseFormat parses a format name (as a panel or query parameter would
// supply it), accepting common aliases. "" means FormatDefault.
func ParseFormat(s string) (Format, error) {
	switch strings.ToLower(strings.TrimSpace(s)) {
	case "", "default", "auto":
		return FormatDefault, nil
	case "clash", "clash-meta", "clashmeta", "mihomo", "meta":
		return FormatClash, nil
	case "singbox", "sing-box", "sing_box", "singbox-new", "sing-box-new":
		return FormatSingBox, nil
	case "singbox-legacy", "sing-box-legacy", "singbox-old", "sing-box-old":
		return FormatSingBoxLegacy, nil
	case "surge":
		return FormatSurge, nil
	case "loon":
		return FormatLoon, nil
	case "v2ray", "base64", "v2rayng", "v2rayn":
		return FormatV2Ray, nil
	case "quantumultx", "quantumult-x", "quantumult", "qx", "quanx":
		return FormatQuantumultX, nil
	default:
		return "", fmt.Errorf("%w: %q", ErrUnknownFormat, s)
	}
}

// ContentType is the HTTP Content-Type to serve the format with. The
// default format has none until resolved; it reports text/plain.
func (f Format) ContentType() string {
	switch f {
	case FormatClash:
		return "text/yaml; charset=utf-8"
	case FormatSingBox, FormatSingBoxLegacy:
		return "application/json; charset=utf-8"
	default:
		return "text/plain; charset=utf-8"
	}
}

var singBoxVersionPattern = regexp.MustCompile(`sing-?box[/\s]v?(\d+)\.(\d+)`)

// DetectFormat picks the concrete format for a client User-Agent. Unknown
// or empty agents get the V2Ray base64 list, the most widely importable
// form. A sing-box agent that reports a version below 1.14 gets the legacy
// format; sing-box-based clients without a version get the current one.
func DetectFormat(userAgent string) Format {
	ua := strings.ToLower(userAgent)
	switch {
	case strings.Contains(ua, "quantumult"):
		return FormatQuantumultX
	case strings.Contains(ua, "loon"):
		return FormatLoon
	case strings.Contains(ua, "surge"), strings.Contains(ua, "surfboard"):
		return FormatSurge
	case strings.Contains(ua, "sing-box"), strings.Contains(ua, "singbox"),
		strings.Contains(ua, "hiddify"), strings.Contains(ua, "karing"),
		strings.Contains(ua, "nekobox"):
		if m := singBoxVersionPattern.FindStringSubmatch(ua); m != nil {
			major, _ := strconv.Atoi(m[1])
			minor, _ := strconv.Atoi(m[2])
			if major < 1 || (major == 1 && minor < 14) {
				return FormatSingBoxLegacy
			}
		}
		return FormatSingBox
	case strings.Contains(ua, "clash"), strings.Contains(ua, "mihomo"),
		strings.Contains(ua, "stash"):
		return FormatClash
	default:
		// v2rayNG/v2rayN, Shadowrocket, Streisand, browsers, anything else.
		return FormatV2Ray
	}
}

// Result is a generated subscription body with its resolved format (never
// FormatDefault) and the Content-Type to serve it with.
type Result struct {
	Format      Format
	ContentType string
	Body        []byte
}

// Generate renders a group in the requested format. FormatDefault (or "")
// resolves through DetectFormat(userAgent); aliases accepted by
// ParseFormat work too. A disabled group is refused with ErrGroupDisabled
// and a group with no enabled nodes with ErrNoNodes, so a caller serving
// subscriptions cannot accidentally publish either.
func Generate(g Group, format Format, userAgent string) (Result, error) {
	resolved, err := ParseFormat(string(format))
	if err != nil {
		return Result{}, err
	}
	if resolved == FormatDefault {
		resolved = DetectFormat(userAgent)
	}
	normalized, err := g.Normalize()
	if err != nil {
		return Result{}, err
	}
	if !normalized.Enabled {
		return Result{}, fmt.Errorf("%w: %q", ErrGroupDisabled, normalized.Name)
	}
	nodes := normalized.ActiveNodes()
	if len(nodes) == 0 {
		return Result{}, fmt.Errorf("%w: %q", ErrNoNodes, normalized.Name)
	}
	names := displayNames(nodes)

	var body string
	switch resolved {
	case FormatClash:
		body = generateClash(normalized, nodes, names)
	case FormatSingBox:
		body, err = generateSingBox(normalized, nodes, names, false)
	case FormatSingBoxLegacy:
		body, err = generateSingBox(normalized, nodes, names, true)
	case FormatSurge:
		body = generateSurge(normalized, nodes, names)
	case FormatLoon:
		body = generateLoon(normalized, nodes, names)
	case FormatV2Ray:
		body = generateV2Ray(nodes, names)
	case FormatQuantumultX:
		body = generateQuantumultX(nodes, names)
	default:
		return Result{}, fmt.Errorf("%w: %q", ErrUnknownFormat, format)
	}
	if err != nil {
		return Result{}, err
	}
	return Result{Format: resolved, ContentType: resolved.ContentType(), Body: []byte(body)}, nil
}

// displayNames returns each node's display name, made unique with a
// " 2", " 3", … suffix when a group holds several nodes in one region
// (client configs key proxies by name, so duplicates would collide).
func displayNames(nodes []Node) []string {
	used := map[string]bool{}
	names := make([]string, len(nodes))
	for i, node := range nodes {
		base := node.Name()
		name := base
		for n := 2; used[name]; n++ {
			name = fmt.Sprintf("%s %d", base, n)
		}
		used[name] = true
		names[i] = name
	}
	return names
}

// groupDisplayNames picks the select-group and auto-test group names for a
// config, keeping them distinct from node names and reserved policies.
func groupDisplayNames(g Group, names []string) (selectName, autoName string) {
	used := map[string]bool{"DIRECT": true, "REJECT": true, "direct": true}
	for _, n := range names {
		used[n] = true
	}
	selectName = g.Name
	for n := 2; used[selectName]; n++ {
		selectName = fmt.Sprintf("%s %d", g.Name, n)
	}
	used[selectName] = true
	autoName = "自动选择"
	for n := 2; used[autoName]; n++ {
		autoName = fmt.Sprintf("自动选择 %d", n)
	}
	return selectName, autoName
}

const urlTestURL = "https://www.gstatic.com/generate_204"

func yamlQuote(s string) string { return strconv.Quote(s) }

func generateClash(g Group, nodes []Node, names []string) string {
	selectName, autoName := groupDisplayNames(g, names)
	var b strings.Builder
	b.WriteString("mixed-port: 7890\nallow-lan: false\nmode: rule\nlog-level: info\n\nproxies:\n")
	for i, node := range nodes {
		fmt.Fprintf(&b, "  - name: %s\n", yamlQuote(names[i]))
		b.WriteString("    type: vless\n")
		fmt.Fprintf(&b, "    server: %s\n", yamlQuote(node.Host))
		fmt.Fprintf(&b, "    port: %d\n", node.Port)
		fmt.Fprintf(&b, "    uuid: %s\n", yamlQuote(node.UUID))
		b.WriteString("    network: ws\n    tls: true\n    udp: true\n")
		fmt.Fprintf(&b, "    servername: %s\n", yamlQuote(node.SNI))
		b.WriteString("    ws-opts:\n")
		fmt.Fprintf(&b, "      path: %s\n", yamlQuote(node.WSPath))
		b.WriteString("      headers:\n")
		fmt.Fprintf(&b, "        Host: %s\n", yamlQuote(node.WSHost))
	}
	b.WriteString("\nproxy-groups:\n")
	fmt.Fprintf(&b, "  - name: %s\n    type: select\n    proxies:\n", yamlQuote(selectName))
	fmt.Fprintf(&b, "      - %s\n", yamlQuote(autoName))
	for _, name := range names {
		fmt.Fprintf(&b, "      - %s\n", yamlQuote(name))
	}
	b.WriteString("      - DIRECT\n")
	fmt.Fprintf(&b, "  - name: %s\n    type: url-test\n    url: %s\n    interval: 300\n    tolerance: 50\n    proxies:\n",
		yamlQuote(autoName), yamlQuote(urlTestURL))
	for _, name := range names {
		fmt.Fprintf(&b, "      - %s\n", yamlQuote(name))
	}
	fmt.Fprintf(&b, "\nrules:\n  - %s\n", yamlQuote("MATCH,"+selectName))
	return b.String()
}

func generateSurge(g Group, nodes []Node, names []string) string {
	selectName, autoName := groupDisplayNames(g, names)
	var b strings.Builder
	b.WriteString("[General]\nloglevel = notify\n\n[Proxy]\n")
	for i, node := range nodes {
		fmt.Fprintf(&b, "%s = vless, %s, %d, username=%s, tls=true, sni=%s, ws=true, ws-path=%s, ws-headers=Host:%s, skip-cert-verify=false, udp-relay=true, tfo=false\n",
			names[i], node.Host, node.Port, node.UUID, node.SNI, node.WSPath, node.WSHost)
	}
	b.WriteString("\n[Proxy Group]\n")
	fmt.Fprintf(&b, "%s = select, %s, %s, DIRECT\n", selectName, autoName, strings.Join(names, ", "))
	fmt.Fprintf(&b, "%s = url-test, %s, url=%s, interval=300, tolerance=50\n", autoName, strings.Join(names, ", "), urlTestURL)
	fmt.Fprintf(&b, "\n[Rule]\nFINAL,%s\n", selectName)
	return b.String()
}

func generateLoon(g Group, nodes []Node, names []string) string {
	selectName, autoName := groupDisplayNames(g, names)
	var b strings.Builder
	b.WriteString("[General]\nskip-proxy = localhost, *.local\n\n[Proxy]\n")
	for i, node := range nodes {
		fmt.Fprintf(&b, "%s = VLESS,%s,%d,%q,transport=ws,path=%s,host=%s,over-tls=true,tls-name=%s,skip-cert-verify=false,udp=true\n",
			names[i], node.Host, node.Port, node.UUID, node.WSPath, node.WSHost, node.SNI)
	}
	b.WriteString("\n[Proxy Group]\n")
	fmt.Fprintf(&b, "%s = select,%s,%s,DIRECT\n", selectName, autoName, strings.Join(names, ","))
	fmt.Fprintf(&b, "%s = url-test,%s,url=%s,interval=300,tolerance=50\n", autoName, strings.Join(names, ","), urlTestURL)
	fmt.Fprintf(&b, "\n[Rule]\nFINAL,%s\n", selectName)
	return b.String()
}

func generateQuantumultX(nodes []Node, names []string) string {
	var b strings.Builder
	for i, node := range nodes {
		// obfs-host doubles as TLS SNI and WS Host in Quantumult X; the
		// SNI wins when they differ (see package documentation).
		fmt.Fprintf(&b, "vless=%s, method=none, password=%s, obfs=wss, obfs-host=%s, obfs-uri=%s, tls-verification=true, fast-open=false, udp-relay=true, tag=%s\n",
			hostPort(node.Host, node.Port), node.UUID, node.SNI, node.WSPath, names[i])
	}
	return b.String()
}

func generateV2Ray(nodes []Node, names []string) string {
	links := make([]string, len(nodes))
	for i, node := range nodes {
		query := url.Values{
			"encryption": {"none"},
			"security":   {"tls"},
			"type":       {"ws"},
			"host":       {node.WSHost},
			"path":       {node.WSPath},
			"sni":        {node.SNI},
		}
		link := url.URL{
			Scheme:   "vless",
			User:     url.User(node.UUID),
			Host:     hostPort(node.Host, node.Port),
			RawQuery: query.Encode(),
			Fragment: names[i],
		}
		links[i] = link.String()
	}
	return base64.StdEncoding.EncodeToString([]byte(strings.Join(links, "\n"))) + "\n"
}

// hostPort joins host and port, bracketing IPv6 literals.
func hostPort(host string, port int) string {
	return net.JoinHostPort(host, strconv.Itoa(port))
}
