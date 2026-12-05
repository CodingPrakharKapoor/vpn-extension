// Free VPN Switcher - Service Worker / Background (Phase 2)
// Cross-browser: works on Chrome, Edge, Brave (chromium.proxy) AND Firefox (browser.proxy.onRequest).
// 11 countries across 6 continents.

// -----------------------------------------------------------------------------
// Cross-browser API shim
// Firefox exposes `browser.*` (Promise-based). Chromium exposes `chrome.*` (callback-based).
// We normalize to a single `api` object so the rest of the file is browser-agnostic.
// -----------------------------------------------------------------------------
const api = typeof browser !== "undefined" ? browser : chrome;
const isFirefox = typeof browser !== "undefined" && typeof browser.proxy !== "undefined" && typeof browser.proxy.onRequest !== "undefined";
const isChromium = typeof chrome !== "undefined" && typeof chrome.proxy !== "undefined" && typeof chrome.proxy.settings !== "undefined";

// -----------------------------------------------------------------------------
// Country catalog - 11 countries, 6 continents
// IMPORTANT: Demo proxies below are public placeholders and may be slow/dead.
// Replace host/port with your own server details (see README "Setting up free servers").
// -----------------------------------------------------------------------------
const COUNTRIES = [
  // North America
  { code: "US", name: "United States",  flag: "🇺🇸", continent: "North America", city: "New York",     proxy: { scheme: "http",   host: "198.23.183.202",  port: 8181 } },
  // South America
  { code: "BR", name: "Brazil",         flag: "🇧🇷", continent: "South America", city: "São Paulo",    proxy: { scheme: "http",   host: "177.91.252.138",  port: 8080 } },
  // Europe
  { code: "DE", name: "Germany",        flag: "🇩🇪", continent: "Europe",        city: "Frankfurt",   proxy: { scheme: "http",   host: "185.199.229.156", port: 7492 } },
  { code: "GB", name: "United Kingdom", flag: "🇬🇧", continent: "Europe",        city: "London",      proxy: { scheme: "http",   host: "20.187.84.40",    port: 80   } },
  { code: "FR", name: "France",         flag: "🇫🇷", continent: "Europe",        city: "Paris",       proxy: { scheme: "http",   host: "82.64.231.68",    port: 8080 } },
  // Asia
  { code: "IN", name: "India",          flag: "🇮🇳", continent: "Asia",          city: "Mumbai",      proxy: { scheme: "http",   host: "103.21.244.100",  port: 80   } },
  { code: "JP", name: "Japan",          flag: "🇯🇵", continent: "Asia",          city: "Tokyo",       proxy: { scheme: "http",   host: "133.18.173.81",   port: 8080 } },
  { code: "SG", name: "Singapore",      flag: "🇸🇬", continent: "Asia",          city: "Singapore",   proxy: { scheme: "http",   host: "165.22.96.182",   port: 8080 } },
  // Africa
  { code: "ZA", name: "South Africa",   flag: "🇿🇦", continent: "Africa",        city: "Johannesburg",proxy: { scheme: "http",   host: "102.130.113.11",  port: 8080 } },
  // Oceania
  { code: "AU", name: "Australia",      flag: "🇦🇺", continent: "Oceania",       city: "Sydney",      proxy: { scheme: "http",   host: "103.214.108.78",  port: 8080 } },
  // Antarctica (routed via research-station relay - concept only, no real proxy)
  { code: "AQ", name: "Antarctica",     flag: "🇦🇶", continent: "Antarctica",    city: "McMurdo",     proxy: { scheme: "http",   host: "127.0.0.1",       port: 9999 } }
];

// Continent display order
const CONTINENT_ORDER = [
  "North America",
  "South America",
  "Europe",
  "Asia",
  "Africa",
  "Oceania",
  "Antarctica"
];

const DEFAULT_STATE = {
  enabled: false,
  countryCode: null,
  connectedAt: null
};

// -----------------------------------------------------------------------------
// Promise wrapper for chrome.storage.local (Chromium uses callbacks; Firefox uses Promises)
// -----------------------------------------------------------------------------
function storageGet(keys) {
  return new Promise((resolve) => {
    if (api.storage && api.storage.local.get.length >= 1 && typeof Promise !== "undefined") {
      // Firefox returns a Promise; Chromium needs a callback
      const result = api.storage.local.get(keys);
      if (result && typeof result.then === "function") {
        result.then(resolve);
        return;
      }
    }
    api.storage.local.get(keys, resolve);
  });
}

function storageSet(obj) {
  return new Promise((resolve) => {
    const result = api.storage.local.set(obj);
    if (result && typeof result.then === "function") {
      result.then(resolve);
      return;
    }
    api.storage.local.set(obj, resolve);
  });
}

// -----------------------------------------------------------------------------
// Apply (or remove) the proxy.
// Chromium path: chrome.proxy.settings.set with fixed_servers mode.
// Firefox path:  browser.proxy.onRequest listener returning a ProxyInfo object.
// -----------------------------------------------------------------------------
let firefoxProxyConfig = null; // { host, port, scheme } when connected; null when off

function applyProxyChromium(country) {
  return new Promise((resolve) => {
    if (!country) {
      chrome.proxy.settings.clear({ scope: "regular" }, () => resolve({ connected: false }));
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

// Firefox: register an onRequest listener that routes through the chosen proxy
function applyProxyFirefox(country) {
  return new Promise((resolve) => {
    if (!country) {
      firefoxProxyConfig = null;
      resolve({ connected: false });
      return;
    }
    firefoxProxyConfig = { ...country.proxy };
    resolve({ connected: true, country });
  });
}

async function applyProxy(state) {
  const country = state.enabled && state.countryCode
    ? COUNTRIES.find((c) => c.code === state.countryCode)
    : null;

  if (isFirefox) {
    return applyProxyFirefox(country);
  }
  if (isChromium) {
    return applyProxyChromium(country);
  }
  return { connected: false, error: "no_proxy_api" };
}

// Firefox: register the proxy request listener once at startup
if (isFirefox) {
  browser.proxy.onRequest.addListener(
    (details) => {
      if (!firefoxProxyConfig) {
        return [{ type: "direct" }];
      }
      // Firefox uses type: "http" / "https" / "socks" / "socks4"
      const typeMap = { http: "http", https: "https", socks5: "socks", socks4: "socks4" };
      return [{
        type: typeMap[firefoxProxyConfig.scheme] || "http",
        host: firefoxProxyConfig.host,
        port: firefoxProxyConfig.port
      }];
    },
    { urls: ["<all_urls>"] }
  );

  browser.proxy.onError.addListener((err) => {
    console.error("[VPN Switcher] Firefox proxy error:", err);
  });
}

// -----------------------------------------------------------------------------
// State management
// -----------------------------------------------------------------------------
async function setState(partial) {
  const current = await storageGet(DEFAULT_STATE);
  const next = { ...current, ...partial };
  await storageSet(next);
  const result = await applyProxy(next);
  // Notify any open popups
  try {
    await api.runtime.sendMessage({ type: "STATE_UPDATED", state: next, result });
  } catch (e) {
    // popup may not be open - ignore
  }
  return next;
}

// -----------------------------------------------------------------------------
// Public IP lookup (with fallbacks)
// -----------------------------------------------------------------------------
async function fetchPublicIP() {
  const endpoints = [
    "https://api.ipify.org?format=json",
    "https://ipinfo.io/json",
    "https://ipapi.co/json/"
  ];
  for (const url of endpoints) {
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) continue;
      const data = await res.json();
      if (data && data.ip) return data.ip;
    } catch (e) {
      // try next
    }
  }
  return null;
}

// -----------------------------------------------------------------------------
// Message router (popup -> background)
// -----------------------------------------------------------------------------
api.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    switch (msg && msg.type) {
      case "GET_COUNTRIES":
        sendResponse({ countries: COUNTRIES, continentOrder: CONTINENT_ORDER });
        return;

      case "GET_STATE": {
        const state = await storageGet(DEFAULT_STATE);
        sendResponse({ state });
        return;
      }

      case "GET_BROWSER": {
        sendResponse({
          isFirefox,
          isChromium,
          label: isFirefox ? "Firefox" : "Chromium"
        });
        return;
      }

      case "TOGGLE_VPN": {
        const current = await storageGet(DEFAULT_STATE);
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
// Lifecycle hooks
// -----------------------------------------------------------------------------
async function onInstalledOrStartup() {
  const existing = await storageGet(DEFAULT_STATE);
  if (existing.countryCode === undefined) {
    await storageSet(DEFAULT_STATE);
  }
  const state = await storageGet(DEFAULT_STATE);
  await applyProxy(state);
  console.log("[VPN Switcher] Phase 2 ready. Browser:", isFirefox ? "Firefox" : "Chromium", "State:", state);
}

if (api.runtime.onInstalled) {
  api.runtime.onInstalled.addListener(onInstalledOrStartup);
}
if (api.runtime.onStartup) {
  api.runtime.onStartup.addListener(onInstalledOrStartup);
}

// Chromium-only: log proxy errors
if (isChromium && chrome.proxy.onProxyError) {
  chrome.proxy.onProxyError.addListener((err) => {
    console.error("[VPN Switcher] Chromium proxy error:", err);
  });
}
