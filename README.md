# 🛡️ Free VPN Switcher (Browser Extension)

A free, open-source browser VPN/proxy switcher that lets you toggle a VPN on/off and select from **11 countries across 6 continents** — and now works on **every major browser**: Chrome, Edge, Brave, and Firefox.

> **Status:** Phase 2 of 5 — 11 countries + cross-browser support. See the [Phase Plan](#-phase-plan) below for what each phase adds.

---

## ⚠️ Important: How this works (and the free-server reality)

A browser extension **cannot** create a true device-wide VPN tunnel. It can only route browser traffic through a proxy via the `chrome.proxy` / `browser.proxy` API. That still gives you:

- ✅ Country switching (your browser exits from a different IP)
- ✅ Hide your real IP from websites
- ✅ Bypass simple geo-blocks
- ❌ Does **not** cover other apps (torrent clients, system updates, etc.)
- ❌ Free proxies are often slow / unreliable — replace them with your own servers for real use

**For a truly free + reliable setup**, host your own proxy on [Oracle Cloud Always Free](https://www.oracle.com/cloud/free/) VMs (2 free forever) and point this extension at them. See [Setting up free servers](#-setting-up-free-servers).

---

## 📋 Phase Plan

| Phase | Goal | Deliverable |
|-------|------|-------------|
| **1** ✅ | Core foundation: MV3 manifest, popup UI, toggle, 3 countries, Chrome support, README, git init | Working Chrome extension |
| **2** ✅ | All **11 countries** (at least 1 from each of 6 continents) + Firefox/Edge/Brave cross-browser support | Universal extension |
| **3** | Beautiful UI redesign + live IP display + connection status indicator | Polished UI |
| **4** | Ping test per country + live download speed test + per-country avg speed data | Speed features |
| **5** | Settings persistence, error handling, auto-fetch working proxies, final docs | Release-ready |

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

## 📦 What's in Phase 2

```
vpn-extension/
├── manifest.json        # MV3 manifest (Chrome/Edge/Brave + Firefox)
├── background.js        # Cross-browser background: dual proxy API, 11 countries
├── popup.html           # Popup UI with search + continent grouping
├── popup.css            # Styling with scrollable country list
├── popup.js             # Cross-browser popup logic
├── icons/
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
├── README.md            # This file
├── LICENSE              # MIT
└── .gitignore
```

### Features working in Phase 2

- ✅ On/off toggle switch (animated)
- ✅ **11 countries** across 6 continents, grouped by continent
- ✅ **Live search** filter for countries (name/city/continent/code)
- ✅ Live "Your IP" display (ipify + ipinfo + ipapi fallback chain)
- ✅ Connection status badge (OFFLINE / CONNECTED)
- ✅ Session timer (mm:ss since connect)
- ✅ Browser detection badge (shows which browser you're on)
- ✅ State persisted across browser restarts
- ✅ **Cross-browser:** Chrome, Edge, Brave (via `chrome.proxy.settings`) + Firefox (via `browser.proxy.onRequest`)

---

## 🚀 Run this extension (Windows)

> These instructions are for your machine: `C:\Users\prakh\vpn-extension`

### 1️⃣ Extract the zip

Move `vpn-extension-phase2.zip` to `C:\Users\prakh\Downloads\`, then in **PowerShell**:

```powershell
Expand-Archive -Path "C:\Users\prakh\Downloads\vpn-extension-phase2.zip" -DestinationPath "C:\Users\prakh\vpn-extension" -Force
```

Or: right-click the zip → **Extract All…** → `C:\Users\prakh\vpn-extension` → Extract.

### 2️⃣ Load in your browser

#### Chrome / Edge / Brave (Chromium)
1. Open `chrome://extensions` (or `edge://extensions` / `brave://extensions`)
2. Toggle **Developer mode** ON (top-right)
3. Click **Load unpacked**
4. Select folder: `C:\Users\prakh\vpn-extension`
5. Pin the 🛡️ icon to your toolbar

#### Firefox
1. Open `about:debugging#/runtime/this-firefox`
2. Click **Load Temporary Add-on…**
3. Select the file `C:\Users\prakh\vpn-extension\manifest.json`
4. The 🛡️ icon appears in your toolbar

> **Firefox note:** Temporary add-ons are removed when Firefox closes. For a permanent install you'd need to sign the add-on via [addons.mozilla.org](https://addons.mozilla.org/developers/) (Phase 5 covers this). For development, temporary load is fine.

### 3️⃣ Use it

- Click the icon → popup opens
- Search or scroll to find a country → click to connect (auto-toggles VPN on)
- Use the toggle switch to disconnect
- Click **Refresh IP** to re-check your public IP

---

## 🔧 Setting up free servers (replace the demo proxies)

The Phase 2 proxies are **public demo proxies** and may be slow or dead. For real use:

1. **Sign up** for [Oracle Cloud Always Free](https://www.oracle.com/cloud/free/) (free forever, no credit card charge)
2. **Create 2-3 VMs** in different regions (e.g. Mumbai + Tokyo + Frankfurt)
3. **Install a SOCKS5 proxy** on each:
   ```bash
   sudo apt update && sudo apt install -y dante-server
   # Configure /etc/danted.conf (Phase 5 docs include a full template)
   ```
4. **Edit `background.js`** — replace each country's `proxy.host` / `proxy.port` with your VM's IP and port
   - For SOCKS5, change `scheme: "http"` to `scheme: "socks5"`
5. **Reload the extension** in your browser's extension page

---

## 🐙 Push to GitHub

Your repo: `https://github.com/CodingPrakharKapoor/vpn-extension`

```powershell
cd C:\Users\prakh\vpn-extension
git add .
git commit -m "Phase 2: 11 countries + Firefox/Edge/Brave cross-browser support"
git push
```

(Your origin should already be connected from Phase 1. If not:
```powershell
git remote add origin https://github.com/CodingPrakharKapoor/vpn-extension.git
git push -u origin main
```
)

---

## 🔌 Cross-browser technical notes

This extension uses **feature detection** to support both proxy APIs:

| Browser | API used | Code path |
|---------|----------|-----------|
| Chrome / Edge / Brave | `chrome.proxy.settings.set({mode:"fixed_servers",...})` | `applyProxyChromium()` |
| Firefox | `browser.proxy.onRequest` listener returning `[{type,host,port}]` | `applyProxyFirefox()` |

The background script auto-detects which browser it's running in (`typeof browser !== "undefined"`) and routes accordingly. Storage and messaging are also normalized via a small shim (`api = browser || chrome`).

The manifest includes both `background.service_worker` (Chromium) and `background.scripts` (Firefox), plus `browser_specific_settings.gecko` for the Firefox add-on ID.

---

## ❓ Troubleshooting

| Problem | Fix |
|---------|-----|
| "Your IP" shows old IP after connect | Click **Refresh IP** — public IP lookups can be cached |
| Pages don't load when connected | Demo proxy is likely dead. Use your own server (see above) |
| Firefox: "temporary add-on gone after restart" | Expected behavior — re-load via `about:debugging` or sign it (Phase 5) |
| `chrome.proxy` errors in console | Some proxies require auth — Phase 5 adds auth support |
| Extension doesn't load | Make sure you selected the folder *containing* `manifest.json` |
| Antarctica country doesn't connect | By design — it's `127.0.0.1:9999` (no real proxy). Replace with your own relay. |

---

## 📜 License

MIT — see [LICENSE](LICENSE). Free to use, modify, distribute.

## ⚠️ Disclaimer

This extension is for **educational and personal privacy use only**. Do not use it to bypass laws, terms of service, or for any illegal activity. You are responsible for the servers you connect through.
