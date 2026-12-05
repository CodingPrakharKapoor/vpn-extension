// Free VPN Switcher - Service Worker / Background (Phase 3)
// Cross-browser: Chrome/Edge/Brave (chrome.proxy.settings) + Firefox (browser.proxy.onRequest).
//
// Phase 3 additions:
//   - AUTO-FETCH live free proxies from proxyscrape API per country (with geonode fallback)
//   - MULTI-PROXY RETRY: tries up to 5 fetched proxies until one actually routes traffic
//   - IP GEOLOCATION: city / region / ISP / org from ipinfo.io
//   - Active proxy server shown to the user
//   - "Refresh Proxies" message re-fetches the list for the current country

// -----------------------------------------------------------------------------
// Cross-browser API shim
// -----------------------------------------------------------------------------
const api = typeof browser !== "undefined" ? browser : chrome;
const isFirefox = typeof browser !== "undefined" && typeof browser.proxy !== "undefined" && typeof browser.proxy.onRequest !== "undefined";
const isChromium = typeof chrome !== "undefined" && typeof chrome.proxy !== "undefined" && typeof chrome.proxy.settings !== "undefined";

// -----------------------------------------------------------------------------
// Country catalog - 11 countries, 6 continents.
// The proxy field is now a FALLBACK only; the extension prefers auto-fetched
// live proxies. To use your own server, edit the proxy field here.
// -----------------------------------------------------------------------------
const COUNTRIES = [
  { code: "US", name: "United States",  flag: "🇺🇸", continent: "North America", city: "New York",      proxy: { scheme: "http", host: "198.23.183.202",  port: 8181 } },
  { code: "BR", name: "Brazil",         flag: "🇧🇷", continent: "South America", city: "São Paulo",     proxy: { scheme: "http", host: "177.91.252.138",  port: 8080 } },
  { code: "DE", name: "Germany",        flag: "🇩🇪", continent: "Europe",        city: "Frankfurt",    proxy: { scheme: "http", host: "185.199.229.156", port: 7492 } },
  { code: "GB", name: "United Kingdom", flag: "🇬🇧", continent: "Europe",        city: "London",       proxy: { scheme: "http", host: "20.187.84.40",    port: 80   } },
  { code: "FR", name: "France",         flag: "🇫🇷", continent: "Europe",        city: "Paris",        proxy: { scheme: "http", host: "82.64.231.68",    port: 8080 } },
  { code: "IN", name: "India",          flag: "🇮🇳", continent: "Asia",          city: "Mumbai",       proxy: { scheme: "http", host: "103.21.244.100",  port: 80   } },
  { code: "JP", name: "Japan",          flag: "🇯🇵", continent: "Asia",          city: "Tokyo",        proxy: { scheme: "http", host: "133.18.173.81",   port: 8080 } },
  { code: "SG", name: "Singapore",      flag: "🇸🇬", continent: "Asia",          city: "Singapore",    proxy: { scheme: "http", host: "165.22.96.182",   port: 8080 } },
  { code: "ZA", name: "South Africa",   flag: "🇿🇦", continent: "Africa",        city: "Johannesburg", proxy: { scheme: "http", host: "102.130.113.11",  port: 8080 } },
  { code: "AU", name: "Australia",      flag: "🇦🇺", continent: "Oceania",       city: "Sydney",       proxy: { scheme: "http", host: "103.214.108.78",  port: 8080 } },
  { code: "AQ", name: "Antarctica",     flag: "🇦🇶", continent: "Antarctica",    city: "McMurdo",      proxy: { scheme: "http", host: "127.0.0.1",       port: 9999 } }
];

const CONTINENT_ORDER = ["North America", "South America", "Europe", "Asia", "Africa", "Oceania", "Antarctica"];

const DEFAULT_STATE = {
  enabled: false,
  countryCode: null,
  connectedAt: null,
  connStatus: "off",        // off | connecting | testing | connected | unreachable
  lastLatencyMs: null,
  lastTestedAt: null,
  activeProxy: null,        // { host, port, source } - the proxy actually in use
  geo: null,                // { ip, city, region, country, org } - geolocation of current IP
  proxyPool: [],            // list of fetched proxies for the current country
  proxyPoolCountry: null
};

const MAX_PROXIES_TO_TRY = 5;
const FETCH_TIMEOUT_MS = 6000;
const TEST_TIMEOUT_MS = 8000;

// -----------------------------------------------------------------------------
// Storage helpers (cross-browser)
// -----------------------------------------------------------------------------
function storageGet(keys) {
  return new Promise((resolve) => {
    const result = api.storage.local.get(keys);
    if (result && typeof result.then === "function") { result.then(resolve); return; }
    api.storage.local.get(keys, resolve);
  });
}
function storageSet(obj) {
  return new Promise((resolve) => {
    const result = api.storage.local.set(obj);
    if (result && typeof result.then === "function") { result.then(resolve); return; }
    api.storage.local.set(obj, resolve);
  });
}

// -----------------------------------------------------------------------------
// fetchWithTimeout - never hangs (Phase 2.1 fix, kept)
// -----------------------------------------------------------------------------
function fetchWithTimeout(url, opts = {}, timeoutMs = FETCH_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(url, { ...opts, signal: controller.signal }).finally(() => clearTimeout(timer));
}

// -----------------------------------------------------------------------------
// PROXY POOL FETCHING
// Source 1 (primary): proxyscrape v2 - returns plain "ip:port" text per country
// Source 2 (fallback): geonode - returns JSON with ip/port/protocols
// -----------------------------------------------------------------------------
async function fetchProxyPool(countryCode) {
  const cc = countryCode.toLowerCase();
  const pool = [];

  // Source 1: proxyscrape v2
  try {
    const url = `https://api.proxyscrape.com/v2/?request=displayproxies&protocol=http&timeout=10000&country=${cc}&ssl=all&anonymity=all`;
    const res = await fetchWithTimeout(url, { cache: "no-store" }, 8000);
    if (res.ok) {
      const text = await res.text();
      text.split("\n").map((l) => l.trim()).filter(Boolean).forEach((line) => {
        const parts = line.split(":");
        if (parts.length === 2) {
          const port = parseInt(parts[1], 10);
          if (parts[0] && port > 0) {
            pool.push({ scheme: "http", host: parts[0], port, source: "proxyscrape" });
          }
        }
      });
    }
  } catch (e) {
    console.warn("[VPN Switcher] proxyscrape fetch failed:", e.message);
  }

  // Source 2: geonode (fallback / supplement)
  try {
    const url = `https://proxylist.geonode.com/api/proxy-list?country=${countryCode.toUpperCase()}&limit=20&page=1&sort_by=lastChecked&sort_type=desc`;
    const res = await fetchWithTimeout(url, { cache: "no-store" }, 8000);
    if (res.ok) {
      const data = await res.json();
      if (data && Array.isArray(data.data)) {
        data.data.forEach((p) => {
          if (p.ip && p.port && (p.protocols || []).includes("http")) {
            pool.push({ scheme: "http", host: p.ip, port: parseInt(p.port, 10), source: "geonode" });
          } else if (p.ip && p.port && (p.protocols || []).includes("socks5")) {
            pool.push({ scheme: "socks5", host: p.ip, port: parseInt(p.port, 10), source: "geonode" });
          }
        });
      }
    }
  } catch (e) {
    console.warn("[VPN Switcher] geonode fetch failed:", e.message);
  }

  // Deduplicate by host:port
  const seen = new Set();
  const unique = pool.filter((p) => {
    const key = `${p.host}:${p.port}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  return unique;
}

// -----------------------------------------------------------------------------
// Proxy apply (Chromium + Firefox)
// -----------------------------------------------------------------------------
let firefoxProxyConfig = null;

function applyProxyChromium(proxy) {
  return new Promise((resolve) => {
    if (!proxy) {
      chrome.proxy.settings.clear({ scope: "regular" }, () => resolve({ connected: false }));
      return;
    }
    const config = {
      mode: "fixed_servers",
      rules: {
        singleProxy: {
          scheme: proxy.scheme,
          host: proxy.host,
          port: proxy.port
        }
      }
    };
    chrome.proxy.settings.set({ value: config, scope: "regular" }, () => resolve({ connected: true, proxy }));
  });
}

function applyProxyFirefox(proxy) {
  return new Promise((resolve) => {
    if (!proxy) { firefoxProxyConfig = null; resolve({ connected: false }); return; }
    firefoxProxyConfig = { ...proxy };
    resolve({ connected: true, proxy });
  });
}

async function applyProxy(proxy) {
  if (isFirefox) return applyProxyFirefox(proxy);
  if (isChromium) return applyProxyChromium(proxy);
  return { connected: false, error: "no_proxy_api" };
}

if (isFirefox) {
  browser.proxy.onRequest.addListener(
    (details) => {
      if (!firefoxProxyConfig) return [{ type: "direct" }];
      const typeMap = { http: "http", https: "https", socks5: "socks", socks4: "socks4" };
      return [{
        type: typeMap[firefoxProxyConfig.scheme] || "http",
        host: firefoxProxyConfig.host,
        port: firefoxProxyConfig.port
      }];
    },
    { urls: ["<all_urls>"] }
  );
  browser.proxy.onError.addListener((err) => console.error("[VPN Switcher] Firefox proxy error:", err));
}

// -----------------------------------------------------------------------------
// State management
// -----------------------------------------------------------------------------
async function setState(partial) {
  const current = await storageGet(DEFAULT_STATE);
  const next = { ...current, ...partial };
  await storageSet(next);
  try { await api.runtime.sendMessage({ type: "STATE_UPDATED", state: next }); } catch (e) {}
  return next;
}

async function pushState() {
  const state = await storageGet(DEFAULT_STATE);
  try { await api.runtime.sendMessage({ type: "STATE_UPDATED", state }); } catch (e) {}
}

// -----------------------------------------------------------------------------
// IP geolocation via ipinfo.io (city / region / country / org)
// -----------------------------------------------------------------------------
async function fetchGeo() {
  const endpoints = [
    "https://ipinfo.io/json",
    "https://ipapi.co/json/"
  ];
  for (const url of endpoints) {
    try {
      const res = await fetchWithTimeout(url, { cache: "no-store" }, 7000);
      if (!res.ok) continue;
      const d = await res.json();
      if (d && d.ip) {
        return {
          ip: d.ip,
          city: d.city || null,
          region: d.region || d.region_name || null,
          country: d.country || null,
          org: d.org || d.org_name || (d.asn ? `AS${d.asn}` : null)
        };
      }
    } catch (e) {}
  }
  // Last resort: ipify for just the IP
  try {
    const res = await fetchWithTimeout("https://api.ipify.org?format=json", { cache: "no-store" }, 6000);
    const d = await res.json();
    return { ip: d.ip, city: null, region: null, country: null, org: null };
  } catch (e) {
    return null;
  }
}

// -----------------------------------------------------------------------------
// Verify a proxy actually routes traffic by fetching through it.
// Returns { ok, latencyMs, geo } or { ok:false }.
// The fetch goes through the proxy because the extension's background fetches
// obey chrome.proxy.settings / browser.proxy.onRequest.
// -----------------------------------------------------------------------------
async function testProxy() {
  const start = performance.now();
  let geo = null;
  let ok = false;
  const endpoints = [
    "https://ipinfo.io/json",
    "https://api.ipify.org?format=json"
  ];
  for (const url of endpoints) {
    try {
      const res = await fetchWithTimeout(url, { cache: "no-store" }, TEST_TIMEOUT_MS);
      if (!res.ok) continue;
      const d = await res.json();
      if (d && d.ip) {
        ok = true;
        geo = {
          ip: d.ip,
          city: d.city || null,
          region: d.region || null,
          country: d.country || null,
          org: d.org || null
        };
        break;
      }
    } catch (e) {}
  }
  const latencyMs = Math.round(performance.now() - start);
  return { ok, latencyMs: ok ? latencyMs : null, geo };
}

// -----------------------------------------------------------------------------
// CONNECT workflow: fetch pool -> try each proxy -> on success, persist
// -----------------------------------------------------------------------------
async function connectToCountry(countryCode) {
  const country = COUNTRIES.find((c) => c.code === countryCode);
  if (!country) return;

  // Mark connecting + clear stale proxy info
  await setState({
    enabled: true,
    countryCode,
    connectedAt: Date.now(),
    connStatus: "connecting",
    activeProxy: null,
    geo: null,
    lastLatencyMs: null,
    lastTestedAt: null,
    proxyPool: [],
    proxyPoolCountry: null
  });

  // Step 1: fetch a pool of live proxies for this country
  let pool = [];
  try {
    pool = await fetchProxyPool(countryCode);
  } catch (e) {
    pool = [];
  }

  // Always include the hardcoded fallback proxy (last resort)
  pool.push({ ...country.proxy, source: "fallback" });

  await setState({
    proxyPool: pool,
    proxyPoolCountry: countryCode
  });

  // Step 2: try up to MAX_PROXIES_TO_TRY proxies until one routes traffic
  const toTry = pool.slice(0, Math.max(MAX_PROXIES_TO_TRY, 1));
  for (let i = 0; i < toTry.length; i++) {
    const proxy = toTry[i];
    await setState({
      connStatus: "testing",
      activeProxy: proxy
    });
    await applyProxy(proxy);

    const result = await testProxy();

    if (result.ok) {
      const next = await setState({
        connStatus: "connected",
        lastLatencyMs: result.latencyMs,
        lastTestedAt: Date.now(),
        geo: result.geo,
        activeProxy: proxy
      });
      return next;
    }
    // failed -> try next proxy
  }

  // All proxies failed
  await applyProxy(null);
  const next = await setState({
    connStatus: "unreachable",
    activeProxy: null,
    geo: null,
    lastLatencyMs: null
  });
  return next;
}

// -----------------------------------------------------------------------------
// Disconnect
// -----------------------------------------------------------------------------
async function disconnect() {
  await applyProxy(null);
  return setState({
    enabled: false,
    connectedAt: null,
    connStatus: "off",
    activeProxy: null,
    geo: null,
    lastLatencyMs: null,
    lastTestedAt: null
  });
}

// -----------------------------------------------------------------------------
// Message router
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

      case "GET_BROWSER":
        sendResponse({ isFirefox, isChromium, label: isFirefox ? "Firefox" : "Chromium" });
        return;

      case "TOGGLE_VPN": {
        const current = await storageGet(DEFAULT_STATE);
        if (current.enabled) {
          const next = await disconnect();
          sendResponse({ state: next });
        } else if (current.countryCode) {
          // Re-connect to the previously selected country
          const next = await connectToCountry(current.countryCode);
          sendResponse({ state: next });
        } else {
          // No country selected yet - just mark as off
          sendResponse({ state: current });
        }
        return;
      }

      case "SELECT_COUNTRY": {
        const next = await connectToCountry(msg.countryCode);
        sendResponse({ state: next });
        return;
      }

      case "DISCONNECT": {
        const next = await disconnect();
        sendResponse({ state: next });
        return;
      }

      case "TEST_CONNECTION": {
        const state = await storageGet(DEFAULT_STATE);
        if (!state.enabled || !state.countryCode) {
          sendResponse({ connStatus: "off", latencyMs: null, geo: null });
          return;
        }
        await setState({ connStatus: "testing" });
        const result = await testProxy();
        await setState({
          connStatus: result.ok ? "connected" : "unreachable",
          lastLatencyMs: result.latencyMs,
          lastTestedAt: Date.now(),
          geo: result.geo
        });
        const finalState = await storageGet(DEFAULT_STATE);
        sendResponse({
          connStatus: finalState.connStatus,
          latencyMs: finalState.lastLatencyMs,
          geo: finalState.geo
        });
        return;
      }

      case "REFRESH_PROXIES": {
        const state = await storageGet(DEFAULT_STATE);
        if (!state.countryCode) {
          sendResponse({ state, refreshed: false });
          return;
        }
        // Re-run connectToCountry which re-fetches the pool
        const next = await connectToCountry(state.countryCode);
        sendResponse({ state: next, refreshed: true });
        return;
      }

      case "GET_IP":
      case "GET_GEO": {
        const geo = await fetchGeo();
        sendResponse({ ip: geo ? geo.ip : null, geo });
        return;
      }

      default:
        sendResponse({ error: "unknown_message" });
    }
  })();
  return true;
});

// -----------------------------------------------------------------------------
// Lifecycle
// -----------------------------------------------------------------------------
async function onInstalledOrStartup() {
  const existing = await storageGet(DEFAULT_STATE);
  if (existing.countryCode === undefined) await storageSet(DEFAULT_STATE);
  // On startup, don't auto-reconnect (proxy pools may be stale). Just mark off.
  const state = await storageGet(DEFAULT_STATE);
  if (state.enabled) {
    // Try to reconnect if user had it enabled
    if (state.countryCode) {
      await connectToCountry(state.countryCode);
    } else {
      await disconnect();
    }
  }
  console.log("[VPN Switcher] Phase 3 ready. Browser:", isFirefox ? "Firefox" : "Chromium");
}

if (api.runtime.onInstalled) api.runtime.onInstalled.addListener(onInstalledOrStartup);
if (api.runtime.onStartup) api.runtime.onStartup.addListener(onInstalledOrStartup);

if (isChromium && chrome.proxy.onProxyError) {
  chrome.proxy.onProxyError.addListener((err) => console.error("[VPN Switcher] Chromium proxy error:", err));
}
