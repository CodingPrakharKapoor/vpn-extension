// Free VPN Switcher - Popup Logic (Phase 1)

const el = {
  toggle: document.getElementById("toggle"),
  statusBadge: document.getElementById("statusBadge"),
  statusCard: document.getElementById("statusCard"),
  currentCountry: document.getElementById("currentCountry"),
  currentIP: document.getElementById("currentIP"),
  sessionTime: document.getElementById("sessionTime"),
  countryList: document.getElementById("countryList"),
  refreshIP: document.getElementById("refreshIP")
};

let countries = [];
let sessionInterval = null;

// Send a message to the service worker (Promise-based)
function sendMessage(msg) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(msg, (response) => resolve(response || {}));
  });
}

// Render the country list
function renderCountries(activeCode) {
  el.countryList.innerHTML = "";
  countries.forEach((c) => {
    const item = document.createElement("div");
    item.className = "country-item" + (c.code === activeCode ? " active" : "");
    item.dataset.code = c.code;
    item.innerHTML = `
      <span class="country-flag">${c.flag}</span>
      <div class="country-info">
        <span class="country-name">${c.name}</span>
        <span class="country-meta">${c.city} · ${c.continent}</span>
      </div>
      <span class="country-check">✓</span>
    `;
    item.addEventListener("click", () => onCountryClick(c.code));
    el.countryList.appendChild(item);
  });
}

// Render the current state into the UI
function renderState(state) {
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

  // re-render country list to update active highlight
  renderCountries(state.countryCode);

  // session timer
  if (state.enabled && state.connectedAt) {
    startSessionTimer(state.connectedAt);
  } else {
    stopSessionTimer();
    el.sessionTime.textContent = "—";
  }
}

// Click handler: toggle VPN on/off
async function onToggle() {
  el.statusCard.classList.add("loading");
  const res = await sendMessage({ type: "TOGGLE_VPN" });
  el.statusCard.classList.remove("loading");
  if (res.state) renderState(res.state);
  refreshIP();
}

// Click handler: select a country (auto-connects)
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

// Session timer (mm:ss since connect)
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

// Listen for live state updates from the service worker
chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === "STATE_UPDATED" && msg.state) {
    renderState(msg.state);
  }
});

// Initialise popup
async function init() {
  const countriesRes = await sendMessage({ type: "GET_COUNTRIES" });
  countries = countriesRes.countries || [];

  const stateRes = await sendMessage({ type: "GET_STATE" });
  renderState(stateRes.state || { enabled: false, countryCode: null });

  refreshIP();

  el.toggle.addEventListener("change", onToggle);
  el.refreshIP.addEventListener("click", refreshIP);
}

init();
