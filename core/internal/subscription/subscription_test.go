package subscription

import (
	"errors"
	"strings"
	"testing"
)

const testUUID = "11111111-2222-4333-8444-555555555555"

func testNode(code string) Node {
	return Node{
		Region: Region{Code: code},
		Host:   strings.ToLower(code) + ".example.com",
		UUID:   testUUID,
		WSPath: "/ws-example",
	}
}

func testGroup() Group {
	return NewGroup("东亚", []Node{testNode("JP"), testNode("SG")})
}

func TestFlagEmojiAndNodeName(t *testing.T) {
	if got := FlagEmoji("JP"); got != "🇯🇵" {
		t.Errorf("FlagEmoji(JP) = %q, want 🇯🇵", got)
	}
	if got := FlagEmoji("sg"); got != "🇸🇬" {
		t.Errorf("FlagEmoji(sg) = %q, want 🇸🇬", got)
	}
	for _, bad := range []string{"", "J", "JPN", "J1", "12"} {
		if got := FlagEmoji(bad); got != "" {
			t.Errorf("FlagEmoji(%q) = %q, want empty", bad, got)
		}
	}

	region, err := Region{Code: "jp"}.Normalize()
	if err != nil {
		t.Fatal(err)
	}
	if region.Code != "JP" || region.NameZH != "日本" || region.NameEN != "Japan" {
		t.Errorf("catalog fill = %+v", region)
	}
	if got := region.NodeName(); got != "🇯🇵 日本" {
		t.Errorf("NodeName = %q, want %q", got, "🇯🇵 日本")
	}
	if strings.Contains(strings.ToLower(region.NodeName()), "firefox") {
		t.Errorf("node name must not contain Firefox: %q", region.NodeName())
	}

	// Unknown code with caller-supplied names works; without names it fails.
	custom, err := Region{Code: "XX", NameZH: "测试地区", NameEN: "Testland"}.Normalize()
	if err != nil {
		t.Fatal(err)
	}
	if got := custom.NodeName(); got != "🇽🇽 测试地区" {
		t.Errorf("custom NodeName = %q", got)
	}
	// Unknown code without names falls back to the code (auto-discovered
	// regions must work before the catalog learns their names).
	unknown, err := (Region{Code: "XX"}).Normalize()
	if err != nil || unknown.NodeName() != "🇽🇽 XX" {
		t.Errorf("unknown code fallback: %+v err = %v", unknown, err)
	}
	// A region name carrying the forbidden word is rejected outright.
	if _, err := (Region{Code: "JP", NameZH: "Firefox 日本"}).Normalize(); !errors.Is(err, ErrInvalidNode) {
		t.Errorf("firefox region name: err = %v", err)
	}
}

func TestNodeNormalizeDefaults(t *testing.T) {
	node, err := Node{
		Region: Region{Code: "sg"},
		Host:   "SG.Example.COM",
		UUID:   strings.ToUpper(testUUID),
	}.Normalize()
	if err != nil {
		t.Fatal(err)
	}
	if node.Host != "sg.example.com" || node.Port != 443 || node.WSPath != "/" ||
		node.SNI != "sg.example.com" || node.WSHost != "sg.example.com" ||
		node.UUID != testUUID {
		t.Errorf("normalized node = %+v", node)
	}

	// IP host with explicit SNI: WS host defaults to the SNI.
	node, err = Node{
		Region: Region{Code: "US"},
		Host:   "192.0.2.10",
		Port:   8443,
		UUID:   testUUID,
		WSPath: "/ws?ed=2048",
		SNI:    "us.example.com",
	}.Normalize()
	if err != nil {
		t.Fatal(err)
	}
	if node.WSHost != "us.example.com" || node.Port != 8443 {
		t.Errorf("ip node = %+v", node)
	}
}

func TestNodeValidationRejectsBadFields(t *testing.T) {
	base := testNode("JP")
	cases := map[string]func(*Node){
		"empty host":       func(n *Node) { n.Host = "" },
		"host with scheme": func(n *Node) { n.Host = "https://jp.example.com" },
		"bad ip-ish host":  func(n *Node) { n.Host = "999.1.1.1" },
		"port too big":     func(n *Node) { n.Port = 70000 },
		"negative port":    func(n *Node) { n.Port = -1 },
		"bad uuid":         func(n *Node) { n.UUID = "not-a-uuid" },
		"nil uuid":         func(n *Node) { n.UUID = "00000000-0000-0000-0000-000000000000" },
		"path no slash":    func(n *Node) { n.WSPath = "ws" },
		"path with comma":  func(n *Node) { n.WSPath = "/ws,evil" },
		"path with space":  func(n *Node) { n.WSPath = "/ws path" },
		"ip host no sni":   func(n *Node) { n.Host = "192.0.2.10" },
		"sni is ip":        func(n *Node) { n.SNI = "192.0.2.10" },
		"bad region code":  func(n *Node) { n.Region.Code = "JPN" },
	}
	for name, mutate := range cases {
		node := base
		mutate(&node)
		if err := node.Validate(); !errors.Is(err, ErrInvalidNode) {
			t.Errorf("%s: err = %v, want ErrInvalidNode", name, err)
		}
	}
}

func TestGroupValidationAndHelpers(t *testing.T) {
	group := testGroup()
	group.Nodes = append(group.Nodes, testNode("JP")) // duplicate region
	disabled := testNode("KR")
	disabled.Disabled = true
	group.Nodes = append(group.Nodes, disabled)

	normalized, err := group.Normalize()
	if err != nil {
		t.Fatal(err)
	}
	if got := normalized.Regions(); len(got) != 2 || got[0] != "JP" || got[1] != "SG" {
		t.Errorf("Regions = %v, want [JP SG] (deduped, disabled excluded)", got)
	}
	if got := len(normalized.ActiveNodes()); got != 3 {
		t.Errorf("ActiveNodes = %d, want 3", got)
	}

	clone := normalized.Clone()
	clone.Nodes[0].Host = "changed.example.com"
	if normalized.Nodes[0].Host == "changed.example.com" {
		t.Error("Clone shares the node slice with the original")
	}

	for name, g := range map[string]Group{
		"empty name":  NewGroup("  ", []Node{testNode("JP")}),
		"comma name":  NewGroup("a,b", []Node{testNode("JP")}),
		"bad id":      {ID: "bad/id", Name: "x", Enabled: true},
		"reserved id": {ID: "default", Name: "x", Enabled: true},
		"bad node":    NewGroup("x", []Node{{Region: Region{Code: "JP"}}}),
	} {
		if err := g.Validate(); err == nil {
			t.Errorf("%s: Validate succeeded, want error", name)
		}
	}
	// An empty group is storable; only generation refuses it.
	if err := NewGroup("空组", nil).Validate(); err != nil {
		t.Errorf("empty group should validate: %v", err)
	}
}

func TestValidateID(t *testing.T) {
	for _, ok := range []string{"abc", "sub-0123456789abcdef01", "East_Asia-1", strings.Repeat("a", 64)} {
		if err := ValidateID(ok); err != nil {
			t.Errorf("ValidateID(%q) = %v", ok, err)
		}
	}
	for _, bad := range []string{"", "ab", "-abc", "_abc", "a b", "a/b", "a.b", "new", "API", strings.Repeat("a", 65)} {
		if err := ValidateID(bad); !errors.Is(err, ErrInvalidID) {
			t.Errorf("ValidateID(%q) = %v, want ErrInvalidID", bad, err)
		}
	}
}

func TestGroupRegionCodesNormalize(t *testing.T) {
	g := testGroup()
	g.AutoRegions = true
	g.RegionCodes = []string{" jp ", "SG", "jp"}
	normalized, err := g.Normalize()
	if err != nil {
		t.Fatal(err)
	}
	if !normalized.AutoRegions || strings.Join(normalized.RegionCodes, ",") != "JP,SG" {
		t.Errorf("normalized = %+v", normalized)
	}
	g.RegionCodes = []string{"JPN"}
	if _, err := g.Normalize(); err == nil {
		t.Error("three-letter region code accepted")
	}
	clone := normalized.Clone()
	clone.RegionCodes[0] = "US"
	if normalized.RegionCodes[0] != "JP" {
		t.Error("Clone shares RegionCodes backing array")
	}
}
