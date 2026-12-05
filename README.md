# 🛡️ Free VPN Switcher (Browser Extension)

A free, open-source browser VPN/proxy switcher that lets you toggle a VPN on/off and select from **11 countries across 6 continents** — and works on **every major browser**: Chrome, Edge, Brave, and Firefox.

> **Current status:** Phase 3 of 5 — **auto-fetches live free proxies** for the country you pick, tries up to 5 until one works, and shows your real IP geolocation (city/region/ISP). No more dead proxies.

---

## ⚠️ How this works (read this first)

A browser extension **cannot** create a true device-wide VPN tunnel. It can only route browser traffic through a proxy via the `chrome.proxy` / `browser.proxy` API. That still gives you:

- ✅ Country switching — your browser exits from a different IP
- ✅ Hide your real IP from websites
- ✅ Bypass simple geo-blocks
- ✅ **Now actually works** — Phase 3 fetches live proxies on demand
- ❌ Does **not** cover other apps (torrent clients, system updates, etc.)

Free proxies are shared and slow. For a faster, more reliable setup, host your own proxy on [Oracle Cloud Always Free](https://www.oracle.com/cloud/free/) VMs (see [Setting up free servers](#-setting-up-free-servers)).

---

## 📋 Phase Plan

| Phase | Goal | Status |
|-------|------|--------|
| **1** | Core foundation: MV3 manifest, popup UI, toggle, 3 countries, Chrome support | ✅ Done |
| **2** | All **11 countries** (6 continents) + Firefox/Edge/Brave cross-browser support | ✅ Done |
| **2.1** | Dead-proxy detection: fetch timeout, Test Connection button, connection health indicator | ✅ Done |
| **3** | **Auto-fetch live free proxies** (proxyscrape + geonode), multi-proxy retry, IP geolocation, polished UI | ✅ Done |
| **4** | Ping test per country + live download speed test + per-country avg speed data | ⏳ Planned |
| **5** | Settings persistence UI, proxy auth, auto-fetch improvements, Firefox signing, final docs | ⏳ Planned |

### Country list (Phase 2+ — 6 continents, 11 countries)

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
| Antarctica | 🇦🇶 Antarctica | McMurdo (concept relay — no live proxies available) |

---

## 📦 What's in this repository

```
vpn-extension/
├── manifest.json        # MV3 manifest (Chrome/Edge/Brave + Firefox)
├── background.js        # Auto-fetch proxies, multi-proxy retry, geolocation, cross-browser
├── popup.html           # Popup UI: status card, geo block, action buttons, country list
├── popup.css            # Polished styling: gradient header, modern cards, animations
├── popup.js             # Cross-browser popup logic + connection-state rendering
├── icons/               # 16/48/128 px shield icons
├── README.md            # This file
├── LICENSE              # MIT
└── .gitignore
```

### Features working now (Phase 3)

- ✅ On/off toggle switch (animated)
- ✅ **11 countries** across 6 continents, grouped by continent
- ✅ Live country search filter (name / city / continent / code)
- ✅ **Auto-fetches live free proxies** from proxyscrape API (primary) + geonode (fallback) when you pick a country
- ✅ **Multi-proxy retry**: tries up to 5 fetched proxies until one actually routes traffic
- ✅ **IP geolocation**: shows your current IP plus city, region, country, and ISP/org (via ipinfo.io)
- ✅ **Active proxy server** displayed (e.g. `64.188.29.191:8080 (proxyscrape)`)
- ✅ Connection health indicator: `Not connected` / `Fetching proxies…` / `Testing proxy…` / `Connected · N ms` / `Unreachable — no working proxy`
- ✅ **Test Connection** button — re-verifies the current proxy and updates latency
- ✅ **Refresh Proxies** button — re-fetches a fresh proxy pool for the current country
- ✅ Session timer, browser detection badge
- ✅ State persisted across browser restarts (auto-reconnects on startup)
- ✅ Cross-browser: Chrome, Edge, Brave + Firefox

---

## 🚀 Getting started

### Prerequisites

- A Chromium-based browser (Chrome 102+, Edge, Brave) **or** Firefox 115+
- Internet access (the extension fetches live proxy lists and geolocation data)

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

> ⚠️ **Firefox note:** Temporary add-ons are removed when Firefox closes. For a permanent install, the add-on must be signed via [addons.mozilla.org](https://addons.mozilla.org/developers/) — covered in Phase 5.

### 3. Use it

1. Click the 🛡️ toolbar icon to open the popup
2. Pick a country — the extension fetches a fresh pool of live proxies and tries them automatically
3. Watch the **Connection** row: `Fetching proxies…` → `Testing proxy…` → `Connected · N ms` (or `Unreachable` if all 5 fail)
4. The **Your IP** row updates to show your new IP, with city/region/country/ISP below it
5. The **via** row shows which proxy server you're actually routed through
6. Use **Test** to re-check latency, or **Refresh Proxies** to grab a new pool if the current one is slow

> 💡 Free proxy pools change constantly. If a country shows **Unreachable**, click **Refresh Proxies** — a fresh fetch usually finds working ones.

---

## 🔧 How the auto-fetch works (Phase 3 technical detail)

When you select a country, the background script:

1. **Fetches a proxy pool** from two sources (deduplicated):
   - **proxyscrape v2** — `https://api.proxyscrape.com/v2/?...&country=<CC>` returns plain `ip:port` lines
   - **geonode** — `https://proxylist.geonode.com/api/proxy-list?country=<CC>...` returns JSON with ip/port/protocols
2. **Appends the hardcoded fallback** proxy from `background.js` as a last resort
3. **Tries up to 5 proxies** one by one: applies each via the browser proxy API, then attempts a real fetch through it
4. On the **first proxy that routes traffic**, it measures latency, fetches the new IP's geolocation, and saves everything to state
5. If all 5 fail, it marks the connection **Unreachable** so you can hit **Refresh Proxies**

All fetches use a 6-8 second timeout so the extension never hangs — a lesson from the Phase 2.1 bug fix.

---

## 🔧 Setting up your own servers (optional, for speed/reliability)

Free proxies are shared and slow. For a faster, dedicated setup:

1. **Sign up** for [Oracle Cloud Always Free](https://www.oracle.com/cloud/free/) (free forever, no charge)
2. **Create VMs** in different regions
3. **Install a SOCKS5 proxy** on each:
   ```bash
   sudo apt update && sudo apt install -y dante-server
   # Configure /etc/danted.conf (Phase 5 will include a full template)
   ```
4. **Edit `background.js`** — replace each country's `proxy` field with your VM's IP/port. To force the extension to use your server instead of auto-fetched ones, set `MAX_PROXIES_TO_TRY = 1` near the top of the file.
5. **Reload the extension**

Other free-tier options:
- **Google Cloud free tier** — 1 `e2-micro` VM in `us-central1`, `us-east1`, or `us-west1` (US only)
- **VPNGate** (University of Tsukuba) — volunteer-run servers, very volatile

---

## 🔌 Cross-browser technical notes

This extension uses **feature detection** to support both proxy APIs with a single codebase:

| Browser | API used | Code path |
|---------|----------|-----------|
| Chrome / Edge / Brave | `chrome.proxy.settings.set({mode:"fixed_servers",...})` | `applyProxyChromium()` |
| Firefox | `browser.proxy.onRequest` listener returning `[{type,host,port}]` | `applyProxyFirefox()` |

The background script auto-detects the browser at runtime (`typeof browser !== "undefined"`) and routes accordingly. Storage and messaging are normalized via a small shim (`api = browser || chrome`).

The manifest includes both `background.service_worker` (Chromium MV3) and `background.scripts` (Firefox MV3), plus `browser_specific_settings.gecko` for the Firefox add-on ID.

---

## ❓ Troubleshooting

| Problem | Fix |
|---------|-----|
| Connection shows **Unreachable** | Click **Refresh Proxies** — free pools change constantly. Try a different country too. |
| Antarctica always fails | By design — no real proxies exist there. It's a concept entry. |
| Connection is very slow | Free proxies are shared. Use your own server for speed (see above). |
| "Your IP" still shows my real IP after connect | The proxy fell back to direct. Check the Connection row — it should say **Unreachable**. Hit Refresh Proxies. |
| Firefox: add-on gone after restart | Expected for temporary add-ons. Reload via `about:debugging` or wait for Phase 5 signing. |
| Extension doesn't load | Select the folder *containing* `manifest.json`, not a parent folder. |
| `chrome.proxy` errors in console | Some proxies require auth — Phase 5 adds auth support. |

---

## 🛣️ Roadmap (Phases 4-5)

- **Phase 4 — Speed features:** ping test per country, live download speed test, per-country average speed data, smart country ranking by latency
- **Phase 5 — Release-ready:** settings persistence UI, proxy auth support, smarter proxy pool ranking, Firefox add-on signing, full deployment docs

---

## 📜 License

MIT — see [LICENSE](LICENSE). Free to use, modify, and distribute.

## ⚠️ Disclaimer

This extension is for **educational and personal privacy use only**. Do not use it to bypass laws, terms of service, or for any illegal activity. The proxies are fetched from public lists — you are responsible for the servers you connect through.
