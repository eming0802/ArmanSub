package subscription

import (
	"fmt"
	"strings"
)

// Region identifies where a node exits. Code is an ISO 3166-1 alpha-2
// country code (case-insensitive on input, stored uppercase). NameZH and
// NameEN may be left empty for codes in the built-in catalog; Normalize
// fills them in. A custom name, when provided, is kept as-is.
type Region struct {
	Code   string `json:"code"`
	NameZH string `json:"name_zh"`
	NameEN string `json:"name_en"`
}

// FlagEmoji returns the flag emoji for a two-letter country code, or ""
// when the code is not exactly two ASCII letters.
func FlagEmoji(code string) string {
	code = strings.ToUpper(strings.TrimSpace(code))
	if len(code) != 2 {
		return ""
	}
	var b strings.Builder
	for _, c := range code {
		if c < 'A' || c > 'Z' {
			return ""
		}
		b.WriteRune(0x1F1E6 + (c - 'A')) // regional indicator symbol
	}
	return b.String()
}

// Flag returns the region's flag emoji derived from its code.
func (r Region) Flag() string { return FlagEmoji(r.Code) }

// NodeName is the display name used for this region's nodes in every
// generated format: flag, one space, Chinese name (falling back to the
// English name, then the uppercase code). It never contains "Firefox";
// Validate rejects region names that do.
func (r Region) NodeName() string {
	name := strings.TrimSpace(r.NameZH)
	if name == "" {
		name = strings.TrimSpace(r.NameEN)
	}
	if name == "" {
		if known, ok := LookupRegion(r.Code); ok {
			name = known.NameZH
		}
	}
	if name == "" {
		name = strings.ToUpper(strings.TrimSpace(r.Code))
	}
	if flag := r.Flag(); flag != "" {
		return flag + " " + name
	}
	return name
}

// Normalize returns a copy with the code uppercased and missing names
// filled from the catalog, or an error when the region is invalid.
func (r Region) Normalize() (Region, error) {
	out := Region{
		Code:   strings.ToUpper(strings.TrimSpace(r.Code)),
		NameZH: strings.TrimSpace(r.NameZH),
		NameEN: strings.TrimSpace(r.NameEN),
	}
	if len(out.Code) != 2 || FlagEmoji(out.Code) == "" {
		return Region{}, fmt.Errorf("%w: region.code %q is not a two-letter country code", ErrInvalidNode, r.Code)
	}
	if known, ok := LookupRegion(out.Code); ok {
		if out.NameZH == "" {
			out.NameZH = known.NameZH
		}
		if out.NameEN == "" {
			out.NameEN = known.NameEN
		}
	}
	if out.NameZH == "" && out.NameEN == "" {
		// Auto-discovered regions must work before the catalog learns
		// their names; the code is the display fallback.
		out.NameEN = out.Code
	}
	for _, name := range []string{out.NameZH, out.NameEN} {
		if err := validateDisplayName(name); err != nil {
			return Region{}, fmt.Errorf("%w: region %s name: %v", ErrInvalidNode, out.Code, err)
		}
		if strings.Contains(strings.ToLower(name), "firefox") {
			return Region{}, fmt.Errorf("%w: region %s name must not contain %q", ErrInvalidNode, out.Code, "Firefox")
		}
	}
	return out, nil
}

// Validate reports whether the region is usable (after normalization).
func (r Region) Validate() error {
	_, err := r.Normalize()
	return err
}

// LookupRegion returns the catalog entry for a country code.
func LookupRegion(code string) (Region, bool) {
	r, ok := regionCatalog[strings.ToUpper(strings.TrimSpace(code))]
	return r, ok
}

// regionCatalog covers the regions the panel commonly offers. It is only a
// naming convenience: unknown codes work when the caller supplies a name.
var regionCatalog = map[string]Region{
	"AE": {"AE", "阿联酋", "United Arab Emirates"},
	"AR": {"AR", "阿根廷", "Argentina"},
	"AT": {"AT", "奥地利", "Austria"},
	"AU": {"AU", "澳大利亚", "Australia"},
	"BE": {"BE", "比利时", "Belgium"},
	"BG": {"BG", "保加利亚", "Bulgaria"},
	"BR": {"BR", "巴西", "Brazil"},
	"CA": {"CA", "加拿大", "Canada"},
	"CH": {"CH", "瑞士", "Switzerland"},
	"CL": {"CL", "智利", "Chile"},
	"CN": {"CN", "中国", "China"},
	"CO": {"CO", "哥伦比亚", "Colombia"},
	"CZ": {"CZ", "捷克", "Czechia"},
	"DE": {"DE", "德国", "Germany"},
	"DK": {"DK", "丹麦", "Denmark"},
	"EG": {"EG", "埃及", "Egypt"},
	"ES": {"ES", "西班牙", "Spain"},
	"FI": {"FI", "芬兰", "Finland"},
	"FR": {"FR", "法国", "France"},
	"GB": {"GB", "英国", "United Kingdom"},
	"GH": {"GH", "加纳", "Ghana"},
	"GR": {"GR", "希腊", "Greece"},
	"HK": {"HK", "香港", "Hong Kong"},
	"HU": {"HU", "匈牙利", "Hungary"},
	"ID": {"ID", "印度尼西亚", "Indonesia"},
	"IE": {"IE", "爱尔兰", "Ireland"},
	"IL": {"IL", "以色列", "Israel"},
	"IN": {"IN", "印度", "India"},
	"IT": {"IT", "意大利", "Italy"},
	"JP": {"JP", "日本", "Japan"},
	"KE": {"KE", "肯尼亚", "Kenya"},
	"KR": {"KR", "韩国", "South Korea"},
	"MX": {"MX", "墨西哥", "Mexico"},
	"MY": {"MY", "马来西亚", "Malaysia"},
	"NG": {"NG", "尼日利亚", "Nigeria"},
	"NL": {"NL", "荷兰", "Netherlands"},
	"NO": {"NO", "挪威", "Norway"},
	"NZ": {"NZ", "新西兰", "New Zealand"},
	"PE": {"PE", "秘鲁", "Peru"},
	"PH": {"PH", "菲律宾", "Philippines"},
	"PL": {"PL", "波兰", "Poland"},
	"PT": {"PT", "葡萄牙", "Portugal"},
	"RO": {"RO", "罗马尼亚", "Romania"},
	"RU": {"RU", "俄罗斯", "Russia"},
	"SE": {"SE", "瑞典", "Sweden"},
	"SG": {"SG", "新加坡", "Singapore"},
	"TH": {"TH", "泰国", "Thailand"},
	"TR": {"TR", "土耳其", "Turkey"},
	"TW": {"TW", "台湾", "Taiwan"},
	"UA": {"UA", "乌克兰", "Ukraine"},
	"US": {"US", "美国", "United States"},
	"VN": {"VN", "越南", "Vietnam"},
	"ZA": {"ZA", "南非", "South Africa"},
}
