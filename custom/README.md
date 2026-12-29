# Modified web panel layer

Unofficial modifications on top of the upstream Arman VPN Linux Core web panel, implemented as a Cloudflare Worker injection layer (upstream program unchanged):

- Chinese localization + EN/中 language toggle next to the theme switch
- Subscription page (Misub-style groups): create/edit/delete/enable groups, custom ID, region picker (32 regions, search, select all/none)
- Copy-subscription dialog with per-client links: Default (auto-detect), Clash/mihomo, Sing-Box 1.14+, Sing-Box 1.12-1.13, Surge, Loon, V2Ray/Base64, Quantumult X
- QR code for subscription links, node preview with per-node copy
- Subscription groups stored in Cloudflare D1

## Files
- `arman-i18n-zh.js` localization + language toggle
- `arman-sub.js` / `arman-sub.css` subscription page UI
- `arman-i18n-worker.js` Worker base (serves panel + i18n)
- `build-arman-worker.py` builds the deployable Worker; set your domain and provide `arman-secrets.json` (uuid/path_secret/sub_token) locally, never commit it

Deploy the built Worker on your panel domain route `/app/*` with a D1 binding named `SUB_DB` (table `groups`).
