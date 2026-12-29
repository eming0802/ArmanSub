// Package subscription is a self-contained implementation of subscription
// groups for VLESS-over-WebSocket (TLS) region nodes:
//
//   - Group/Node/Region model with validation and normalization. A node's
//     display name is "<flag> <Chinese name>" (for example "🇯🇵 日本"); the
//     flag is derived from the two-letter region code, and region names
//     containing "Firefox" are rejected so generated node names never carry
//     that word.
//   - Store: subscription groups persisted in one local JSON file with
//     create/read/update/delete and enable/disable. Writes are atomic
//     (temp file + rename) and the file is mode 0600 because it contains
//     node UUIDs. A Store is safe for concurrent use within one process;
//     it does not take a cross-process file lock, so one process should
//     own a given file.
//   - Generate: renders a group in eight formats — default (detected from
//     the client User-Agent), Clash/Mihomo YAML, sing-box 1.14+ JSON,
//     sing-box 1.12–1.13 (legacy) JSON, Surge, Loon, V2Ray base64 and
//     Quantumult X. The sing-box variants differ in the DNS server format:
//     1.14 removed the legacy "address" form, so the new format uses typed
//     DNS servers while the legacy format keeps the old form that
//     1.12–1.13 accept. Quantumult X has a single obfs-host field that
//     serves as both TLS SNI and WebSocket Host, so when a node's SNI and
//     WS Host differ, the SNI wins there.
//   - Keepalive planning/state: pure logic (no goroutines, timers or
//     network) for the 30-minute serial, staggered, shuffled keepalive
//     cycle with one retry, at most three restarts per region, and a
//     circuit breaker that opens after more than eight final failures.
//
// The package depends only on the standard library and knows nothing about
// HTTP routing, instance provisioning or how nodes are probed; callers wire
// those around it.
package subscription
