package service

// Routing-layer credential sync (custom): the external sing-box layer
// dials each region egress SOCKS5 listener with the proxy credentials.
// When those credentials change, rewrite its config and restart it so
// subscription nodes keep working. Guarded by the config file's
// existence; a no-op everywhere else.

import (
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"

	"github.com/armanlife/arman-vpn-client/core/internal/logx"
)

func singBoxConfigPath() string {
	if v := os.Getenv("ARMAN_SINGBOX_CONFIG"); v != "" {
		return v
	}
	return "/opt/arman-panel/sing-box.json"
}

func syncSingBoxCredentials(username, password string) error {
	path := singBoxConfigPath()
	raw, err := os.ReadFile(path)
	if err != nil {
		if os.IsNotExist(err) {
			return nil
		}
		return err
	}
	var cfg map[string]any
	if err := json.Unmarshal(raw, &cfg); err != nil {
		return fmt.Errorf("parsing %s: %w", path, err)
	}
	changed := false
	outbounds, _ := cfg["outbounds"].([]any)
	for _, item := range outbounds {
		ob, _ := item.(map[string]any)
		if ob == nil || ob["type"] != "socks" {
			continue
		}
		if ob["username"] != username || ob["password"] != password {
			ob["username"] = username
			ob["password"] = password
			changed = true
		}
	}
	if !changed {
		return nil
	}
	out, err := json.MarshalIndent(cfg, "", "  ")
	if err != nil {
		return err
	}
	tmp := filepath.Join(filepath.Dir(path), ".sing-box.json.tmp")
	if err := os.WriteFile(tmp, append(out, '\n'), 0o600); err != nil {
		return err
	}
	if err := os.Rename(tmp, path); err != nil {
		return err
	}
	if bin, err := exec.LookPath("sing-box"); err == nil {
		if output, err := exec.Command(bin, "check", "-c", path).CombinedOutput(); err != nil {
			return fmt.Errorf("sing-box check: %v: %s", err, output)
		}
	}
	unit := os.Getenv("ARMAN_SINGBOX_UNIT")
	if unit == "" {
		unit = "sing-box-arman"
	}
	if output, err := exec.Command("systemctl", "restart", unit).CombinedOutput(); err != nil {
		return fmt.Errorf("restarting %s: %v: %s", unit, err, output)
	}
	logx.Info("sing-box credentials synced and %s restarted", unit)
	return nil
}
