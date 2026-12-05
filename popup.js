// Free VPN Switcher - Popup Logic (Phase 2)
// Cross-browser: works on Chrome/Edge/Brave (chrome.*) and Firefox (browser.*).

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
  countrySearch: document.getElementById("countrySearch")
};

let countries = [];
let continentOrder = [];
let currentState = { enabled: false, countryCode: null, connectedAt: null };
let sessionInterval = null;

// Promise-based sendMessage (Chromium uses callbacks; Firefox uses Promises)
function sendMessage(msg) {
  return new Promise((resolve) => {
    const res = api.runtime.sendMessage(msg, (response) => {
      // Chromium: callback fires; Firefox: callback may be undefined but Promise returned
      if (chrome.runtime.lastError || (response === undefined)) {
        // Try Promise-style for Firefox
        resolve({});
        return;
      }
      resolve(response || {});
    });
    // Firefox path: sendMessage returns a Promise
    if (res && typeof res.then === "function") {
      res.then(resolve, () => resolve({}));
    }
  });
}

// Escape HTML to prevent injection from country names (defensive)
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Group countries by continent in the specified order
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

// Render the country list (with search filter)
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

// Render the current state into the UI
function renderState(state) {
  currentState = state || currentState;
  el.toggle.checked = !!state.enabled;
  if (state.enabled) {
    el.statusBadge.textContent = "CONNECTED";
    el.statusBadge.classList.remove("badge-off");
    el.statusBadge.classList.add("badge-on");
    el.statusCard.classList.add("connected");
  } else {
    el.statusBadge.textContent = "OFFLINE";
    el.statusBadge.classList.add("badge-off");
    el.statusBadge.classList.remove("badge-on");
    el.statusCard.classList.remove("connected");
  }

  const country = countries.find((c) => c.code === state.countryCode);
  el.currentCountry.textContent = country ? `${country.flag} ${country.name}` : "—";

  const query = el.countrySearch ? el.countrySearch.value : "";
  renderCountries(state.countryCode, query);

  if (state.enabled && state.connectedAt) {
    startSessionTimer(state.connectedAt);
  } else {
    stopSessionTimer();
    el.sessionTime.textContent = "—";
  }
}

// Toggle VPN on/off
async function onToggle() {
  el.statusCard.classList.add("loading");
  const res = await sendMessage({ type: "TOGGLE_VPN" });
  el.statusCard.classList.remove("loading");
  if (res.state) renderState(res.state);
  refreshIP();
}

// Select a country (auto-connects)
async function onCountryClick(code) {
  el.statusCard.classList.add("loading");
  const res = await sendMessage({ type: "SELECT_COUNTRY", countryCode: code });
  el.statusCard.classList.remove("loading");
  if (res.state) renderState(res.state);
  refreshIP();
}

// Refresh the "Your IP" display
async function refreshIP() {
  el.currentIP.textContent = "loading…";
  const res = await sendMessage({ type: "GET_IP" });
  el.currentIP.textContent = res.ip || "unavailable";
}

// Session timer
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

// Listen for live state updates from the background script
api.runtime.onMessage.addListener((msg) => {
  if (msg && msg.type === "STATE_UPDATED" && msg.state) {
    renderState(msg.state);
  }
});

// Initialise popup
async function init() {
  // Detect and show browser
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
  renderState(stateRes.state || { enabled: false, countryCode: null, connectedAt: null });

  refreshIP();

  el.toggle.addEventListener("change", onToggle);
  el.refreshIP.addEventListener("click", refreshIP);
  el.countrySearch.addEventListener("input", () => {
    renderCountries(currentState.countryCode, el.countrySearch.value);
  });
}

init();
