package subscription

import (
	"errors"
	"fmt"
	"net"
	"regexp"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"
)

// Sentinel errors. Validation failures wrap ErrInvalidGroup/ErrInvalidNode
// with the offending field in the message.
var (
	ErrNotFound      = errors.New("subscription: group not found")
	ErrAlreadyExists = errors.New("subscription: group already exists")
	ErrInvalidID     = errors.New("subscription: invalid group id")
	ErrInvalidGroup  = errors.New("subscription: invalid group")
	ErrInvalidNode   = errors.New("subscription: invalid node")
	ErrGroupDisabled = errors.New("subscription: group is disabled")
	ErrNoNodes       = errors.New("subscription: group has no enabled nodes")
	ErrUnknownFormat = errors.New("subscription: unknown format")
	ErrCircuitOpen   = errors.New("subscription: keepalive circuit breaker is open")
	ErrInvalidConfig = errors.New("subscription: invalid keepalive config")
)

// Default node values applied by Normalize when fields are left zero.
const (
	DefaultPort   = 443
	DefaultWSPath = "/"
)

// Node is one VLESS-over-WebSocket (TLS) endpoint in a region.
type Node struct {
	Region Region `json:"region"`
	// Host is the server address clients connect to: a hostname or an IP
	// literal (IPv6 without brackets).
	Host string `json:"host"`
	// Port is the server port; 0 means DefaultPort.
	Port int `json:"port"`
	// UUID is the VLESS user ID in canonical hyphenated form.
	UUID string `json:"uuid"`
	// WSPath is the WebSocket path (may carry a query); "" means "/".
	WSPath string `json:"ws_path"`
	// SNI is the TLS server name; "" means Host (Host must then be a
	// hostname, not an IP).
	SNI string `json:"sni"`
	// WSHost is the WebSocket Host header; "" means SNI.
	WSHost string `json:"ws_host,omitempty"`
	// Disabled excludes the node from generated subscriptions. It is the
	// zero-value-friendly spelling: a node is included unless disabled.
	Disabled bool `json:"disabled,omitempty"`
}

// Name is the node's display name: flag + space + Chinese region name.
func (n Node) Name() string { return n.Region.NodeName() }

// Normalize returns a validated copy with defaults filled in: region code
// uppercased and names completed, host/SNI/WS host lowercased, port and WS
// path defaulted, SNI defaulted to a hostname Host, WS host to the SNI,
// UUID lowercased.
func (n Node) Normalize() (Node, error) {
	region, err := n.Region.Normalize()
	if err != nil {
		return Node{}, err
	}
	out := Node{Region: region, Disabled: n.Disabled}

	host := strings.TrimSpace(n.Host)
	if ip := net.ParseIP(host); ip != nil {
		out.Host = ip.String()
	} else {
		out.Host = strings.ToLower(host)
		if !validHostname(out.Host) {
			return Node{}, fmt.Errorf("%w: host %q is not a hostname or IP address", ErrInvalidNode, n.Host)
		}
	}

	out.Port = n.Port
	if out.Port == 0 {
		out.Port = DefaultPort
	}
	if out.Port < 1 || out.Port > 65535 {
		return Node{}, fmt.Errorf("%w: port %d is out of range", ErrInvalidNode, n.Port)
	}

	out.UUID = strings.ToLower(strings.TrimSpace(n.UUID))
	if !validUUID(out.UUID) {
		return Node{}, fmt.Errorf("%w: uuid %q is not a canonical UUID", ErrInvalidNode, n.UUID)
	}

	out.WSPath = strings.TrimSpace(n.WSPath)
	if out.WSPath == "" {
		out.WSPath = DefaultWSPath
	}
	if err := validateWSPath(out.WSPath); err != nil {
		return Node{}, err
	}

	out.SNI = strings.ToLower(strings.TrimSpace(n.SNI))
	if out.SNI == "" {
		if net.ParseIP(out.Host) != nil {
			return Node{}, fmt.Errorf("%w: sni is required when host is an IP address", ErrInvalidNode)
		}
		out.SNI = out.Host
	}
	if !validHostname(out.SNI) {
		return Node{}, fmt.Errorf("%w: sni %q is not a hostname", ErrInvalidNode, n.SNI)
	}

	out.WSHost = strings.ToLower(strings.TrimSpace(n.WSHost))
	if out.WSHost == "" {
		out.WSHost = out.SNI
	}
	if !validHostname(out.WSHost) {
		return Node{}, fmt.Errorf("%w: ws_host %q is not a hostname", ErrInvalidNode, n.WSHost)
	}
	return out, nil
}

// Validate reports whether the node is usable (after normalization).
func (n Node) Validate() error {
	_, err := n.Normalize()
	return err
}

// Group is a named, enable/disable-able set of region nodes that is served
// as one subscription.
type Group struct {
	// ID identifies the group in the store and (by the caller's design) in
	// subscription URLs. Leave it empty on Create to have one generated.
	ID string `json:"id"`
	// Name is the display name, also used as the proxy-group name in
	// generated configs.
	Name string `json:"name"`
	// Enabled gates generation: Generate refuses a disabled group. Use
	// NewGroup to get an enabled group by default.
	Enabled bool `json:"enabled"`
	// AutoRegions makes generation include every currently available
	// region, reconciled at serve time; RegionCodes then only preserves
	// the manual selection for when the switch is turned back off.
	AutoRegions bool `json:"auto_regions,omitempty"`
	// RegionCodes is the manual selection stored by reference. Nodes is
	// the materialized cache of that selection (node links, fallback
	// when the live region list or node env is unavailable).
	RegionCodes []string `json:"region_codes,omitempty"`
	Nodes       []Node   `json:"nodes"`

	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

// NewGroup returns an enabled group with the given name and nodes. The ID
// is left empty for the store to generate.
func NewGroup(name string, nodes []Node) Group {
	return Group{Name: name, Enabled: true, Nodes: nodes}
}

// Normalize returns a validated copy: name trimmed, every node normalized.
// The ID is checked when present but is not generated here (the store does
// that); timestamps are passed through untouched.
func (g Group) Normalize() (Group, error) {
	out := g
	out.ID = strings.TrimSpace(g.ID)
	if out.ID != "" {
		if err := ValidateID(out.ID); err != nil {
			return Group{}, err
		}
	}
	out.Name = strings.TrimSpace(g.Name)
	if out.Name == "" {
		return Group{}, fmt.Errorf("%w: name is required", ErrInvalidGroup)
	}
	if err := validateDisplayName(out.Name); err != nil {
		return Group{}, fmt.Errorf("%w: name: %v", ErrInvalidGroup, err)
	}
	seen := map[string]bool{}
	out.RegionCodes = nil
	for _, code := range g.RegionCodes {
		code = strings.ToUpper(strings.TrimSpace(code))
		if len(code) != 2 || code[0] < 'A' || code[0] > 'Z' || code[1] < 'A' || code[1] > 'Z' {
			return Group{}, fmt.Errorf("%w: region code %q is not two letters", ErrInvalidGroup, code)
		}
		if !seen[code] {
			seen[code] = true
			out.RegionCodes = append(out.RegionCodes, code)
		}
	}
	out.Nodes = make([]Node, len(g.Nodes))
	for i, node := range g.Nodes {
		normalized, err := node.Normalize()
		if err != nil {
			return Group{}, fmt.Errorf("nodes[%d]: %w", i, err)
		}
		out.Nodes[i] = normalized
	}
	if len(out.RegionCodes) == 0 && !out.AutoRegions {
		// Legacy groups stored only materialized nodes; backfill the
		// region-code reference so both sides read one source.
		for _, node := range out.Nodes {
			if !seen[node.Region.Code] {
				seen[node.Region.Code] = true
				out.RegionCodes = append(out.RegionCodes, node.Region.Code)
			}
		}
	}
	return out, nil
}

// Validate reports whether the group is usable (after normalization). An
// empty node list is valid for storage; Generate additionally requires at
// least one enabled node.
func (g Group) Validate() error {
	_, err := g.Normalize()
	return err
}

// Clone returns a deep copy; mutating it cannot affect the original.
func (g Group) Clone() Group {
	out := g
	if g.RegionCodes != nil {
		out.RegionCodes = make([]string, len(g.RegionCodes))
		copy(out.RegionCodes, g.RegionCodes)
	}
	if g.Nodes != nil {
		out.Nodes = make([]Node, len(g.Nodes))
		copy(out.Nodes, g.Nodes)
	}
	return out
}

// ActiveNodes returns the nodes that appear in a generated subscription
// (all nodes that are not disabled), in group order.
func (g Group) ActiveNodes() []Node {
	var out []Node
	for _, n := range g.Nodes {
		if !n.Disabled {
			out = append(out, n)
		}
	}
	return out
}

// Regions returns the distinct region codes of the group's active nodes,
// in first-seen order — the input a keepalive cycle plans over.
func (g Group) Regions() []string {
	seen := map[string]bool{}
	var out []string
	for _, n := range g.ActiveNodes() {
		code := strings.ToUpper(strings.TrimSpace(n.Region.Code))
		if code != "" && !seen[code] {
			seen[code] = true
			out = append(out, code)
		}
	}
	return out
}

var idPattern = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9_-]{2,63}$`)

// reservedIDs would collide with panel/API routes if IDs are used in URLs.
var reservedIDs = map[string]bool{
	"admin": true, "api": true, "default": true, "list": true, "new": true,
}

// ValidateID checks a caller-supplied group ID: 3–64 characters of letters,
// digits, '-' and '_', starting with a letter or digit, and not reserved.
func ValidateID(id string) error {
	if !idPattern.MatchString(id) {
		return fmt.Errorf("%w: %q must be 3-64 characters of [A-Za-z0-9_-] starting with a letter or digit", ErrInvalidID, id)
	}
	if reservedIDs[strings.ToLower(id)] {
		return fmt.Errorf("%w: %q is reserved", ErrInvalidID, id)
	}
	return nil
}

// validateDisplayName rejects names that would break the line-oriented
// formats (Surge/Loon/Quantumult X) or YAML quoting.
func validateDisplayName(name string) error {
	if name == "" {
		return nil // emptiness is judged by the caller
	}
	if utf8.RuneCountInString(name) > 64 {
		return errors.New("longer than 64 characters")
	}
	if strings.HasPrefix(name, "#") {
		return errors.New("must not start with '#'")
	}
	for _, r := range name {
		if unicode.IsControl(r) {
			return errors.New("contains control characters")
		}
		switch r {
		case ',', '=', '[', ']', '"':
			return fmt.Errorf("contains %q, which breaks client config formats", r)
		}
	}
	return nil
}

func validHostname(s string) bool {
	if s == "" || len(s) > 253 || strings.HasSuffix(s, ".") {
		return false
	}
	labels := strings.Split(s, ".")
	allNumeric := true
	for _, label := range labels {
		if label == "" || len(label) > 63 || label[0] == '-' || label[len(label)-1] == '-' {
			return false
		}
		for _, r := range label {
			switch {
			case r >= 'a' && r <= 'z', r >= '0' && r <= '9':
			case r == '-':
				allNumeric = false
			default:
				return false
			}
			if r >= 'a' && r <= 'z' {
				allNumeric = false
			}
		}
	}
	// "999.1.1.1" is not a hostname either; a purely numeric dotted string
	// must have parsed as an IP before reaching here.
	return !allNumeric
}

func validUUID(s string) bool {
	if len(s) != 36 || s == "00000000-0000-0000-0000-000000000000" {
		return false
	}
	for i, r := range s {
		switch i {
		case 8, 13, 18, 23:
			if r != '-' {
				return false
			}
		default:
			if !(r >= '0' && r <= '9' || r >= 'a' && r <= 'f') {
				return false
			}
		}
	}
	return true
}

func validateWSPath(path string) error {
	if !strings.HasPrefix(path, "/") {
		return fmt.Errorf("%w: ws_path %q must start with '/'", ErrInvalidNode, path)
	}
	if len(path) > 512 {
		return fmt.Errorf("%w: ws_path is longer than 512 characters", ErrInvalidNode)
	}
	for _, r := range path {
		if unicode.IsSpace(r) || unicode.IsControl(r) {
			return fmt.Errorf("%w: ws_path %q contains whitespace or control characters", ErrInvalidNode, path)
		}
		switch r {
		case ',', '"', '\\', '#':
			return fmt.Errorf("%w: ws_path %q contains %q, which breaks client config formats", ErrInvalidNode, path, r)
		}
	}
	return nil
}
