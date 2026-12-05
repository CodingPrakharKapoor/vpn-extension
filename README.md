# 🛡️ Free VPN Switcher (Browser Extension)

A free, open-source browser VPN/proxy switcher that lets you toggle a VPN on/off and select from **11 countries across 6 continents** — and works on **every major browser**: Chrome, Edge, Brave, and Firefox.

> **Current status:** Phase 2.1 of 5 — 11 countries, cross-browser support, and dead-proxy detection so you always know whether your connection actually works.

---

## ⚠️ How this works (read this first)

A browser extension **cannot** create a true device-wide VPN tunnel. It can only route browser traffic through a proxy via the `chrome.proxy` / `browser.proxy` API. That still gives you:

- ✅ Country switching — your browser exits from a different IP
- ✅ Hide your real IP from websites
- ✅ Bypass simple geo-blocks
- ❌ Does **not** cover other apps (torrent clients, system updates, etc.)
- ❌ Free proxies are often slow / unreliable — replace them with your own servers for real use

**For a truly free + reliable setup**, host your own proxy on [Oracle Cloud Always Free](https://www.oracle.com/cloud/free/) VMs (2 free forever) and point this extension at them. See [Setting up free servers](#-setting-up-free-servers).

---

## 📋 Phase Plan

| Phase | Goal | Status |
|-------|------|--------|
| **1** | Core foundation: MV3 manifest, popup UI, toggle, 3 countries, Chrome support, README | ✅ Done |
| **2** | All **11 countries** (at least 1 from each of 6 continents) + Firefox/Edge/Brave cross-browser support | ✅ Done |
| **2.1** | Dead-proxy detection: fetch timeout, **Test Connection** button, connection health indicator (off / connecting / testing / connected / unreachable) | ✅ Done |
| **3** | Beautiful UI redesign + live IP geolocation (city/ISP/flag) + animated connection states | ⏳ Planned |
| **4** | Ping test per country + live download speed test + per-country avg speed data | ⏳ Planned |
| **5** | Settings persistence, error handling, auto-fetch working proxies, Firefox signing, final docs | ⏳ Planned |

### Country list (Phase 2 — 6 continents, 11 countries)

| Continent | Country | City |
|-----------|---------|------|
| North America | 🇺🇸 United States | New York |
| South America | 🇧🇷 Brazil | São Paulo |
| Europe | 🇩🇪 Germany | Frankfurt |
| Europe | 🇬🇧 United Kingdom | London |
| Europe | 🇫🇷 France | Paris |
| Asia | 🇮🇳 India | Mumbai |
| Asia | 🇯🇵 Japan | Tokyo |
| Asia | 🇸🇬 Singapore | Singapore |
| Africa | 🇿🇦 South Africa | Johannesburg |
| Oceania | 🇦🇺 Australia | Sydney |
| Antarctica | 🇦🇶 Antarctica | McMurdo (concept relay) |

---

## 📦 What's in this repository

```
vpn-extension/
├── manifest.json        # MV3 manifest (Chrome/Edge/Brave + Firefox)
├── background.js        # Cross-browser background: dual proxy API, 11 countries, connection testing
├── popup.html           # Popup UI: status card, Test Connection button, country list
├── popup.css            # Styling with connection-health indicator
├── popup.js             # Cross-browser popup logic + connection-state rendering
├── icons/
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
├── README.md            # This file
├── LICENSE              # MIT
└── .gitignore
```

### Features working now (Phase 2.1)

- ✅ On/off toggle switch (animated)
- ✅ **11 countries** across 6 continents, grouped by continent
- ✅ **Live search** filter for countries (name / city / continent / code)
- ✅ Live "Your IP" display with 3-endpoint fallback (ipify → ipinfo → ipapi)
- ✅ Connection status badge (OFF / ON)
- ✅ Session timer (mm:ss since connect)
- ✅ Browser detection badge (Chromium vs Firefox)
- ✅ **Connection health indicator** — colored dot + text: Not connected / Connecting… / Testing… / Connected · N ms / Unreachable — proxy is dead
- ✅ **Test Connection** button — measures latency and verifies the proxy actually routes traffic (8s timeout, never hangs)
- ✅ State persisted across browser restarts
- ✅ **Cross-browser:** Chrome, Edge, Brave (`chrome.proxy.settings`) + Firefox (`browser.proxy.onRequest`)

---

## 🚀 Getting started

### Prerequisites

- A Chromium-based browser (Chrome 102+, Edge, Brave) **or** Firefox 115+
- That's it — no build step, no dependencies

### 1. Clone the repository

```bash
git clone https://github.com/CodingPrakharKapoor/vpn-extension.git
cd vpn-extension
```

### 2. Load the extension

#### Chrome / Edge / Brave (Chromium)

1. Open `chrome://extensions` (or `edge://extensions` / `brave://extensions`)
2. Toggle **Developer mode** ON (top-right)
3. Click **Load unpacked**
4. Select the cloned `vpn-extension` folder (the one containing `manifest.json`)
5. The 🛡️ VPN Switcher icon appears in your toolbar — pin it for easy access

#### Firefox

1. Open `about:debugging#/runtime/this-firefox`
2. Click **Load Temporary Add-on…**
3. Select the `manifest.json` file inside the `vpn-extension` folder
4. The 🛡️ icon appears in your toolbar

> ⚠️ **Firefox note:** Temporary add-ons are removed when Firefox closes. For a permanent install, the add-on must be signed via [addons.mozilla.org](https://addons.mozilla.org/developers/) — that's covered in Phase 5. For development and testing, temporary load is fine.

### 3. Use it

1. Click the 🛡️ toolbar icon to open the popup
2. Search or scroll to pick a country → click to connect (auto-toggles VPN on)
3. Watch the **Connection** row: it will go `Connecting…` → `Testing…` → either `Connected · N ms` or `Unreachable — proxy is dead`
4. Click **Test Connection** any time to re-check latency
5. Toggle the switch off (or pick a different country) to disconnect

> 💡 If a country shows **Unreachable**, it means the demo proxy for that country is offline. Try another country, or set up your own proxy (next section).

---

## 🔧 Setting up free servers (replace the demo proxies)

The 11 country proxies shipped in `background.js` are **public demo proxies** and may be slow or dead — they exist so you can see the full UI flow immediately. For real, reliable use:

1. **Sign up** for [Oracle Cloud Always Free](https://www.oracle.com/cloud/free/) (free forever, no charge)
2. **Create 2-3 VMs** in different regions (e.g. Mumbai + Tokyo + Frankfurt)
3. **Install a SOCKS5 proxy** on each VM:
   ```bash
   sudo apt update && sudo apt install -y dante-server
   # Configure /etc/danted.conf (Phase 5 will include a full template)
   ```
4. **Edit `background.js`** — replace each country's `proxy.host` / `proxy.port` with your VM's IP and port. For SOCKS5, change `scheme: "http"` to `scheme: "socks5"`.
5. **Reload the extension** in your browser's extensions page

Other free-tier options that work:
- **Google Cloud free tier** — 1 `e2-micro` VM in `us-central1`, `us-east1`, or `us-west1` (US only)
- **VPNGate** (University of Tsukuba) — volunteer-run servers, very volatile

---

## 🔌 Cross-browser technical notes

This extension uses **feature detection** to support both proxy APIs with a single codebase:

| Browser | API used | Code path |
|---------|----------|-----------|
| Chrome / Edge / Brave | `chrome.proxy.settings.set({mode:"fixed_servers",...})` | `applyProxyChromium()` |
| Firefox | `browser.proxy.onRequest` listener returning `[{type,host,port}]` | `applyProxyFirefox()` |

The background script auto-detects which browser it's running in (`typeof browser !== "undefined"`) and routes accordingly. Storage and messaging are normalized via a small shim (`api = browser || chrome`) so the rest of the code is browser-agnostic.

The manifest includes both `background.service_worker` (Chromium MV3) and `background.scripts` (Firefox MV3), plus `browser_specific_settings.gecko` for the Firefox add-on ID.

### Phase 2.1 changes (the bug fix)

| Problem in Phase 2 | Fix in Phase 2.1 |
|--------------------|------------------|
| `fetchPublicIP()` had no timeout → popup hung on "loading…" forever when proxy was dead | Added `fetchWithTimeout()` with a 6s `AbortController` timeout |
| No way to know if the proxy actually worked | New `TEST_CONNECTION` message: times a fetch through the active proxy (8s timeout) |
| Connection status was a binary on/off | New `connStatus` state: `off` / `connecting` / `testing` / `connected` / `unreachable` |
| No latency feedback | `lastLatencyMs` stored and shown next to "Connected" |
| UI didn't reflect failures | New colored dot + text in popup, plus red card border on `unreachable` |

---

## ❓ Troubleshooting

| Problem | Fix |
|---------|-----|
| Connection shows **Unreachable** | The demo proxy for that country is offline. Try another country or set up your own (see above). |
| "Your IP" shows my real IP after connecting | The proxy is dead — the browser fell back to direct. Check the Connection row; it should say **Unreachable**. |
| Firefox: "temporary add-on gone after restart" | Expected behavior — re-load via `about:debugging`, or wait for Phase 5 (signed add-on). |
| Pages load very slowly when connected | Demo proxies are shared and slow. Use your own server for speed. |
| Extension doesn't load | Make sure you selected the folder *containing* `manifest.json`, not a parent folder. |
| Antarctica country always shows Unreachable | By design — it points to `127.0.0.1:9999` (no real proxy). Replace it with your own relay if you need it. |
| `chrome.proxy` errors in console | Some proxies require authentication — Phase 5 adds auth support. |

---

## 🛣️ Roadmap (Phases 3-5)

- **Phase 3 — Polished UI:** modern gradient cards, animated connection states, live IP geolocation (city/ISP/country flag from IP), micro-interactions
- **Phase 4 — Speed features:** ping test per country, live download speed test, per-country average speed data
- **Phase 5 — Release-ready:** settings persistence UI, proxy auth support, auto-fetch of working public proxies, Firefox add-on signing, full deployment docs

---

## 📜 License

MIT — see [LICENSE](LICENSE). Free to use, modify, and distribute.

## ⚠️ Disclaimer

This extension is for **educational and personal privacy use only**. Do not use it to bypass laws, terms of service, or for any illegal activity. You are responsible for the servers you connect through.
