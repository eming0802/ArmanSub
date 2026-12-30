package service

// A1 single-process multi-egress: one proxy.Controller per region in this
// process, sharing the account pool (one OAuth/ProxyPass owner, no 33
// credential copies). Each region gets a loopback SOCKS5 listener so an
// external VLESS+WS layer (sing-box) can route per-region nodes to it.
// Regions are auto-discovered from the server list, recommended (REC)
// excluded; new regions appear on the hourly sync, removed ones close.

import (
	"context"
	"fmt"
	"math/rand"
	"net"
	"os"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/armanlife/arman-vpn-client/core/internal/config"
	"github.com/armanlife/arman-vpn-client/core/internal/logx"
	"github.com/armanlife/arman-vpn-client/core/internal/proxy"
	"github.com/armanlife/arman-vpn-client/core/internal/serverlist"
	"github.com/armanlife/arman-vpn-client/core/internal/subscription"
)

type regionEgress struct {
	code       string
	port       int
	listener   net.Listener
	controller *proxy.Controller
	routed     *proxy.RoutedOpener
	socks      *proxy.SOCKSServer
}

type regionManager struct {
	mu      sync.Mutex
	byCode  map[string]*regionEgress
	tracker *subscription.KeepaliveTracker
}

func regionBasePort() int {
	if v := os.Getenv("ARMAN_REGION_SOCKS_BASE"); v != "" {
		if n, err := strconv.Atoi(v); err == nil && n > 0 && n < 65000 {
			return n
		}
	}
	return 18100
}

// regionCodes returns sorted auto-discovered region codes, REC excluded.
func (d *Daemon) regionCodes() []string {
	d.mu.Lock()
	countries := d.countries
	d.mu.Unlock()
	// Never fetch here: region sync must not wake the engine or contact
	// Mozilla at startup. The daemon seeds countries from the on-disk
	// cache; the sync loop retries until a list is available.
	seen := map[string]bool{}
	var codes []string
	for _, c := range proxy.ConnectCandidates(countries) {
		code := strings.ToUpper(c.CountryCode)
		if len(code) != 2 || code == serverlist.RecommendedCountryCode || seen[code] {
			continue
		}
		seen[code] = true
		codes = append(codes, code)
	}
	sort.Strings(codes)
	return codes
}

func (d *Daemon) regions() *regionManager {
	d.regionOnce.Do(func() {
		cfg := subscription.DefaultKeepaliveConfig(); cfg.StaggerWindow = 10 * time.Minute; tracker, _ := subscription.NewKeepaliveTracker(cfg)
		d.regionMgr = &regionManager{byCode: map[string]*regionEgress{}, tracker: tracker}
	})
	return d.regionMgr
}

// syncRegions reconciles listeners with the auto-discovered region list.
// Controllers are created lazily on first connection (idle regions cost
// only a listener), so syncing 32 regions does not wake 32 sessions.
func (d *Daemon) syncRegions() []string {
	codes := d.regionCodes()
	m := d.regions()
	m.mu.Lock()
	defer m.mu.Unlock()
	want := map[string]bool{}
	for i, code := range codes {
		want[code] = true
		if _, ok := m.byCode[code]; ok {
			continue
		}
		port := regionBasePort() + i
		ln, err := net.Listen("tcp", fmt.Sprintf("127.0.0.1:%d", port))
		if err != nil {
			logx.Warn("region %s listen failed port=%d err=%s", code, port, logx.Err(err))
			continue
		}
		eg := &regionEgress{code: code, port: port, listener: ln}
		m.byCode[code] = eg
		go d.serveRegion(eg)
	}
	for code, eg := range m.byCode {
		if !want[code] {
			eg.listener.Close()
			if eg.controller != nil {
				eg.controller.Close()
			}
			if eg.routed != nil {
				eg.routed.Close()
			}
			delete(m.byCode, code)
		}
	}
	return codes
}

func (d *Daemon) serveRegion(eg *regionEgress) {
	// Lazy opener: first tunnel creates this region's controller.
	opener := &lazyRegionOpener{d: d, eg: eg}
	routed := proxy.NewRoutedOpener(opener)
	eg.routed = routed
	cfg := d.config()
	socks := proxy.NewSOCKSServer(routed, config.HandshakeTimeout, config.IdleTimeout, cfg.Proxy.MaxConnections)
	socks.SetAuth(cfg.Proxy.Username, cfg.Proxy.Password)
	eg.socks = socks
	socks.Notices = d.notices
	socks.Conns = d.conns
	proxy.ServeSOCKS(eg.listener, socks)
}

type lazyRegionOpener struct {
	d  *Daemon
	eg *regionEgress
	mu sync.Mutex
}

func (o *lazyRegionOpener) controller(ctx context.Context) (*proxy.Controller, error) {
	o.mu.Lock()
	defer o.mu.Unlock()
	if o.eg.controller != nil {
		return o.eg.controller, nil
	}
	cfg := o.d.config()
	auth, pass, err := o.d.pool.AcquirePass(ctx, cfg.Network.GuardianEndpoint)
	if err != nil {
		return nil, err
	}
	o.d.mu.Lock()
	countries := o.d.countries
	o.d.mu.Unlock()
	servers := proxy.LocationCandidates(countries, o.eg.code)
	if len(servers) == 0 {
		return nil, fmt.Errorf("region %s has no server", o.eg.code)
	}
	selected := servers[0]
	proxyURL, err := proxy.NormalizeURL(selected.Addr)
	if err != nil {
		return nil, err
	}
	controller, err := proxy.NewController(proxy.ControllerConfig{
		Guardian:       cfg.Network.GuardianEndpoint,
		ProxyURL:       proxyURL,
		Timeout:        connectTimeout,
		Auth:           auth,
		Pass:           pass,
		Transports:     proxy.TransportOrder(engineTransport(cfg)),
		Sessions:       cfg.Proxy.UpstreamConnections,
		Accounts:       o.d.pool,
		ChosenLocation: true,
		Server:         selected,
		Location:       servers,
	})
	if err != nil {
		return nil, err
	}
	go controller.RunRenewalLoop()
	go controller.RunQuotaMonitorLoop()
	o.eg.controller = controller
	logx.Info("region egress ready region=%s port=%d", o.eg.code, o.eg.port)
	return controller, nil
}

func (o *lazyRegionOpener) OpenTunnel(authority string) (net.Conn, error) {
	ctx, cancel := context.WithTimeout(context.Background(), proxy.PassRenewTimeout)
	defer cancel()
	c, err := o.controller(ctx)
	if err != nil {
		return nil, err
	}
	return c.OpenTunnel(authority)
}
func (o *lazyRegionOpener) OpenTunnelForClient(authority, clientKey string) (net.Conn, error) {
	ctx, cancel := context.WithTimeout(context.Background(), proxy.PassRenewTimeout)
	defer cancel()
	c, err := o.controller(ctx)
	if err != nil {
		return nil, err
	}
	return c.OpenTunnelForClient(authority, clientKey)
}
func (o *lazyRegionOpener) OpenUDP(authority, clientKey string) (proxy.UDPTunnel, error) {
	ctx, cancel := context.WithTimeout(context.Background(), proxy.PassRenewTimeout)
	defer cancel()
	c, err := o.controller(ctx)
	if err != nil {
		return nil, err
	}
	return c.OpenUDP(authority, clientKey)
}

// runRegionSyncAndKeepalive: hourly region sync; keepalive every 30m
// serial staggered (subscription tracker: retry once, restart cap 3,
// circuit breaker >8 failures). Probe = SOCKS connect to trace via the
// region listener; only already-awake regions are probed, cold regions
// sleep and wake on first user connection.
func (d *Daemon) runRegionSyncAndKeepalive() {
	d.syncRegions()
	syncTicker := time.NewTicker(time.Minute)
	syncs := 0
	keepTicker := time.NewTicker(30 * time.Minute)
	defer syncTicker.Stop()
	defer keepTicker.Stop()
	for {
		select {
		case <-d.stop:
			return
		case <-syncTicker.C:
			syncs++
			// Minute retries only until regions exist, then hourly.
			if len(d.regionCodes()) == 0 || syncs%60 == 0 {
				d.syncRegions()
			}
		case <-keepTicker.C:
			d.keepaliveRegions()
		}
	}
}

func (d *Daemon) keepaliveRegions() {
	m := d.regions()
	m.mu.Lock()
	var awake []string
	ports := map[string]int{}
	for code, eg := range m.byCode {
		if eg.controller != nil {
			awake = append(awake, code)
			ports[code] = eg.port
		}
	}
	m.mu.Unlock()
	if len(awake) == 0 {
		return
	}
	tasks, err := m.tracker.PlanCycle(awake, time.Now(), rand.Shuffle)
	if err != nil {
		logx.Warn("keepalive plan failed err=%s", logx.Err(err))
		return
	}
	for _, task := range tasks {
		if task.Offset > 0 {
			select {
			case <-d.stop:
				return
			case <-time.After(min(task.Offset, 20*time.Second)):
			}
		}
		if err := probeRegionSOCKS(ports[task.Region]); err != nil {
			decision := m.tracker.OnFailure(task.Region, 1, time.Now())
			logx.Warn("keepalive region=%s failed err=%s decision=%v", task.Region, logx.Err(err), decision)
		} else {
			m.tracker.OnSuccess(task.Region)
		}
	}
}

func probeRegionSOCKS(port int) error {
	conn, err := net.DialTimeout("tcp", fmt.Sprintf("127.0.0.1:%d", port), 5*time.Second)
	if err != nil {
		return err
	}
	defer conn.Close()
	// SOCKS5 greeting offering no-auth and user/pass; any method
	// selection reply proves the listener is alive.
	if _, err := conn.Write([]byte{5, 2, 0, 2}); err != nil {
		return err
	}
	buf := make([]byte, 2)
	conn.SetReadDeadline(time.Now().Add(5 * time.Second))
	_, err = conn.Read(buf)
	return err
}

// regionNodes builds subscription nodes for all regions from env:
// ARMAN_SUB_HOST, ARMAN_SUB_UUID, ARMAN_SUB_WS_PATH (may contain {code}).
func (d *Daemon) regionNodes(codes []string) []subscription.Node {
	host := os.Getenv("ARMAN_SUB_HOST")
	uuid := os.Getenv("ARMAN_SUB_UUID")
	if host == "" || uuid == "" {
		return nil
	}
	pathTmpl := os.Getenv("ARMAN_SUB_WS_PATH")
	if pathTmpl == "" {
		pathTmpl = "/ws/{code}"
	}
	var nodes []subscription.Node
	for _, code := range codes {
		region, ok := subscription.LookupRegion(code)
		if !ok {
			region = subscription.Region{Code: code}
		}
		nodes = append(nodes, subscription.Node{
			Region: region, Host: host, Port: 443, UUID: uuid,
			WSPath: strings.ReplaceAll(pathTmpl, "{code}", strings.ToLower(code)),
			SNI:    host,
		})
	}
	return nodes
}

// refreshRegionAuth applies new proxy credentials to every live region
// egress listener, so a credential change takes effect without a
// process restart.
func (d *Daemon) refreshRegionAuth(username, password string) {
	m := d.regions()
	m.mu.Lock()
	defer m.mu.Unlock()
	for _, eg := range m.byCode {
		if eg.socks != nil {
			eg.socks.SetAuth(username, password)
		}
	}
}
