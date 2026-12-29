package subscription

import (
	"encoding/json"
	"fmt"
)

// sing-box config generation. The only difference between the current
// (1.14+) and legacy (1.12–1.13) output is the DNS server format: 1.14
// removed the legacy "address" form, so current configs use typed DNS
// servers and legacy configs keep the old form. Everything else —
// outbounds, route rules with actions, default_domain_resolver — is
// accepted by both ranges.

type sbConfig struct {
	Log       sbLog        `json:"log"`
	DNS       sbDNS        `json:"dns"`
	Inbounds  []sbInbound  `json:"inbounds"`
	Outbounds []sbOutbound `json:"outbounds"`
	Route     sbRoute      `json:"route"`
}

type sbLog struct {
	Level     string `json:"level"`
	Timestamp bool   `json:"timestamp"`
}

type sbDNS struct {
	Servers  []sbDNSServer `json:"servers"`
	Final    string        `json:"final"`
	Strategy string        `json:"strategy"`
}

// sbDNSServer carries both DNS shapes; omitempty keeps exactly one of the
// typed (1.14+) or legacy (1.12–1.13) field sets in the output.
type sbDNSServer struct {
	// Typed form (1.14+).
	Type       string `json:"type,omitempty"`
	Server     string `json:"server,omitempty"`
	ServerPort int    `json:"server_port,omitempty"`
	Path       string `json:"path,omitempty"`
	// Legacy form (1.12–1.13).
	Address string `json:"address,omitempty"`
	// Common.
	Tag    string `json:"tag"`
	Detour string `json:"detour,omitempty"`
}

type sbInbound struct {
	Type       string `json:"type"`
	Tag        string `json:"tag"`
	Listen     string `json:"listen"`
	ListenPort int    `json:"listen_port"`
}

type sbOutbound struct {
	Type string `json:"type"`
	Tag  string `json:"tag"`

	// selector / urltest
	Outbounds []string `json:"outbounds,omitempty"`
	Default   string   `json:"default,omitempty"`
	URL       string   `json:"url,omitempty"`
	Interval  string   `json:"interval,omitempty"`
	Tolerance int      `json:"tolerance,omitempty"`

	// vless
	Server         string       `json:"server,omitempty"`
	ServerPort     int          `json:"server_port,omitempty"`
	UUID           string       `json:"uuid,omitempty"`
	PacketEncoding string       `json:"packet_encoding,omitempty"`
	TLS            *sbTLS       `json:"tls,omitempty"`
	Transport      *sbTransport `json:"transport,omitempty"`
}

type sbTLS struct {
	Enabled    bool    `json:"enabled"`
	ServerName string  `json:"server_name"`
	UTLS       *sbUTLS `json:"utls,omitempty"`
}

type sbUTLS struct {
	Enabled     bool   `json:"enabled"`
	Fingerprint string `json:"fingerprint"`
}

type sbTransport struct {
	Type    string            `json:"type"`
	Path    string            `json:"path"`
	Headers map[string]string `json:"headers"`
}

type sbRoute struct {
	Rules                 []sbRouteRule `json:"rules"`
	Final                 string        `json:"final"`
	AutoDetectInterface   bool          `json:"auto_detect_interface"`
	DefaultDomainResolver string        `json:"default_domain_resolver"`
}

type sbRouteRule struct {
	Action      string `json:"action"`
	Protocol    string `json:"protocol,omitempty"`
	IPIsPrivate bool   `json:"ip_is_private,omitempty"`
	Outbound    string `json:"outbound,omitempty"`
}

func generateSingBox(g Group, nodes []Node, names []string, legacy bool) (string, error) {
	selectName, autoName := groupDisplayNames(g, names)

	var dnsServers []sbDNSServer
	if legacy {
		dnsServers = []sbDNSServer{
			{Tag: "dns-local", Address: "local"},
			{Tag: "dns-remote", Address: "https://1.1.1.1/dns-query", Detour: selectName},
		}
	} else {
		dnsServers = []sbDNSServer{
			{Type: "local", Tag: "dns-local"},
			{Type: "https", Tag: "dns-remote", Server: "1.1.1.1", ServerPort: 443, Path: "/dns-query", Detour: selectName},
		}
	}

	outbounds := make([]sbOutbound, 0, len(nodes)+3)
	selectorMembers := make([]string, 0, len(nodes)+2)
	selectorMembers = append(selectorMembers, autoName)
	selectorMembers = append(selectorMembers, names...)
	selectorMembers = append(selectorMembers, "direct")
	outbounds = append(outbounds, sbOutbound{
		Type: "selector", Tag: selectName, Outbounds: selectorMembers, Default: autoName,
	})
	outbounds = append(outbounds, sbOutbound{
		Type: "urltest", Tag: autoName, Outbounds: append([]string{}, names...),
		URL: urlTestURL, Interval: "3m", Tolerance: 50,
	})
	for i, node := range nodes {
		outbounds = append(outbounds, sbOutbound{
			Type:           "vless",
			Tag:            names[i],
			Server:         node.Host,
			ServerPort:     node.Port,
			UUID:           node.UUID,
			PacketEncoding: "xudp",
			TLS: &sbTLS{
				Enabled:    true,
				ServerName: node.SNI,
				UTLS:       &sbUTLS{Enabled: true, Fingerprint: "chrome"},
			},
			Transport: &sbTransport{
				Type:    "ws",
				Path:    node.WSPath,
				Headers: map[string]string{"Host": node.WSHost},
			},
		})
	}
	outbounds = append(outbounds, sbOutbound{Type: "direct", Tag: "direct"})

	config := sbConfig{
		Log: sbLog{Level: "info", Timestamp: true},
		DNS: sbDNS{Servers: dnsServers, Final: "dns-remote", Strategy: "prefer_ipv4"},
		Inbounds: []sbInbound{
			{Type: "mixed", Tag: "mixed-in", Listen: "127.0.0.1", ListenPort: 2080},
		},
		Outbounds: outbounds,
		Route: sbRoute{
			Rules: []sbRouteRule{
				{Action: "sniff"},
				{Action: "hijack-dns", Protocol: "dns"},
				{Action: "route", IPIsPrivate: true, Outbound: "direct"},
			},
			Final:                 selectName,
			AutoDetectInterface:   true,
			DefaultDomainResolver: "dns-local",
		},
	}
	data, err := json.MarshalIndent(config, "", "  ")
	if err != nil {
		return "", fmt.Errorf("subscription: encode sing-box config: %w", err)
	}
	return string(data) + "\n", nil
}
