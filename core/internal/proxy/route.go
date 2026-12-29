package proxy

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/netip"
	"strings"
	"sync/atomic"
	"syscall"
	"time"

	"github.com/armanlife/arman-vpn-client/core/internal/egress"
	"github.com/armanlife/arman-vpn-client/core/internal/logx"
	"github.com/armanlife/arman-vpn-client/core/internal/resolver"
)

// Native server variant: no routing rules, no WARP. Everything goes
// through Mozilla except local-network addresses, which Mozilla cannot
// reach and which go directly (remote clients never reach this machine).
var ErrBlockedByRule = errors.New("refused by a routing rule")
var ErrThisMachine = fmt.Errorf("%w: the proxy does not connect to this machine itself", ErrBlockedByRule)

const directDialTimeout = 15 * time.Second
const (
	pushDirectTimeout     = 5 * time.Second
	pushThroughMozillaFor = 10 * time.Minute
)

type RouteCounts struct {
	Proxy   int64 `json:"proxy"`
	Direct  int64 `json:"direct"`
	Blocked int64 `json:"blocked"`
}

type RoutedOpener struct {
	upstream                 tunnelOpener
	dial, dialRemote         func(ctx context.Context, network, address string) (net.Conn, error)
	lookup                   func(ctx context.Context, host string) ([]netip.Addr, error)
	exchange                 ExchangeFunc
	dnsNoted                 atomic.Bool
	pushViaMozillaUntil      atomic.Int64
	proxied, direct, blocked atomic.Int64
	meter                    *trafficMeter
	closed                   atomic.Bool
}

func directDial(ctx context.Context, network, address string) (net.Conn, error) {
	return egress.ClientDialer(0).DialContext(ctx, network, address)
}
func remoteDirectDial(ctx context.Context, network, address string) (net.Conn, error) {
	d := egress.ClientDialer(0)
	d.Control = func(network, address string, c syscall.RawConn) error {
		if err := refuseThisMachine(network, address, c); err != nil {
			return err
		}
		return egress.Control(network, address, c)
	}
	return d.DialContext(ctx, network, address)
}
func refuseThisMachine(_, address string, _ syscall.RawConn) error {
	host, _, err := net.SplitHostPort(address)
	if err != nil {
		return err
	}
	if ip, err := netip.ParseAddr(host); err == nil {
		if ip = ip.Unmap(); ip.IsLoopback() || ip.IsUnspecified() || ip.IsLinkLocalUnicast() {
			return ErrThisMachine
		}
	}
	return nil
}
func LocalAddress(host string) bool {
	ip, err := netip.ParseAddr(host)
	if err != nil {
		return false
	}
	ip = ip.Unmap()
	return ip.IsPrivate() || ip.IsLoopback() || ip.IsLinkLocalUnicast()
}
func remoteClient(clientKey string) bool {
	if clientKey == "" {
		return false
	}
	ip, err := netip.ParseAddr(clientKey)
	return err != nil || !ip.Unmap().IsLoopback()
}
func NewRoutedOpener(upstream tunnelOpener) *RoutedOpener {
	o := &RoutedOpener{upstream: upstream, dial: directDial, dialRemote: remoteDirectDial, meter: newTrafficMeter()}
	names := resolver.NewThrough(func(_ context.Context, _, address string) (net.Conn, error) { return upstream.OpenTunnel(address) })
	o.lookup = func(ctx context.Context, host string) ([]netip.Addr, error) {
		result, err := names.Lookup(ctx, host)
		return result.Addrs, err
	}
	o.exchange = names.Exchange
	return o
}
func (o *RoutedOpener) Lookup(ctx context.Context, host string) ([]netip.Addr, error) {
	return o.lookup(ctx, host)
}
func (o *RoutedOpener) Close() {
	o.closed.Store(true)
	if o.meter != nil {
		o.meter.close()
	}
}
func (o *RoutedOpener) Traffic() Traffic {
	if o.meter == nil {
		return Traffic{}
	}
	return o.meter.traffic()
}
func (o *RoutedOpener) Counts() RouteCounts {
	return RouteCounts{Proxy: o.proxied.Load(), Direct: o.direct.Load(), Blocked: o.blocked.Load()}
}
func (o *RoutedOpener) OpenTunnel(authority string) (net.Conn, error) {
	return o.OpenTunnelForClient(authority, "")
}
func throughMozilla(authority string) string {
	if strings.EqualFold(authority, githubSSH) {
		return "ssh.github.com:443"
	}
	if host, ok := pushServer(authority); ok {
		return net.JoinHostPort(host, "443")
	}
	return authority
}

const githubSSH = "github.com:22"

func pushServer(authority string) (string, bool) {
	host, port, err := net.SplitHostPort(authority)
	if err != nil {
		return "", false
	}
	switch port {
	case "443", "5228", "5229", "5230":
	default:
		return "", false
	}
	host = strings.ToLower(strings.TrimSuffix(host, "."))
	if host == "mtalk.google.com" {
		return host, true
	}
	n, ok := strings.CutPrefix(host, "alt")
	if !ok {
		return "", false
	}
	n, ok = strings.CutSuffix(n, "-mtalk.google.com")
	if !ok || n == "" || strings.Trim(n, "0123456789") != "" {
		return "", false
	}
	return host, true
}
func Carried(host, port string) bool {
	authority := net.JoinHostPort(host, port)
	if _, ok := pushServer(authority); ok {
		return true
	}
	return PortAllowed(port) || strings.EqualFold(authority, githubSSH)
}

var pushViaMozillaLogged atomic.Bool

func (o *RoutedOpener) openPush(authority, clientKey string) (net.Conn, bool) {
	if time.Now().UnixNano() < o.pushViaMozillaUntil.Load() {
		return nil, false
	}
	dial := o.dial
	if remoteClient(clientKey) && o.dialRemote != nil {
		dial = o.dialRemote
	}
	ctx, cancel := context.WithTimeout(context.Background(), pushDirectTimeout)
	defer cancel()
	conn, err := dial(ctx, "tcp", authority)
	if err != nil {
		o.pushViaMozillaUntil.Store(time.Now().Add(pushThroughMozillaFor).UnixNano())
		logPush := logx.Debug
		if pushViaMozillaLogged.CompareAndSwap(false, true) {
			logPush = logx.Info
		}
		logPush("Google push direct failed; through Mozilla target=%s err=%s", logx.Target(authority), logx.Err(err))
		return nil, false
	}
	o.direct.Add(1)
	return countRouted(conn, &o.meter.directUp, &o.meter.directDown, RouteDirect), true
}
func (o *RoutedOpener) OpenTunnelForClient(authority, clientKey string) (net.Conn, error) {
	if host, _, err := net.SplitHostPort(authority); err == nil && LocalAddress(host) {
		o.direct.Add(1)
		ctx, cancel := context.WithTimeout(context.Background(), directDialTimeout)
		defer cancel()
		dial := o.dial
		if remoteClient(clientKey) && o.dialRemote != nil {
			dial = o.dialRemote
		}
		conn, err := dial(ctx, "tcp", authority)
		if errors.Is(err, ErrThisMachine) {
			o.direct.Add(-1)
			o.blocked.Add(1)
		}
		if err != nil {
			return nil, err
		}
		return countRouted(conn, &o.meter.directUp, &o.meter.directDown, RouteDirect), nil
	}
	if _, push := pushServer(authority); push {
		if conn, ok := o.openPush(authority, clientKey); ok {
			return conn, nil
		}
	}
	o.proxied.Add(1)
	if _, port, err := net.SplitHostPort(authority); err == nil && port == DNSPort && o.exchange != nil {
		client, server := net.Pipe()
		go serveDNS(server, o.exchange)
		return countRouted(client, &o.meter.up, &o.meter.down, RouteVPN), nil
	}
	authority = throughMozilla(authority)
	var conn net.Conn
	var err error
	if affinity, ok := o.upstream.(clientAffinityTunnelOpener); ok && clientKey != "" {
		conn, err = affinity.OpenTunnelForClient(authority, clientKey)
	} else {
		conn, err = o.upstream.OpenTunnel(authority)
	}
	if err != nil {
		return nil, err
	}
	return countRouted(conn, &o.meter.up, &o.meter.down, RouteVPN), nil
}
