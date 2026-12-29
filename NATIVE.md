# Native (direct-modified) branch

Server-core only variant, modified directly from upstream source (no patch layer / no custom/).

Removed: Flutter app (app/), mobile bindings (core/mobile/), TUN entrypoint (core/cmd/arman-vpn-tun/), non-Linux build scripts, screenshots.

Force-disabled by default in core config: WARP, routing region/direct rules, WARP services, WARP other-ports. System proxy defaults to clear (proxy-only).

Note: deep internal packages for TUN/WARP/routing/desktop/update remain in tree because they are referenced by service/config; they are not enabled in this variant. Full package excision requires a Go toolchain build-verified refactor (upstream go.mod: go 1.27.2).

Patch variant lives on the `patch` branch (custom/ injection layer, upstream untouched).
