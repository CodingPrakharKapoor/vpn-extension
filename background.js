// Free VPN Switcher - Service Worker (Phase 1)
// Handles proxy on/off, country switching, IP lookups, and storage.

// -----------------------------------------------------------------------------
// Country catalog (Phase 1: 3 sample countries - one per major region).
// In Phase 2 this list grows to 11 countries covering all 6 continents.
// IMPORTANT: These are placeholder demo proxies. Replace host/port/credentials
// with your own server details (see README "Setting up free servers").
// -----------------------------------------------------------------------------
const COUNTRIES = [
  {
    code: "US",
    name: "United States",
    flag: "🇺🇸",
    continent: "North America",
    city: "New York",
    proxy: {
      scheme: "http",
      host: "198.23.183.202",
      port: 8181
    }
  },
  {
    code: "DE",
    name: "Germany",
    flag: "🇩🇪",
    continent: "Europe",
    city: "Frankfurt",
    proxy: {
      scheme: "http",
      host: "185.199.229.156",
      port: 7492
    }
  },
  {
    code: "IN",
    name: "India",
    flag: "🇮🇳",
    continent: "Asia",
    city: "Mumbai",
    proxy: {
      scheme: "http",
      host: "103.21.244.100",
      port: 80
    }
  }
];

// -----------------------------------------------------------------------------
// Default state persisted in chrome.storage.local
// -----------------------------------------------------------------------------
const DEFAULT_STATE = {
  enabled: false,
  countryCode: null,
  connectedAt: null
};

// -----------------------------------------------------------------------------
// Apply (or remove) the proxy based on stored state
// -----------------------------------------------------------------------------
function applyProxy(state) {
  return new Promise((resolve) => {
    if (!state.enabled || !state.countryCode) {
      chrome.proxy.settings.clear({ scope: "regular" }, () => {
        resolve({ connected: false });
      });
      return;
    }

    const country = COUNTRIES.find((c) => c.code === state.countryCode);
    if (!country) {
      chrome.proxy.settings.clear({ scope: "regular" }, () => {
        resolve({ connected: false });
      });
      return;
    }

    const config = {
      mode: "fixed_servers",
      rules: {
        singleProxy: {
          scheme: country.proxy.scheme,
          host: country.proxy.host,
          port: country.proxy.port
        }
      }
    };

    chrome.proxy.settings.set({ value: config, scope: "regular" }, () => {
      resolve({ connected: true, country });
    });
  });
}

// -----------------------------------------------------------------------------
// Persist state + apply proxy + notify any open popups
// -----------------------------------------------------------------------------
async function setState(partial) {
  const current = await chrome.storage.local.get(DEFAULT_STATE);
  const next = { ...current, ...partial };
  await chrome.storage.local.set(next);
  const result = await applyProxy(next);
  chrome.runtime.sendMessage({ type: "STATE_UPDATED", state: next, result }).catch(() => {});
  return next;
}

// -----------------------------------------------------------------------------
// Fetch the current public IP (used to show "your IP" in the popup)
// -----------------------------------------------------------------------------
async function fetchPublicIP() {
  try {
    const res = await fetch("https://api.ipify.org?format=json", { cache: "no-store" });
    if (!res.ok) throw new Error("ipify failed");
    const data = await res.json();
    return data.ip || null;
  } catch (e) {
    // Fallback to ipinfo.io
    try {
      const res2 = await fetch("https://ipinfo.io/json", { cache: "no-store" });
      const data2 = await res2.json();
      return data2.ip || null;
    } catch (e2) {
      return null;
    }
  }
}

// -----------------------------------------------------------------------------
// Message router (popup -> service worker)
// -----------------------------------------------------------------------------
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    switch (msg?.type) {
      case "GET_COUNTRIES":
        sendResponse({ countries: COUNTRIES });
        return;

      case "GET_STATE": {
        const state = await chrome.storage.local.get(DEFAULT_STATE);
        sendResponse({ state });
        return;
      }

      case "TOGGLE_VPN": {
        const current = await chrome.storage.local.get(DEFAULT_STATE);
        const newEnabled = !current.enabled;
        const next = await setState({
          enabled: newEnabled,
          connectedAt: newEnabled ? Date.now() : null
        });
        sendResponse({ state: next });
        return;
      }

      case "SELECT_COUNTRY": {
        const next = await setState({
          countryCode: msg.countryCode,
          enabled: true,
          connectedAt: Date.now()
        });
        sendResponse({ state: next });
        return;
      }

      case "DISCONNECT": {
        const next = await setState({ enabled: false, connectedAt: null });
        sendResponse({ state: next });
        return;
      }

      case "GET_IP":
        sendResponse({ ip: await fetchPublicIP() });
        return;

      default:
        sendResponse({ error: "unknown_message" });
    }
  })();
  return true; // keep channel open for async sendResponse
});

// -----------------------------------------------------------------------------
// On install / startup: initialise storage with defaults
// -----------------------------------------------------------------------------
chrome.runtime.onInstalled.addListener(async () => {
  const existing = await chrome.storage.local.get();
  if (existing.countryCode === undefined) {
    await chrome.storage.local.set(DEFAULT_STATE);
  }
  console.log("[VPN Switcher] Phase 1 installed. State:", await chrome.storage.local.get());
});

chrome.runtime.onStartup.addListener(() => {
  console.log("[VPN Switcher] Browser started - restoring proxy state");
  chrome.storage.local.get(DEFAULT_STATE).then(applyProxy);
});

// -----------------------------------------------------------------------------
// Proxy error logging (helps debugging dead proxies)
// -----------------------------------------------------------------------------
chrome.proxy.onProxyError.addListener((err) => {
  console.error("[VPN Switcher] Proxy error:", err);
});
