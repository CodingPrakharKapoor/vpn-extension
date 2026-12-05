# 🛡️ Free VPN Switcher (Browser Extension)

A free, open-source browser VPN/proxy switcher that lets you toggle a VPN on/off and select from **11 countries across 6 continents** — works on **every major browser**: Chrome, Edge, Brave, and Firefox.

> **Current status:** Phase 4 of 5 — **cached working proxies**, **background auto-recovery** (no more mid-session dropouts), **speed test**, and **sort countries by speed**.

---

## ⚠️ How this works (read this first)

A browser extension **cannot** create a true device-wide VPN tunnel. It routes browser traffic through a proxy via the `chrome.proxy` / `browser.proxy` API. That gives you:

- ✅ Country switching — your browser exits from a different IP
- ✅ Hide your real IP from websites
- ✅ Bypass simple geo-blocks
- ✅ **Now reliable** — Phase 4 caches working proxies and auto-recovers when one dies
- ❌ Does **not** cover other apps (torrent clients, system updates, etc.)

Free proxies are shared and slow. For a faster, dedicated setup, host your own proxy on [Oracle Cloud Always Free](https://www.oracle.com/cloud/free/) VMs (see [Setting up free servers](#-setting-up-free-servers)).

---

## 📋 Phase Plan

| Phase | Goal | Status |
|-------|------|--------|
| **1** | Core foundation: MV3 manifest, popup UI, toggle, 3 countries, Chrome support | ✅ Done |
| **2** | All **11 countries** (6 continents) + Firefox/Edge/Brave cross-browser support | ✅ Done |
| **2.1** | Dead-proxy detection: fetch timeout, Test Connection button, connection health indicator | ✅ Done |
| **3** | Auto-fetch live free proxies (proxyscrape + geonode), multi-proxy retry, IP geolocation, polished UI | ✅ Done |
| **4** | **Cached working proxies**, **background auto-recovery**, **speed test**, **per-country latency history + sort-by-speed** | ✅ Done |
| **5** | Settings persistence UI, proxy auth, Firefox signing, final docs | ⏳ Planned |

### Country list (6 continents, 11 countries)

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
| Antarctica | 🇦🇶 Antarctica | McMurdo (concept relay — no live proxies) |

---

## 📦 What's in this repository

```
vpn-extension/
├── manifest.json        # MV3 manifest (Chrome/Edge/Brave + Firefox)
├── background.js        # Cached proxies, auto-recovery alarm, speed test, geolocation
├── popup.html           # Popup UI: metrics row, speed/sort controls, country list
├── popup.css            # Styling: gradient header, metrics, latency badges
├── popup.js             # Cross-browser popup logic + sort-by-speed
├── icons/               # 16/48/128 px shield icons
├── README.md            # This file
├── LICENSE              # MIT
└── .gitignore
```

### Features working now (Phase 4)

- ✅ On/off toggle switch (animated)
- ✅ **11 countries** across 6 continents, grouped by continent
- ✅ Live country search filter
- ✅ Auto-fetches live free proxies from proxyscrape + geonode
- ✅ Multi-proxy retry (up to 5 per connect)
- ✅ **Cached working proxies** — successful proxies saved per country; reconnect is instant
- ✅ **Background auto-recovery** — every 60s the active proxy is re-tested; if it died, the extension silently switches to the next cached proxy, and re-fetches if the whole pool is exhausted
- ✅ **Speed test** — measures real download throughput (KB/s or MB/s) through the active proxy via Cloudflare's speed endpoint
- ✅ **Per-country latency history** — last 10 latencies averaged and shown as a colored badge on each country (green < 500ms / amber < 1500ms / red otherwise)
- ✅ **Sort-by-speed toggle** — flatten the country list and sort fastest-first based on average latency
- ✅ IP geolocation: city / region / country / ISP
- ✅ Active proxy server displayed
- ✅ Connection health: `Not connected` / `Recovering / fetching…` / `Testing proxy…` / `Connected · N ms` / `Unreachable`
- ✅ Test / Speed / Refresh action buttons
- ✅ Cross-browser: Chrome, Edge, Brave + Firefox

---

## 🚀 Getting started

### Prerequisites

- A Chromium-based browser (Chrome 102+, Edge, Brave) **or** Firefox 115+
- Internet access (the extension fetches live proxy lists, geolocation, and speed-test data)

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
2. (Optional) Click **Sort: Default** → switches to **By Speed** to rank countries by your measured average latency
3. Pick a country — the extension tries cached proxies first (instant if you've used this country before), then fetches fresh ones
4. Watch the **Connection** row: `Recovering / fetching…` → `Testing proxy…` → `Connected · N ms`
5. **Latency** and **Speed** metrics update in the card. Hit **Speed** to run a fresh download test.
6. **Auto-recovery runs in the background** — if your proxy dies mid-session, the extension silently switches to another cached proxy without you touching anything
7. Hit **Refresh** to force a fresh proxy fetch if speeds are bad

> 💡 First connect to a country is slow (fetch + retry). Second connect is instant (cached). The longer you use it, the more reliable it gets.

---

## 🔧 How Phase 4 reliability works

### Proxy cache

When a proxy successfully routes traffic, it's saved to `storage.local` under `proxyCache.<COUNTRY_CODE>` (most-recently-verified first, capped at 10). Next time you select that country, cached proxies are tried first — no network fetch needed, so reconnect is near-instant.

### Auto-recovery alarm

A `chrome.alarms` (Firefox: `browser.alarms`) timer fires every 60 seconds while you're connected. It re-tests the active proxy with a small fetch:
- **Still alive** → latency is recorded (improves your average), status stays `Connected`
- **Dead** → extension marks `Recovering / fetching…`, tries the next cached proxy, and if the whole pool is exhausted, re-fetches from proxyscrape/geonode and tries again

This is what fixes the "sometimes works, sometimes doesn't" problem from Phase 3 — dead proxies no longer require manual intervention.

### Speed test

Hits `https://speed.cloudflare.com/__down?bytes=500000` (500 KB) through the active proxy, measures elapsed time, and reports KB/s (or MB/s above 1 MB/s). The result is colored: green > 200 KB/s, amber > 50 KB/s, red otherwise.

### Latency history

Every successful connection test appends the latency to `latencyHistory.<COUNTRY_CODE>` (capped at 10 entries). The average is shown as a colored badge next to each country in the list, and the **Sort: By Speed** toggle uses these averages to rank countries fastest-first.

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

The background script auto-detects the browser at runtime (`typeof browser !== "undefined"`) and routes accordingly. Storage, messaging, and alarms are all normalized via a small shim (`api = browser || chrome`).

The manifest includes both `background.service_worker` (Chromium MV3) and `background.scripts` (Firefox MV3), plus `browser_specific_settings.gecko` for the Firefox add-on ID.

---

## ❓ Troubleshooting

| Problem | Fix |
|---------|-----|
| Connection shows **Unreachable** | Hit **Refresh** to force a fresh proxy fetch. Try another country. |
| Connection dropped mid-session | Auto-recovery should fix this within 60s. If not, hit **Refresh**. |
| Antarctica always fails | By design — no real proxies exist there. It's a concept entry. |
| Speed test shows very low KB/s | Free proxies are shared and slow. Use your own server for speed. |
| "Your IP" still shows my real IP | The proxy fell back to direct. Check the Connection row; hit Refresh. |
| Latency badges all show "—" | You haven't connected to those countries yet. Badges appear after first successful connect. |
| Firefox: add-on gone after restart | Expected for temporary add-ons. Reload via `about:debugging` or wait for Phase 5 signing. |
| Extension doesn't load | Select the folder *containing* `manifest.json`, not a parent folder. |

---

## 🛣️ Roadmap (Phase 5)

- **Settings persistence UI** — manage cached proxies, clear history, set preferences
- **Proxy auth support** — username/password proxies
- **Smarter proxy pool ranking** — sort by uptime/success rate, not just order
- **Firefox add-on signing** — permanent install via addons.mozilla.org
- **Full deployment docs** — Oracle Cloud + dante-server template

---

## 📜 License

MIT — see [LICENSE](LICENSE). Free to use, modify, and distribute.

## ⚠️ Disclaimer

This extension is for **educational and personal privacy use only**. Do not use it to bypass laws, terms of service, or for any illegal activity. The proxies are fetched from public lists — you are responsible for the servers you connect through.
