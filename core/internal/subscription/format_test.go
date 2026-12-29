package subscription

import (
	"encoding/base64"
	"encoding/json"
	"errors"
	"net/url"
	"strings"
	"testing"
)

func TestParseAndDetectFormat(t *testing.T) {
	for input, want := range map[string]Format{
		"": FormatDefault, "default": FormatDefault, "auto": FormatDefault,
		"clash": FormatClash, "Mihomo": FormatClash, "clash-meta": FormatClash,
		"singbox": FormatSingBox, "sing-box": FormatSingBox,
		"singbox-legacy": FormatSingBoxLegacy, "sing-box-old": FormatSingBoxLegacy,
		"surge": FormatSurge, "loon": FormatLoon,
		"v2ray": FormatV2Ray, "base64": FormatV2Ray,
		"quantumultx": FormatQuantumultX, "qx": FormatQuantumultX,
	} {
		got, err := ParseFormat(input)
		if err != nil || got != want {
			t.Errorf("ParseFormat(%q) = %q, %v; want %q", input, got, err, want)
		}
	}
	if _, err := ParseFormat("wireguard"); !errors.Is(err, ErrUnknownFormat) {
		t.Errorf("ParseFormat(wireguard) err = %v", err)
	}
	if got := len(AllFormats()); got != 8 {
		t.Errorf("AllFormats = %d entries, want 8", got)
	}

	for ua, want := range map[string]Format{
		"clash-verge/v2.0":   FormatClash,
		"Mihomo/1.19":        FormatClash,
		"Stash/2.0":          FormatClash,
		"sing-box/1.14.2":    FormatSingBox,
		"sing-box/1.15.0":    FormatSingBox,
		"sing-box/1.13.21":   FormatSingBoxLegacy,
		"sing-box 1.12.0":    FormatSingBoxLegacy,
		"HiddifyNext/2.0":    FormatSingBox,
		"Surge iOS/6.0":      FormatSurge,
		"Loon/3.0":           FormatLoon,
		"Quantumult%20X/1.5": FormatQuantumultX,
		"v2rayNG/1.9":        FormatV2Ray,
		"Shadowrocket/2.2":   FormatV2Ray,
		"Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)": FormatV2Ray,
		"": FormatV2Ray,
	} {
		if got := DetectFormat(ua); got != want {
			t.Errorf("DetectFormat(%q) = %q, want %q", ua, got, want)
		}
	}
}

// Every concrete format must carry the node name (flag + space + Chinese),
// host, port, UUID, WS path and SNI — and never the word Firefox.
func TestGenerateAllFormats(t *testing.T) {
	group := testGroup()
	formats := []Format{
		FormatClash, FormatSingBox, FormatSingBoxLegacy,
		FormatSurge, FormatLoon, FormatQuantumultX,
	}
	for _, format := range formats {
		result, err := Generate(group, format, "")
		if err != nil {
			t.Fatalf("Generate(%s): %v", format, err)
		}
		if result.Format != format || result.ContentType != format.ContentType() {
			t.Errorf("Generate(%s) resolved to %s / %s", format, result.Format, result.ContentType)
		}
		body := string(result.Body)
		for _, want := range []string{"🇯🇵 日本", "🇸🇬 新加坡", "jp.example.com", "443", testUUID, "/ws-example"} {
			if !strings.Contains(body, want) {
				t.Errorf("Generate(%s) missing %q:\n%s", format, want, body)
			}
		}
		if strings.Contains(strings.ToLower(body), "firefox") {
			t.Errorf("Generate(%s) contains Firefox:\n%s", format, body)
		}
		if !strings.HasSuffix(body, "\n") {
			t.Errorf("Generate(%s) body lacks trailing newline", format)
		}
	}

	// Default resolves through the User-Agent.
	result, err := Generate(group, FormatDefault, "clash-verge/v2.0")
	if err != nil || result.Format != FormatClash {
		t.Errorf("default+clash UA = %s, %v", result.Format, err)
	}
	result, err = Generate(group, "", "sing-box/1.13.0")
	if err != nil || result.Format != FormatSingBoxLegacy {
		t.Errorf("empty+old sing-box UA = %s, %v", result.Format, err)
	}
	if _, err := Generate(group, Format("nope"), ""); !errors.Is(err, ErrUnknownFormat) {
		t.Errorf("unknown format err = %v", err)
	}
}

func TestGenerateClashStructure(t *testing.T) {
	result, err := Generate(testGroup(), FormatClash, "")
	if err != nil {
		t.Fatal(err)
	}
	body := string(result.Body)
	for _, want := range []string{
		"proxies:\n",
		`name: "🇯🇵 日本"`,
		"type: vless",
		`server: "jp.example.com"`,
		"port: 443",
		"network: ws",
		"tls: true",
		`servername: "jp.example.com"`,
		"ws-opts:",
		`path: "/ws-example"`,
		`Host: "jp.example.com"`,
		"proxy-groups:",
		`name: "东亚"`,
		"type: select",
		"type: url-test",
		`rules:` + "\n" + `  - "MATCH,东亚"`,
	} {
		if !strings.Contains(body, want) {
			t.Errorf("clash output missing %q:\n%s", want, body)
		}
	}
}

func TestGenerateSingBoxNewVsLegacy(t *testing.T) {
	decode := func(format Format) map[string]any {
		t.Helper()
		result, err := Generate(testGroup(), format, "")
		if err != nil {
			t.Fatal(err)
		}
		var config map[string]any
		if err := json.Unmarshal(result.Body, &config); err != nil {
			t.Fatalf("%s is not valid JSON: %v", format, err)
		}
		return config
	}
	dnsServers := func(config map[string]any) []map[string]any {
		t.Helper()
		raw := config["dns"].(map[string]any)["servers"].([]any)
		servers := make([]map[string]any, len(raw))
		for i, s := range raw {
			servers[i] = s.(map[string]any)
		}
		return servers
	}

	current := decode(FormatSingBox)
	for _, server := range dnsServers(current) {
		if _, hasAddress := server["address"]; hasAddress {
			t.Errorf("sing-box 1.14+ output must not use legacy DNS address: %v", server)
		}
		if server["type"] == nil {
			t.Errorf("sing-box 1.14+ DNS server lacks type: %v", server)
		}
	}

	legacy := decode(FormatSingBoxLegacy)
	for _, server := range dnsServers(legacy) {
		if _, hasType := server["type"]; hasType {
			t.Errorf("legacy output must not use typed DNS servers: %v", server)
		}
		if server["address"] == nil {
			t.Errorf("legacy DNS server lacks address: %v", server)
		}
	}

	// Outbounds: selector, urltest, two vless nodes, direct.
	outbounds := current["outbounds"].([]any)
	if len(outbounds) != 5 {
		t.Fatalf("outbounds = %d, want 5", len(outbounds))
	}
	var vless map[string]any
	for _, raw := range outbounds {
		if raw.(map[string]any)["type"] == "vless" {
			vless = raw.(map[string]any)
			break
		}
	}
	if vless == nil || vless["tag"] != "🇯🇵 日本" || vless["server"] != "jp.example.com" ||
		vless["server_port"] != float64(443) || vless["uuid"] != testUUID {
		t.Errorf("vless outbound = %v", vless)
	}
	transport := vless["transport"].(map[string]any)
	if transport["type"] != "ws" || transport["path"] != "/ws-example" ||
		transport["headers"].(map[string]any)["Host"] != "jp.example.com" {
		t.Errorf("transport = %v", transport)
	}
	tls := vless["tls"].(map[string]any)
	if tls["enabled"] != true || tls["server_name"] != "jp.example.com" {
		t.Errorf("tls = %v", tls)
	}
	route := current["route"].(map[string]any)
	if route["final"] != "东亚" || route["default_domain_resolver"] != "dns-local" {
		t.Errorf("route = %v", route)
	}
}

func TestGenerateLineFormats(t *testing.T) {
	surge, err := Generate(testGroup(), FormatSurge, "")
	if err != nil {
		t.Fatal(err)
	}
	wantSurge := "🇯🇵 日本 = vless, jp.example.com, 443, username=" + testUUID +
		", tls=true, sni=jp.example.com, ws=true, ws-path=/ws-example, ws-headers=Host:jp.example.com"
	if !strings.Contains(string(surge.Body), wantSurge) {
		t.Errorf("surge output missing %q:\n%s", wantSurge, surge.Body)
	}
	if !strings.Contains(string(surge.Body), "[Proxy Group]\n东亚 = select, 自动选择, 🇯🇵 日本, 🇸🇬 新加坡, DIRECT") {
		t.Errorf("surge group line wrong:\n%s", surge.Body)
	}

	loon, err := Generate(testGroup(), FormatLoon, "")
	if err != nil {
		t.Fatal(err)
	}
	wantLoon := `🇯🇵 日本 = VLESS,jp.example.com,443,"` + testUUID +
		`",transport=ws,path=/ws-example,host=jp.example.com,over-tls=true,tls-name=jp.example.com`
	if !strings.Contains(string(loon.Body), wantLoon) {
		t.Errorf("loon output missing %q:\n%s", wantLoon, loon.Body)
	}

	qx, err := Generate(testGroup(), FormatQuantumultX, "")
	if err != nil {
		t.Fatal(err)
	}
	wantQX := "vless=jp.example.com:443, method=none, password=" + testUUID +
		", obfs=wss, obfs-host=jp.example.com, obfs-uri=/ws-example"
	if !strings.Contains(string(qx.Body), wantQX) ||
		!strings.Contains(string(qx.Body), "tag=🇯🇵 日本") {
		t.Errorf("quantumultx output missing %q:\n%s", wantQX, qx.Body)
	}
}

func TestGenerateV2RayBase64(t *testing.T) {
	result, err := Generate(testGroup(), FormatV2Ray, "")
	if err != nil {
		t.Fatal(err)
	}
	decoded, err := base64.StdEncoding.DecodeString(strings.TrimSpace(string(result.Body)))
	if err != nil {
		t.Fatalf("v2ray body is not base64: %v", err)
	}
	links := strings.Split(string(decoded), "\n")
	if len(links) != 2 {
		t.Fatalf("decoded links = %d, want 2: %q", len(links), decoded)
	}
	link, err := url.Parse(links[0])
	if err != nil {
		t.Fatal(err)
	}
	if link.Scheme != "vless" || link.User.Username() != testUUID ||
		link.Host != "jp.example.com:443" || link.Fragment != "🇯🇵 日本" {
		t.Errorf("link = %v", link)
	}
	query := link.Query()
	for key, want := range map[string]string{
		"encryption": "none", "security": "tls", "type": "ws",
		"host": "jp.example.com", "path": "/ws-example", "sni": "jp.example.com",
	} {
		if got := query.Get(key); got != want {
			t.Errorf("query %s = %q, want %q", key, got, want)
		}
	}
	if strings.Contains(strings.ToLower(string(decoded)), "firefox") {
		t.Errorf("decoded links contain Firefox: %q", decoded)
	}
}

func TestGenerateDuplicateRegionNamesAndDisabledNodes(t *testing.T) {
	group := NewGroup("东亚", []Node{testNode("JP"), testNode("JP"), testNode("JP")})
	disabled := testNode("SG")
	disabled.Disabled = true
	group.Nodes = append(group.Nodes, disabled)

	result, err := Generate(group, FormatClash, "")
	if err != nil {
		t.Fatal(err)
	}
	body := string(result.Body)
	for _, want := range []string{`"🇯🇵 日本"`, `"🇯🇵 日本 2"`, `"🇯🇵 日本 3"`} {
		if !strings.Contains(body, want) {
			t.Errorf("clash output missing deduped name %q:\n%s", want, body)
		}
	}
	if strings.Contains(body, "新加坡") {
		t.Errorf("disabled node leaked into output:\n%s", body)
	}

	// A group named like a node still yields distinct group names.
	colliding := NewGroup("🇯🇵 日本", []Node{testNode("JP")})
	result, err = Generate(colliding, FormatSingBox, "")
	if err != nil {
		t.Fatal(err)
	}
	var config struct {
		Outbounds []struct {
			Tag string `json:"tag"`
		} `json:"outbounds"`
	}
	if err := json.Unmarshal(result.Body, &config); err != nil {
		t.Fatal(err)
	}
	tags := map[string]bool{}
	for _, outbound := range config.Outbounds {
		if tags[outbound.Tag] {
			t.Errorf("duplicate sing-box tag %q", outbound.Tag)
		}
		tags[outbound.Tag] = true
	}
}

func TestGenerateRefusesDisabledAndEmptyGroups(t *testing.T) {
	disabled := testGroup()
	disabled.Enabled = false
	if _, err := Generate(disabled, FormatClash, ""); !errors.Is(err, ErrGroupDisabled) {
		t.Errorf("disabled group err = %v", err)
	}
	if _, err := Generate(NewGroup("空组", nil), FormatClash, ""); !errors.Is(err, ErrNoNodes) {
		t.Errorf("empty group err = %v", err)
	}
	allDisabled := testGroup()
	for i := range allDisabled.Nodes {
		allDisabled.Nodes[i].Disabled = true
	}
	if _, err := Generate(allDisabled, FormatClash, ""); !errors.Is(err, ErrNoNodes) {
		t.Errorf("all-disabled group err = %v", err)
	}
}
