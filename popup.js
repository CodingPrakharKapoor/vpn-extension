// Free VPN Switcher - Popup Logic (Phase 3)
// Cross-browser. Phase 3: shows geo (city/region/country/org), active proxy server,
// and has Test Connection + Refresh Proxies buttons.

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
  testBtnText: document.getElementById("testBtnText"),
  refreshBtn: document.getElementById("refreshBtn"),
  refreshBtnText: document.getElementById("refreshBtnText"),
  proxyServer: document.getElementById("proxyServer"),
  proxyInfo: document.getElementById("proxyInfo")
};

let countries = [];
let continentOrder = [];
let currentState = {
  enabled: false, countryCode: null, connectedAt: null,
  connStatus: "off", lastLatencyMs: null,
  activeProxy: null, geo: null
};
let sessionInterval = null;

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

function groupByContinent(list) {
  const groups = {};
  list.forEach((c) => { (groups[c.continent] = groups[c.continent] || []).push(c); });
  return continentOrder
    .filter((n) => groups[n] && groups[n].length)
    .map((n) => ({ continent: n, countries: groups[n] }));
}

function renderCountries(activeCode, query = "") {
  const q = query.trim().toLowerCase();
  const filtered = q
    ? countries.filter((c) =>
        c.name.toLowerCase().includes(q) || c.city.toLowerCase().includes(q) ||
        c.continent.toLowerCase().includes(q) || c.code.toLowerCase().includes(q))
    : countries;

  el.countryList.innerHTML = "";
  if (!filtered.length) {
    el.countryList.innerHTML = '<div class="empty-state">No countries match your search.</div>';
    return;
  }

  groupByContinent(filtered).forEach((group) => {
    const g = document.createElement("div");
    g.className = "continent-group";
    const h = document.createElement("div");
    h.className = "continent-header";
    h.textContent = `${group.continent} (${group.countries.length})`;
    g.appendChild(h);
    group.countries.forEach((c) => {
      const item = document.createElement("div");
      item.className = "country-item" + (c.code === activeCode ? " active" : "");
      item.dataset.code = c.code;
      item.innerHTML = `
        <span class="country-flag">${c.flag}</span>
        <div class="country-info">
          <span class="country-name">${escapeHtml(c.name)}</span>
          <span class="country-meta">${escapeHtml(c.city)} · ${escapeHtml(c.continent)}</span>
        </div>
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
  else if (status === "connecting") { text = "Fetching proxies…"; el.statusCard.classList.add("testing"); }
  else if (status === "testing") { text = "Testing proxy…"; el.statusCard.classList.add("testing"); }
  else if (status === "connected") {
    text = state.lastLatencyMs != null ? `Connected · ${state.lastLatencyMs} ms` : "Connected";
    el.statusCard.classList.add("connected");
  } else if (status === "unreachable") {
    text = "Unreachable — no working proxy";
    el.statusCard.classList.add("unreachable");
  }
  el.connText.textContent = text;

  const canTest = state.enabled && status !== "testing" && status !== "connecting";
  el.testBtn.disabled = !canTest;
  el.testBtn.classList.toggle("testing", status === "testing" || status === "connecting");
  el.testBtnText.textContent = (status === "testing" || status === "connecting") ? "Working…" : "Test";

  const canRefresh = state.enabled && status !== "testing" && status !== "connecting";
  el.refreshBtn.disabled = !canRefresh;
  el.refreshBtnText.textContent = "Refresh Proxies";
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

  renderCountries(state.countryCode, el.countrySearch ? el.countrySearch.value : "");
  renderConnHealth(state);
  renderProxyInfo(state);
  renderGeo(state);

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
  el.testBtnText.textContent = "Working…";
  const res = await sendMessage({ type: "TEST_CONNECTION" });
  if (res.geo && res.geo.ip) {
    // patch current state with geo for immediate UI feedback
    currentState = { ...currentState, geo: res.geo, lastLatencyMs: res.latencyMs, connStatus: res.connStatus };
    renderState(currentState);
  }
  const stateRes = await sendMessage({ type: "GET_STATE" });
  if (stateRes.state) renderState(stateRes.state);
}

async function onRefresh() {
  el.refreshBtn.disabled = true;
  el.refreshBtnText.textContent = "Refreshing…";
  el.statusCard.classList.add("loading");
  const res = await sendMessage({ type: "REFRESH_PROXIES" });
  el.statusCard.classList.remove("loading");
  if (res.state) renderState(res.state);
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
  if (msg.type === "STATE_UPDATED" && msg.state) renderState(msg.state);
});

async function init() {
  try {
    const b = await sendMessage({ type: "GET_BROWSER" });
    el.browserInfo.textContent = b.label
      ? `Running on ${b.label} · 11 countries · auto-fetching live proxies`
      : "11 countries · auto-fetching live proxies";
  } catch (e) {
    el.browserInfo.textContent = "11 countries · auto-fetching live proxies";
  }

  const c = await sendMessage({ type: "GET_COUNTRIES" });
  countries = c.countries || [];
  continentOrder = c.continentOrder || [];

  const s = await sendMessage({ type: "GET_STATE" });
  renderState(s.state || { enabled: false, countryCode: null, connectedAt: null, connStatus: "off" });

  el.toggle.addEventListener("change", onToggle);
  el.testBtn.addEventListener("click", onTest);
  el.refreshBtn.addEventListener("click", onRefresh);
  el.countrySearch.addEventListener("input", () => {
    renderCountries(currentState.countryCode, el.countrySearch.value);
  });
}

init();
