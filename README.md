# 🛡️ Free VPN Switcher (Browser Extension)

A free, open-source browser VPN/proxy switcher that lets you toggle a VPN on/off and select from multiple countries — across all major browsers (Chrome, Edge, Brave, Firefox).

> **Status:** Phase 1 of 5 — core toggle + 3 demo countries on Chrome/Edge/Brave. See the [Phase Plan](#-phase-plan) below for what each phase adds.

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
| **2** | All **11 countries** (at least 1 from each of 6 continents) + Firefox/Edge/Brave cross-browser support | Universal extension |
| **3** | Beautiful UI redesign + live IP display + connection status indicator | Polished UI |
| **4** | Ping test per country + live download speed test + per-country avg speed data | Speed features |
| **5** | Settings persistence, error handling, auto-fetch working proxies, final docs | Release-ready |

### Country roadmap (Phase 2 — 6 continents, 11 countries)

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
| Antarctica | 🇦🇶 (via research-station relay) | — |

---

## 📦 What's in Phase 1

```
vpn-extension/
├── manifest.json        # MV3 manifest (Chrome/Edge/Brave)
├── background.js        # Service worker: proxy logic, storage, messaging
├── popup.html           # Popup UI markup
├── popup.css            # Popup styling
├── popup.js             # Popup logic (toggle, country select, IP display)
├── icons/
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
├── README.md            # This file
├── LICENSE              # MIT
└── .gitignore
```

### Features working in Phase 1

- ✅ On/off toggle switch
- ✅ Country selector (US, Germany, India)
- ✅ Live "Your IP" display (via ipify / ipinfo.io)
- ✅ Connection status badge (OFFLINE / CONNECTED)
- ✅ Session timer (mm:ss since connect)
- ✅ State persisted across browser restarts

---

## 🚀 Run this extension (Windows)

> These instructions are for your machine: `C:\Users\prakh\vpn-extension`

### 1. Extract the zip

1. Download `vpn-extension-phase1.zip`
2. Move it to `C:\Users\prakh\Downloads\`
3. In **PowerShell** or **Command Prompt**:
   ```powershell
   cd C:\Users\prakh\Downloads
   Expand-Archive .\vpn-extension-phase1.zip -DestinationPath C:\Users\prakh\vpn-extension -Force
   ```
   (Or right-click the zip → **Extract All…** → `C:\Users\prakh\vpn-extension`)

### 2. Load in Chrome / Edge / Brave

1. Open `chrome://extensions` (or `edge://extensions`, `brave://extensions`)
2. Turn on **Developer mode** (top-right toggle)
3. Click **Load unpacked**
4. Select the folder `C:\Users\prakh\vpn-extension`
5. The 🛡️ VPN Switcher icon appears in your toolbar — pin it for easy access

### 3. Use it

- Click the icon → popup opens
- Pick a country → VPN auto-connects
- Toggle the switch to disconnect
- Click **Refresh IP** to re-check your public IP

---

## 🔧 Setting up free servers (replace the demo proxies)

The Phase 1 proxies are **public demo proxies** and may be slow or dead. For real use:

1. **Sign up** for [Oracle Cloud Always Free](https://www.oracle.com/cloud/free/) (free forever, no credit card charge)
2. **Create 2 VMs** in different regions (e.g. Mumbai + Tokyo)
3. **Install a SOCKS5 proxy** on each:
   ```bash
   sudo apt update && sudo apt install -y dante-server
   # Configure /etc/danted.conf (see Phase 5 docs for full template)
   ```
4. **Edit `background.js`** — replace each country's `proxy.host` / `proxy.port` with your VM's IP and port
5. **Reload the extension** in `chrome://extensions`

---

## 🐙 Push to GitHub

Your repo: `https://github.com/CodingPrakharKapoor/vpn-extension`

```powershell
cd C:\Users\prakh\vpn-extension
git init
git add .
git commit -m "Phase 1: core VPN toggle + 3 countries + Chrome support"
git branch -M main
git remote add origin https://github.com/CodingPrakharKapoor/vpn-extension.git
git push -u origin main
```

For each later phase, repeat:
```powershell
cd C:\Users\prakh\vpn-extension
# extract the new phase zip over the existing folder
git add .
git commit -m "Phase N: <description>"
git push
```

---

## ❓ Troubleshooting

| Problem | Fix |
|---------|-----|
| "Your IP" shows old IP after connect | Click **Refresh IP** — public IP lookups can be cached |
| Pages don't load when connected | Demo proxy is likely dead. Use your own server (see above) |
| `chrome.proxy` errors in console | Some proxies require auth — Phase 5 adds auth support |
| Extension doesn't load | Make sure you selected the folder *containing* `manifest.json`, not a parent folder |

---

## 📜 License

MIT — see [LICENSE](LICENSE). Free to use, modify, distribute.

## ⚠️ Disclaimer

This extension is for **educational and personal privacy use only**. Do not use it to bypass laws, terms of service, or for any illegal activity. You are responsible for the servers you connect through.
