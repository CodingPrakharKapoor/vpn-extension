// Free VPN Switcher - Service Worker / Background (Phase 4)
// Cross-browser: Chrome/Edge/Brave (chrome.proxy.settings) + Firefox (browser.proxy.onRequest).
//
// Phase 4 additions:
//   - PROXY CACHE: working proxies per country are saved to storage; reconnect is instant
//   - AUTO-RECOVERY: an alarm re-tests the active proxy every 60s; if dead, auto-switches
//     to the next cached proxy, and if the whole pool is exhausted, re-fetches
//   - SPEED TEST: measures real download throughput through the active proxy (KB/s)
//   - LATENCY HISTORY: per-country avg latency persisted, used for "sort by speed"

// -----------------------------------------------------------------------------
// Cross-browser API shim
// -----------------------------------------------------------------------------
const api = typeof browser !== "undefined" ? browser : chrome;
const isFirefox = typeof browser !== "undefined" && typeof browser.proxy !== "undefined" && typeof browser.proxy.onRequest !== "undefined";
const isChromium = typeof chrome !== "undefined" && typeof chrome.proxy !== "undefined" && typeof chrome.proxy.settings !== "undefined";

// -----------------------------------------------------------------------------
// Country catalog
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
  connStatus: "off",
  lastLatencyMs: null,
  lastTestedAt: null,
  activeProxy: null,
  geo: null,
  proxyPool: [],
  proxyPoolCountry: null,
  lastSpeedKbps: null,
  lastSpeedTestedAt: null
};

const MAX_PROXIES_TO_TRY = 5;
const FETCH_TIMEOUT_MS = 6000;
const TEST_TIMEOUT_MS = 8000;
const RECOVERY_ALARM = "vpn-recovery";
const RECOVERY_INTERVAL_MIN = 1;     // re-test active proxy every 1 minute
const PROXY_CACHE_KEY = "proxyCache"; // { US: [{host,port,scheme,source,firstSeenOk}], DE: [...] }
const LATENCY_HISTORY_KEY = "latencyHistory"; // { US: [123, 145, ...], DE: [...] }
const LATENCY_HISTORY_MAX = 10;
const SPEED_TEST_BYTES = 500000;     // 500KB download for speed test

// -----------------------------------------------------------------------------
// Storage helpers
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

function fetchWithTimeout(url, opts = {}, timeoutMs = FETCH_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(url, { ...opts, signal: controller.signal }).finally(() => clearTimeout(timer));
}

// -----------------------------------------------------------------------------
// PROXY CACHE - persisted working proxies per country
// -----------------------------------------------------------------------------
async function getProxyCache() {
  const data = await storageGet({ [PROXY_CACHE_KEY]: {} });
  return data[PROXY_CACHE_KEY] || {};
}
async function saveProxyCache(cache) {
  await storageSet({ [PROXY_CACHE_KEY]: cache });
}
async function addWorkingProxy(countryCode, proxy) {
  const cache = await getProxyCache();
  if (!cache[countryCode]) cache[countryCode] = [];
  const key = `${proxy.host}:${proxy.port}`;
  // dedupe + move to front (most-recently-verified first)
  cache[countryCode] = cache[countryCode].filter((p) => `${p.host}:${p.port}` !== key);
  cache[countryCode].unshift({ ...proxy, firstSeenOk: Date.now() });
  // cap cache size
  cache[countryCode] = cache[countryCode].slice(0, 10);
  await saveProxyCache(cache);
}
async function getCachedProxies(countryCode) {
  const cache = await getProxyCache();
  return cache[countryCode] || [];
}

// -----------------------------------------------------------------------------
// LATENCY HISTORY - per-country, persisted, capped
// -----------------------------------------------------------------------------
async function getLatencyHistory() {
  const data = await storageGet({ [LATENCY_HISTORY_KEY]: {} });
  return data[LATENCY_HISTORY_KEY] || {};
}
async function recordLatency(countryCode, ms) {
  if (ms == null) return;
  const hist = await getLatencyHistory();
  if (!hist[countryCode]) hist[countryCode] = [];
  hist[countryCode].push(ms);
  if (hist[countryCode].length > LATENCY_HISTORY_MAX) {
    hist[countryCode] = hist[countryCode].slice(-LATENCY_HISTORY_MAX);
  }
  await storageSet({ [LATENCY_HISTORY_KEY]: hist });
}
async function getAvgLatency(countryCode) {
  const hist = await getLatencyHistory();
  const arr = hist[countryCode] || [];
  if (!arr.length) return null;
  return Math.round(arr.reduce((a, b) => a + b, 0) / arr.length);
}

// -----------------------------------------------------------------------------
// PROXY POOL FETCHING (proxyscrape + geonode)
// -----------------------------------------------------------------------------
async function fetchProxyPool(countryCode) {
  const cc = countryCode.toLowerCase();
  const pool = [];

  try {
    const url = `https://api.proxyscrape.com/v2/?request=displayproxies&protocol=http&timeout=10000&country=${cc}&ssl=all&anonymity=all`;
    const res = await fetchWithTimeout(url, { cache: "no-store" }, 8000);
    if (res.ok) {
      const text = await res.text();
      text.split("\n").map((l) => l.trim()).filter(Boolean).forEach((line) => {
        const parts = line.split(":");
        if (parts.length === 2) {
          const port = parseInt(parts[1], 10);
          if (parts[0] && port > 0) pool.push({ scheme: "http", host: parts[0], port, source: "proxyscrape" });
        }
      });
    }
  } catch (e) { console.warn("[VPN Switcher] proxyscrape fetch failed:", e.message); }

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
  } catch (e) { console.warn("[VPN Switcher] geonode fetch failed:", e.message); }

  // dedupe
  const seen = new Set();
  return pool.filter((p) => {
    const k = `${p.host}:${p.port}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

// -----------------------------------------------------------------------------
// Proxy apply
// -----------------------------------------------------------------------------
let firefoxProxyConfig = null;
function applyProxyChromium(proxy) {
  return new Promise((resolve) => {
    if (!proxy) { chrome.proxy.settings.clear({ scope: "regular" }, () => resolve({ connected: false })); return; }
    chrome.proxy.settings.set({
      value: { mode: "fixed_servers", rules: { singleProxy: { scheme: proxy.scheme, host: proxy.host, port: proxy.port } } },
      scope: "regular"
    }, () => resolve({ connected: true, proxy }));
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
      return [{ type: typeMap[firefoxProxyConfig.scheme] || "http", host: firefoxProxyConfig.host, port: firefoxProxyConfig.port }];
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

// -----------------------------------------------------------------------------
// IP geolocation + proxy verification
// -----------------------------------------------------------------------------
async function fetchGeo() {
  const endpoints = ["https://ipinfo.io/json", "https://ipapi.co/json/"];
  for (const url of endpoints) {
    try {
      const res = await fetchWithTimeout(url, { cache: "no-store" }, 7000);
      if (!res.ok) continue;
      const d = await res.json();
      if (d && d.ip) {
        return { ip: d.ip, city: d.city || null, region: d.region || d.region_name || null, country: d.country || null, org: d.org || (d.asn ? `AS${d.asn}` : null) };
      }
    } catch (e) {}
  }
  try {
    const res = await fetchWithTimeout("https://api.ipify.org?format=json", { cache: "no-store" }, 6000);
    const d = await res.json();
    return { ip: d.ip, city: null, region: null, country: null, org: null };
  } catch (e) { return null; }
}

async function testProxy() {
  const start = performance.now();
  let geo = null;
  let ok = false;
  for (const url of ["https://ipinfo.io/json", "https://api.ipify.org?format=json"]) {
    try {
      const res = await fetchWithTimeout(url, { cache: "no-store" }, TEST_TIMEOUT_MS);
      if (!res.ok) continue;
      const d = await res.json();
      if (d && d.ip) {
        ok = true;
        geo = { ip: d.ip, city: d.city || null, region: d.region || null, country: d.country || null, org: d.org || null };
        break;
      }
    } catch (e) {}
  }
  const latencyMs = Math.round(performance.now() - start);
  return { ok, latencyMs: ok ? latencyMs : null, geo };
}

// -----------------------------------------------------------------------------
// SPEED TEST - download SPEED_TEST_BYTES through the active proxy
// Returns { kbps, bytes, seconds } or { kbps: null } on failure.
// -----------------------------------------------------------------------------
async function runSpeedTest() {
  const start = performance.now();
  try {
    const res = await fetchWithTimeout(`https://speed.cloudflare.com/__down?bytes=${SPEED_TEST_BYTES}`, { cache: "no-store" }, 15000);
    if (!res.ok) return { kbps: null };
    const buf = await res.arrayBuffer();
    const seconds = (performance.now() - start) / 1000;
    const bytes = buf.byteLength;
    if (seconds <= 0 || bytes <= 0) return { kbps: null };
    const kbps = Math.round((bytes / 1024) / seconds);
    return { kbps, bytes, seconds: +seconds.toFixed(2) };
  } catch (e) {
    return { kbps: null };
  }
}

// -----------------------------------------------------------------------------
// CONNECT workflow: cached first -> fetched pool -> multi-retry
// -----------------------------------------------------------------------------
async function connectToCountry(countryCode, options = {}) {
  const country = COUNTRIES.find((c) => c.code === countryCode);
  if (!country) return;

  const skipCache = options.skipCache === true;

  await setState({
    enabled: true,
    countryCode,
    connectedAt: Date.now(),
    connStatus: "connecting",
    activeProxy: null,
    geo: null,
    lastLatencyMs: null,
    lastTestedAt: null,
    lastSpeedKbps: null,
    lastSpeedTestedAt: null
  });

  // Build candidate list: cached first (instant reconnect), then fresh fetch
  let candidates = [];
  if (!skipCache) {
    candidates = await getCachedProxies(countryCode);
  }
  if (candidates.length < MAX_PROXIES_TO_TRY) {
    let fresh = [];
    try { fresh = await fetchProxyPool(countryCode); } catch (e) { fresh = []; }
    // merge: cached first, then fresh (deduped)
    const seen = new Set(candidates.map((p) => `${p.host}:${p.port}`));
    fresh.forEach((p) => { if (!seen.has(`${p.host}:${p.port}`)) candidates.push(p); });
  }
  // Always include fallback as last resort
  candidates.push({ ...country.proxy, source: "fallback" });

  await setState({ proxyPool: candidates, proxyPoolCountry: countryCode });

  const toTry = candidates.slice(0, Math.max(MAX_PROXIES_TO_TRY, 1));
  for (let i = 0; i < toTry.length; i++) {
    const proxy = toTry[i];
    await setState({ connStatus: "testing", activeProxy: proxy });
    await applyProxy(proxy);
    const result = await testProxy();
    if (result.ok) {
      // Cache this working proxy for instant reconnect next time
      await addWorkingProxy(countryCode, proxy);
      await recordLatency(countryCode, result.latencyMs);
      return await setState({
        connStatus: "connected",
        lastLatencyMs: result.latencyMs,
        lastTestedAt: Date.now(),
        geo: result.geo,
        activeProxy: proxy
      });
    }
  }

  await applyProxy(null);
  return await setState({
    connStatus: "unreachable",
    activeProxy: null,
    geo: null,
    lastLatencyMs: null
  });
}

async function disconnect() {
  await stopRecovery();
  await applyProxy(null);
  return setState({
    enabled: false, connectedAt: null, connStatus: "off",
    activeProxy: null, geo: null, lastLatencyMs: null,
    lastTestedAt: null, lastSpeedKbps: null, lastSpeedTestedAt: null
  });
}

// -----------------------------------------------------------------------------
// AUTO-RECOVERY: re-test active proxy every minute; if dead, auto-switch
// -----------------------------------------------------------------------------
async function startRecovery() {
  await stopRecovery();
  try {
    if (api.alarms) {
      api.alarms.create(RECOVERY_ALARM, { periodInMinutes: RECOVERY_INTERVAL_MIN });
      if (api.alarms.onAlarm.hasListener(onRecoveryAlarm)) {
        // already attached
      } else {
        api.alarms.onAlarm.addListener(onRecoveryAlarm);
      }
    }
  } catch (e) { console.warn("[VPN Switcher] alarm setup failed:", e.message); }
}
async function stopRecovery() {
  try {
    if (api.alarms) {
      await api.alarms.clear(RECOVERY_ALARM);
    }
  } catch (e) {}
}

async function onRecoveryAlarm(alarm) {
  if (!alarm || alarm.name !== RECOVERY_ALARM) return;
  const state = await storageGet(DEFAULT_STATE);
  if (!state.enabled || !state.countryCode || state.connStatus === "testing" || state.connStatus === "connecting") return;

  // Re-test the current active proxy
  const result = await testProxy();
  if (result.ok) {
    await setState({
      connStatus: "connected",
      lastLatencyMs: result.latencyMs,
      lastTestedAt: Date.now(),
      geo: result.geo
    });
    await recordLatency(state.countryCode, result.latencyMs);
    return;
  }

  // Active proxy died -> mark recovering + try cached alternatives first, then re-fetch
  console.warn("[VPN Switcher] Active proxy died; auto-recovering...");
  await setState({ connStatus: "connecting", activeProxy: null });
  // Force skip cache (the cached one is the one that just died) but still try others
  await connectToCountry(state.countryCode, { skipCache: false });
}

// -----------------------------------------------------------------------------
// Message router
// -----------------------------------------------------------------------------
api.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    switch (msg && msg.type) {
      case "GET_COUNTRIES": {
        // include per-country avg latency for sort-by-speed
        const hist = await getLatencyHistory();
        const countriesWithStats = COUNTRIES.map((c) => ({
          ...c,
          avgLatencyMs: hist[c.code] && hist[c.code].length
            ? Math.round(hist[c.code].reduce((a, b) => a + b, 0) / hist[c.code].length)
            : null
        }));
        sendResponse({ countries: countriesWithStats, continentOrder: CONTINENT_ORDER });
        return;
      }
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
          const next = await connectToCountry(current.countryCode);
          await startRecovery();
          sendResponse({ state: next });
        } else {
          sendResponse({ state: current });
        }
        return;
      }
      case "SELECT_COUNTRY": {
        const next = await connectToCountry(msg.countryCode);
        await startRecovery();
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
        if (!state.enabled || !state.countryCode) { sendResponse({ connStatus: "off", latencyMs: null, geo: null }); return; }
        await setState({ connStatus: "testing" });
        const result = await testProxy();
        await setState({
          connStatus: result.ok ? "connected" : "unreachable",
          lastLatencyMs: result.latencyMs,
          lastTestedAt: Date.now(),
          geo: result.geo
        });
        if (result.ok) await recordLatency(state.countryCode, result.latencyMs);
        const finalState = await storageGet(DEFAULT_STATE);
        sendResponse({ connStatus: finalState.connStatus, latencyMs: finalState.lastLatencyMs, geo: finalState.geo });
        return;
      }
      case "SPEED_TEST": {
        const state = await storageGet(DEFAULT_STATE);
        if (!state.enabled || !state.activeProxy) { sendResponse({ kbps: null }); return; }
        const r = await runSpeedTest();
        await setState({ lastSpeedKbps: r.kbps, lastSpeedTestedAt: Date.now() });
        sendResponse(r);
        return;
      }
      case "REFRESH_PROXIES": {
        const state = await storageGet(DEFAULT_STATE);
        if (!state.countryCode) { sendResponse({ state, refreshed: false }); return; }
        const next = await connectToCountry(state.countryCode, { skipCache: true });
        await startRecovery();
        sendResponse({ state: next, refreshed: true });
        return;
      }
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
  const state = await storageGet(DEFAULT_STATE);
  if (state.enabled && state.countryCode) {
    await connectToCountry(state.countryCode);
    await startRecovery();
  } else {
    await disconnect();
  }
  console.log("[VPN Switcher] Phase 4 ready. Browser:", isFirefox ? "Firefox" : "Chromium");
}

if (api.runtime.onInstalled) api.runtime.onInstalled.addListener(onInstalledOrStartup);
if (api.runtime.onStartup) api.runtime.onStartup.addListener(onInstalledOrStartup);

if (isChromium && chrome.proxy.onProxyError) {
  chrome.proxy.onProxyError.addListener((err) => console.error("[VPN Switcher] Chromium proxy error:", err));
}
