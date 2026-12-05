// Free VPN Switcher - Popup Logic (Phase 4)
// Cross-browser. Phase 4: latency/speed metrics, sort-by-speed, auto-recovery awareness.

const api = typeof browser !== "undefined" ? browser : chrome;

const el = {
  toggle: document.getElementById("toggle"),
  statusBadge: document.getElementById("statusBadge"),
  statusCard: document.getElementById("statusCard"),
  currentCountry: document.getElementById("currentCountry"),
  currentIP: document.getElementById("currentIP"),
  geoDetail: document.getElementById("geoDetail"),
  sessionTime: document.getElementById("sessionTime"),
  countryList: document.getElementById("countryList"),
  browserInfo: document.getElementById("browserInfo"),
  countrySearch: document.getElementById("countrySearch"),
  connDot: document.getElementById("connDot"),
  connText: document.getElementById("connText"),
  testBtn: document.getElementById("testBtn"),
  refreshBtn: document.getElementById("refreshBtn"),
  speedBtn: document.getElementById("speedBtn"),
  proxyServer: document.getElementById("proxyServer"),
  proxyInfo: document.getElementById("proxyInfo"),
  latencyValue: document.getElementById("latencyValue"),
  speedValue: document.getElementById("speedValue"),
  sortBtn: document.getElementById("sortBtn")
};

let countries = [];
let continentOrder = [];
let currentState = {
  enabled: false, countryCode: null, connectedAt: null,
  connStatus: "off", lastLatencyMs: null,
  activeProxy: null, geo: null, lastSpeedKbps: null
};
let sessionInterval = null;
let sortBySpeed = false;

function sendMessage(msg) {
  return new Promise((resolve) => {
    let resolved = false;
    const finish = (r) => { if (resolved) return; resolved = true; resolve(r || {}); };
    const res = api.runtime.sendMessage(msg, finish);
    if (res && typeof res.then === "function") res.then(finish, () => finish({}));
  });
}

function escapeHtml(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// Latency tier: fast < 500ms, medium < 1500ms, slow otherwise
function latencyTier(ms) {
  if (ms == null) return "none";
  if (ms < 500) return "fast";
  if (ms < 1500) return "medium";
  return "slow";
}
// Speed tier: fast > 200 KB/s, medium > 50 KB/s, slow otherwise
function speedTier(kbps) {
  if (kbps == null) return "none";
  if (kbps > 200) return "fast";
  if (kbps > 50) return "medium";
  return "slow";
}

function groupByContinent(list) {
  const groups = {};
  list.forEach((c) => { (groups[c.continent] = groups[c.continent] || []).push(c); });
  return continentOrder
    .filter((n) => groups[n] && groups[n].length)
    .map((n) => ({ continent: n, countries: groups[n] }));
}

function getDisplayList() {
  let list = countries.slice();
  const q = (el.countrySearch.value || "").trim().toLowerCase();
  if (q) {
    list = list.filter((c) =>
      c.name.toLowerCase().includes(q) || c.city.toLowerCase().includes(q) ||
      c.continent.toLowerCase().includes(q) || c.code.toLowerCase().includes(q));
  }
  if (sortBySpeed) {
    // Sort by avg latency (nulls last). Fastest countries first.
    list.sort((a, b) => {
      if (a.avgLatencyMs == null && b.avgLatencyMs == null) return 0;
      if (a.avgLatencyMs == null) return 1;
      if (b.avgLatencyMs == null) return -1;
      return a.avgLatencyMs - b.avgLatencyMs;
    });
    // When sorting by speed, flatten (no continent grouping)
    return [{ continent: "Sorted by Speed", countries: list }];
  }
  return groupByContinent(list);
}

function renderCountries(activeCode) {
  el.countryList.innerHTML = "";
  const groups = getDisplayList();
  if (!groups.length || !groups[0].countries.length) {
    el.countryList.innerHTML = '<div class="empty-state">No countries match your search.</div>';
    return;
  }
  groups.forEach((group) => {
    const g = document.createElement("div");
    g.className = "continent-group";
    const h = document.createElement("div");
    h.className = "continent-header";
    h.textContent = sortBySpeed ? "Sorted by Speed (fastest first)" : `${group.continent} (${group.countries.length})`;
    g.appendChild(h);
    group.countries.forEach((c) => {
      const item = document.createElement("div");
      item.className = "country-item" + (c.code === activeCode ? " active" : "");
      item.dataset.code = c.code;
      const latencyHtml = (c.avgLatencyMs != null)
        ? `<span class="latency-badge ${latencyTier(c.avgLatencyMs)}">${c.avgLatencyMs}ms</span>`
        : "";
      item.innerHTML = `
        <span class="country-flag">${c.flag}</span>
        <div class="country-info">
          <span class="country-name">${escapeHtml(c.name)}</span>
          <span class="country-meta">${escapeHtml(c.city)} · ${escapeHtml(c.continent)}</span>
        </div>
        ${latencyHtml}
        <span class="country-check">✓</span>`;
      item.addEventListener("click", () => onCountryClick(c.code));
      g.appendChild(item);
    });
    el.countryList.appendChild(g);
  });
}

function renderConnHealth(state) {
  const status = state.connStatus || "off";
  el.connDot.className = "conn-dot " + status;
  el.statusCard.classList.remove("connected", "unreachable", "testing");

  let text = "Not connected";
  if (status === "off") text = "Not connected";
  else if (status === "connecting") { text = "Recovering / fetching…"; el.statusCard.classList.add("testing"); }
  else if (status === "testing") { text = "Testing proxy…"; el.statusCard.classList.add("testing"); }
  else if (status === "connected") {
    text = state.lastLatencyMs != null ? `Connected · ${state.lastLatencyMs} ms` : "Connected";
    el.statusCard.classList.add("connected");
  } else if (status === "unreachable") {
    text = "Unreachable — no working proxy";
    el.statusCard.classList.add("unreachable");
  }
  el.connText.textContent = text;

  const busy = status === "testing" || status === "connecting";
  el.testBtn.disabled = !state.enabled || busy;
  el.speedBtn.disabled = !state.enabled || !state.activeProxy || busy;
  el.refreshBtn.disabled = !state.enabled || busy;
}

function renderProxyInfo(state) {
  if (state.activeProxy) {
    const src = state.activeProxy.source ? ` (${state.activeProxy.source})` : "";
    el.proxyServer.textContent = `${state.activeProxy.host}:${state.activeProxy.port}${src}`;
    el.proxyInfo.style.display = "flex";
  } else {
    el.proxyInfo.style.display = "none";
  }
}

function renderGeo(state) {
  if (state.geo && state.geo.ip) {
    el.currentIP.textContent = state.geo.ip;
    const parts = [];
    if (state.geo.city) parts.push(state.geo.city);
    if (state.geo.region) parts.push(state.geo.region);
    if (state.geo.country) parts.push(state.geo.country);
    const locStr = parts.filter(Boolean).join(", ");
    const orgStr = state.geo.org ? ` · ${state.geo.org}` : "";
    el.geoDetail.textContent = locStr ? `${locStr}${orgStr}` : (orgStr ? state.geo.org : "—");
  } else {
    el.currentIP.textContent = state.enabled ? "fetching…" : "—";
    el.geoDetail.textContent = "—";
  }
}

function renderMetrics(state) {
  // Latency
  if (state.lastLatencyMs != null) {
    el.latencyValue.textContent = `${state.lastLatencyMs} ms`;
    el.latencyValue.className = "metric-value " + latencyTier(state.lastLatencyMs);
  } else {
    el.latencyValue.textContent = "—";
    el.latencyValue.className = "metric-value";
  }
  // Speed
  if (state.lastSpeedKbps != null) {
    el.speedValue.textContent = state.lastSpeedKbps >= 1024
      ? `${(state.lastSpeedKbps / 1024).toFixed(1)} MB/s`
      : `${state.lastSpeedKbps} KB/s`;
    el.speedValue.className = "metric-value " + speedTier(state.lastSpeedKbps);
  } else {
    el.speedValue.textContent = "—";
    el.speedValue.className = "metric-value";
  }
}

function renderState(state) {
  currentState = state || currentState;
  el.toggle.checked = !!state.enabled;

  if (state.enabled) {
    el.statusBadge.textContent = "ON";
    el.statusBadge.classList.remove("badge-off");
    el.statusBadge.classList.add("badge-on");
  } else {
    el.statusBadge.textContent = "OFF";
    el.statusBadge.classList.add("badge-off");
    el.statusBadge.classList.remove("badge-on");
  }

  const country = countries.find((c) => c.code === state.countryCode);
  el.currentCountry.textContent = country ? `${country.flag} ${country.name}` : "—";

  renderCountries(state.countryCode);
  renderConnHealth(state);
  renderProxyInfo(state);
  renderGeo(state);
  renderMetrics(state);

  if (state.enabled && state.connectedAt) startSessionTimer(state.connectedAt);
  else { stopSessionTimer(); el.sessionTime.textContent = "—"; }
}

async function onToggle() {
  el.statusCard.classList.add("loading");
  const res = await sendMessage({ type: "TOGGLE_VPN" });
  el.statusCard.classList.remove("loading");
  if (res.state) renderState(res.state);
}

async function onCountryClick(code) {
  el.statusCard.classList.add("loading");
  const res = await sendMessage({ type: "SELECT_COUNTRY", countryCode: code });
  el.statusCard.classList.remove("loading");
  if (res.state) renderState(res.state);
}

async function onTest() {
  el.testBtn.disabled = true;
  el.testBtn.textContent = "Testing…";
  await sendMessage({ type: "TEST_CONNECTION" });
  el.testBtn.textContent = "Test";
  const stateRes = await sendMessage({ type: "GET_STATE" });
  if (stateRes.state) renderState(stateRes.state);
  // Refresh country list so avg latency badges update
  const c = await sendMessage({ type: "GET_COUNTRIES" });
  countries = c.countries || countries;
  renderCountries(currentState.countryCode);
}

async function onSpeed() {
  el.speedBtn.disabled = true;
  el.speedBtn.textContent = "Testing…";
  el.speedValue.textContent = "…";
  const res = await sendMessage({ type: "SPEED_TEST" });
  el.speedBtn.textContent = "Speed";
  const stateRes = await sendMessage({ type: "GET_STATE" });
  if (stateRes.state) renderState(stateRes.state);
}

async function onRefresh() {
  el.refreshBtn.disabled = true;
  el.refreshBtn.textContent = "Refreshing…";
  el.statusCard.classList.add("loading");
  const res = await sendMessage({ type: "REFRESH_PROXIES" });
  el.statusCard.classList.remove("loading");
  el.refreshBtn.textContent = "Refresh";
  if (res.state) renderState(res.state);
}

function onSortToggle() {
  sortBySpeed = !sortBySpeed;
  el.sortBtn.textContent = sortBySpeed ? "By Speed" : "Default";
  el.sortBtn.classList.toggle("active", sortBySpeed);
  renderCountries(currentState.countryCode);
}

function startSessionTimer(startTs) {
  stopSessionTimer();
  const update = () => {
    const s = Math.floor((Date.now() - startTs) / 1000);
    const m = String(Math.floor(s / 60)).padStart(2, "0");
    const ss = String(s % 60).padStart(2, "0");
    el.sessionTime.textContent = `${m}:${ss}`;
  };
  update();
  sessionInterval = setInterval(update, 1000);
}
function stopSessionTimer() {
  if (sessionInterval) { clearInterval(sessionInterval); sessionInterval = null; }
}

api.runtime.onMessage.addListener((msg) => {
  if (!msg) return;
  if (msg.type === "STATE_UPDATED" && msg.state) {
    renderState(msg.state);
    // Auto-recovery may have changed latencies; refresh country list lazily
    sendMessage({ type: "GET_COUNTRIES" }).then((c) => {
      countries = c.countries || countries;
      renderCountries(currentState.countryCode);
    });
  }
});

async function init() {
  try {
    const b = await sendMessage({ type: "GET_BROWSER" });
    el.browserInfo.textContent = b.label
      ? `Running on ${b.label} · 11 countries · cached proxies + auto-recovery`
      : "11 countries · cached proxies + auto-recovery";
  } catch (e) {
    el.browserInfo.textContent = "11 countries · cached proxies + auto-recovery";
  }

  const c = await sendMessage({ type: "GET_COUNTRIES" });
  countries = c.countries || [];
  continentOrder = c.continentOrder || [];

  const s = await sendMessage({ type: "GET_STATE" });
  renderState(s.state || { enabled: false, countryCode: null, connectedAt: null, connStatus: "off" });

  el.toggle.addEventListener("change", onToggle);
  el.testBtn.addEventListener("click", onTest);
  el.speedBtn.addEventListener("click", onSpeed);
  el.refreshBtn.addEventListener("click", onRefresh);
  el.sortBtn.addEventListener("click", onSortToggle);
  el.countrySearch.addEventListener("input", () => renderCountries(currentState.countryCode));
}

init();
