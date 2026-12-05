// Free VPN Switcher - Popup Logic (Phase 2.1)
// Cross-browser: works on Chrome/Edge/Brave (chrome.*) and Firefox (browser.*).
// Phase 2.1: shows connection health (off/connecting/testing/connected/unreachable),
// has a Test Connection button, and never hangs on "loading…" thanks to fetch timeouts.

const api = typeof browser !== "undefined" ? browser : chrome;

const el = {
  toggle: document.getElementById("toggle"),
  statusBadge: document.getElementById("statusBadge"),
  statusCard: document.getElementById("statusCard"),
  currentCountry: document.getElementById("currentCountry"),
  currentIP: document.getElementById("currentIP"),
  sessionTime: document.getElementById("sessionTime"),
  countryList: document.getElementById("countryList"),
  refreshIP: document.getElementById("refreshIP"),
  browserInfo: document.getElementById("browserInfo"),
  countrySearch: document.getElementById("countrySearch"),
  connDot: document.getElementById("connDot"),
  connText: document.getElementById("connText"),
  testBtn: document.getElementById("testBtn"),
  testBtnText: document.getElementById("testBtnText")
};

let countries = [];
let continentOrder = [];
let currentState = { enabled: false, countryCode: null, connectedAt: null, connStatus: "off", lastLatencyMs: null };
let sessionInterval = null;

// Promise-based sendMessage (Chromium uses callbacks; Firefox uses Promises)
function sendMessage(msg) {
  return new Promise((resolve) => {
    let resolved = false;
    const finish = (response) => {
      if (resolved) return;
      resolved = true;
      resolve(response || {});
    };
    const res = api.runtime.sendMessage(msg, finish);
    if (res && typeof res.then === "function") {
      res.then(finish, () => finish({}));
    }
  });
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function groupByContinent(list) {
  const groups = {};
  list.forEach((c) => {
    if (!groups[c.continent]) groups[c.continent] = [];
    groups[c.continent].push(c);
  });
  return continentOrder
    .filter((name) => groups[name] && groups[name].length)
    .map((name) => ({ continent: name, countries: groups[name] }));
}

function renderCountries(activeCode, query = "") {
  const q = query.trim().toLowerCase();
  const filtered = q
    ? countries.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.city.toLowerCase().includes(q) ||
          c.continent.toLowerCase().includes(q) ||
          c.code.toLowerCase().includes(q)
      )
    : countries;

  el.countryList.innerHTML = "";

  if (filtered.length === 0) {
    el.countryList.innerHTML = '<div class="empty-state">No countries match your search.</div>';
    return;
  }

  const groups = groupByContinent(filtered);
  groups.forEach((group) => {
    const groupEl = document.createElement("div");
    groupEl.className = "continent-group";

    const header = document.createElement("div");
    header.className = "continent-header";
    header.textContent = `${group.continent} (${group.countries.length})`;
    groupEl.appendChild(header);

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
        <span class="country-check">✓</span>
      `;
      item.addEventListener("click", () => onCountryClick(c.code));
      groupEl.appendChild(item);
    });

    el.countryList.appendChild(groupEl);
  });
}

// Render the connection health indicator (dot + text) based on connStatus
function renderConnHealth(state) {
  const status = state.connStatus || "off";
  el.connDot.className = "conn-dot " + status;
  el.statusCard.classList.remove("connected", "unreachable", "testing");

  let text = "Not connected";
  switch (status) {
    case "off":
      text = "Not connected";
      break;
    case "connecting":
      text = "Connecting…";
      el.statusCard.classList.add("testing");
      break;
    case "testing":
      text = "Testing…";
      el.statusCard.classList.add("testing");
      break;
    case "connected":
      text = state.lastLatencyMs != null ? `Connected · ${state.lastLatencyMs} ms` : "Connected";
      el.statusCard.classList.add("connected");
      break;
    case "unreachable":
      text = "Unreachable — proxy is dead";
      el.statusCard.classList.add("unreachable");
      break;
  }
  el.connText.textContent = text;

  // Enable/disable Test button (only meaningful when VPN is on)
  const canTest = state.enabled && status !== "testing";
  el.testBtn.disabled = !canTest;
  el.testBtn.classList.toggle("testing", status === "testing");
  el.testBtnText.textContent = status === "testing" ? "Testing…" : "Test Connection";
}

function renderState(state) {
  currentState = state || currentState;
  el.toggle.checked = !!state.enabled;

  // Top-right badge reflects overall VPN on/off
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

  const query = el.countrySearch ? el.countrySearch.value : "";
  renderCountries(state.countryCode, query);

  renderConnHealth(state);

  if (state.enabled && state.connectedAt) {
    startSessionTimer(state.connectedAt);
  } else {
    stopSessionTimer();
    el.sessionTime.textContent = "—";
  }
}

async function onToggle() {
  el.statusCard.classList.add("loading");
  const res = await sendMessage({ type: "TOGGLE_VPN" });
  el.statusCard.classList.remove("loading");
  if (res.state) renderState(res.state);
  // background.js fires its own testConnection() and will push STATE_UPDATED + IP_RESULT
}

async function onCountryClick(code) {
  el.statusCard.classList.add("loading");
  const res = await sendMessage({ type: "SELECT_COUNTRY", countryCode: code });
  el.statusCard.classList.remove("loading");
  if (res.state) renderState(res.state);
}

async function onTestConnection() {
  el.testBtn.disabled = true;
  el.testBtnText.textContent = "Testing…";
  const res = await sendMessage({ type: "TEST_CONNECTION" });
  // Refresh the IP display with whatever testConnection returned
  if (res.ip) {
    el.currentIP.textContent = res.ip;
  } else if (res.connStatus === "unreachable") {
    el.currentIP.textContent = "unreachable";
  }
  // Pull fresh state so the dot + latency update
  const stateRes = await sendMessage({ type: "GET_STATE" });
  if (stateRes.state) renderState(stateRes.state);
}

async function refreshIP() {
  el.currentIP.textContent = "loading…";
  const res = await sendMessage({ type: "GET_IP" });
  el.currentIP.textContent = res.ip || "unavailable";
}

function startSessionTimer(startTs) {
  stopSessionTimer();
  const update = () => {
    const seconds = Math.floor((Date.now() - startTs) / 1000);
    const m = String(Math.floor(seconds / 60)).padStart(2, "0");
    const s = String(seconds % 60).padStart(2, "0");
    el.sessionTime.textContent = `${m}:${s}`;
  };
  update();
  sessionInterval = setInterval(update, 1000);
}

function stopSessionTimer() {
  if (sessionInterval) {
    clearInterval(sessionInterval);
    sessionInterval = null;
  }
}

// Listen for live updates from background
api.runtime.onMessage.addListener((msg) => {
  if (!msg) return;
  if (msg.type === "STATE_UPDATED" && msg.state) {
    renderState(msg.state);
  } else if (msg.type === "IP_RESULT" && msg.ip) {
    el.currentIP.textContent = msg.ip;
  }
});

async function init() {
  try {
    const browserRes = await sendMessage({ type: "GET_BROWSER" });
    if (browserRes.label) {
      el.browserInfo.textContent = `Running on ${browserRes.label} · 11 countries available`;
    } else {
      el.browserInfo.textContent = "11 countries across 6 continents";
    }
  } catch (e) {
    el.browserInfo.textContent = "11 countries across 6 continents";
  }

  const countriesRes = await sendMessage({ type: "GET_COUNTRIES" });
  countries = countriesRes.countries || [];
  continentOrder = countriesRes.continentOrder || [];

  const stateRes = await sendMessage({ type: "GET_STATE" });
  renderState(stateRes.state || { enabled: false, countryCode: null, connectedAt: null, connStatus: "off" });

  refreshIP();

  el.toggle.addEventListener("change", onToggle);
  el.refreshIP.addEventListener("click", refreshIP);
  el.testBtn.addEventListener("click", onTestConnection);
  el.countrySearch.addEventListener("input", () => {
    renderCountries(currentState.countryCode, el.countrySearch.value);
  });
}

init();
