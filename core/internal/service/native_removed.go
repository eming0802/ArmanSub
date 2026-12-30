package service

// Native server variant: WARP, routing rules, TUN, system proxy and
// self-update were removed. The helpers below keep the remaining daemon
// code compiling with those features permanently off; config fields for
// them are kept only so old config files still load.

import (
	"context"
	"io"
	"net"
	"net/http"
	"strings"
	"sync/atomic"
	"time"

	"github.com/armanlife/arman-vpn-client/core/internal/config"
)

var warpActive atomic.Bool
var warpChosen atomic.Bool

func warpWanted(config.Network) bool          { return false }
func warpAlways(config.Network) bool          { return false }
func warpOnly(config.Network) bool            { return false }
func warpStatus(config.Network) WarpStatus    { return WarpStatus{} }
func dropWarp(config.Network)                 {}
func routingChanged(a, b config.Routing) bool { return false }

func (d *Daemon) idleWarp()                                 {}
func (d *Daemon) endIdleWarp(uint64, string)                {}
func (d *Daemon) restartWarp(uint64)                        {}
func (d *Daemon) warpReady()                                {}
func (d *Daemon) provisionWarp()                            {}
func (d *Daemon) stopWarpProvision()                        {}
func (d *Daemon) applyRouting(config.Routing)               {}
func (d *Daemon) runRoutingUpdates()                        {}
func (d *Daemon) wakeRouting()                              {}
func (d *Daemon) CloseTunListener()                         {}
func (d *Daemon) chooseWarp(bool) error                     { return nil }
func (d *Daemon) startWarp(context.Context) (string, error) { return "", nil }
func fetchWarpSNI(context.Context) ([]string, error)        { return nil, nil }

// TunStatus is kept for API compatibility; TUN is removed in native.
type TunStatus struct {
	Running bool `json:"running"`
}

// RunningProgram is kept for API compatibility; TUN program listing removed.
type RunningProgram struct {
	Name string `json:"name"`
	Path string `json:"path,omitempty"`
}

func gone(w http.ResponseWriter, r *http.Request) {
	writeErrorCode(w, http.StatusGone, "removed", "removed in native variant")
}
func (s *dashboardServer) handleWarp(w http.ResponseWriter, r *http.Request)           { gone(w, r) }
func (s *dashboardServer) handleWarpTest(w http.ResponseWriter, r *http.Request)       { gone(w, r) }
func (s *dashboardServer) handleWarpClear(w http.ResponseWriter, r *http.Request)      { gone(w, r) }
func (s *dashboardServer) handleRouting(w http.ResponseWriter, r *http.Request)        { gone(w, r) }
func (s *dashboardServer) handleRoutingUpdate(w http.ResponseWriter, r *http.Request)  { gone(w, r) }
func (s *dashboardServer) handleRoutingTest(w http.ResponseWriter, r *http.Request)    { gone(w, r) }
func (s *dashboardServer) handleUpdateDownload(w http.ResponseWriter, r *http.Request) { gone(w, r) }
func (s *dashboardServer) handleUpdateInstall(w http.ResponseWriter, r *http.Request)  { gone(w, r) }

type warpTestResult struct {
	OK                                 bool
	MS                                 int64
	IP, Country, Colo, ColoCity, Error string
}

func traceThrough(ctx context.Context, dial func(ctx context.Context, network, address string) (net.Conn, error)) warpTestResult {
	client := &http.Client{Timeout: 20 * time.Second, Transport: &http.Transport{DialContext: dial, Proxy: nil}}
	start := time.Now()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, "https://www.cloudflare.com/cdn-cgi/trace", nil)
	if err != nil {
		return warpTestResult{Error: err.Error()}
	}
	resp, err := client.Do(req)
	if err != nil {
		return warpTestResult{Error: err.Error()}
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(io.LimitReader(resp.Body, 16*1024))
	out := warpTestResult{OK: resp.StatusCode == http.StatusOK, MS: max(time.Since(start).Milliseconds(), 1)}
	for _, line := range strings.Split(string(body), "\n") {
		k, v, ok := strings.Cut(strings.TrimSpace(line), "=")
		if !ok {
			continue
		}
		switch k {
		case "ip":
			out.IP = v
		case "colo":
			out.Colo = v
		case "loc":
			out.Country = v
		}
	}
	if !out.OK {
		out.Error = resp.Status
	}
	return out
}
