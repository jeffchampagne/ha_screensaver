const params = new URLSearchParams(location.search);
const tablet = params.get("tablet");
const query = tablet ? `?tablet=${encodeURIComponent(tablet)}` : "";

const albumsEl = document.getElementById("albums");
const albumHelp = document.getElementById("album-help");
const timingEl = document.getElementById("timing");
const transitionEl = document.getElementById("transition");
const transitionSpeedEl = document.getElementById("transition-speed");
const forecastEl = document.getElementById("forecast");
const rolesEl = document.getElementById("roles");
const rolesHelp = document.getElementById("roles-help");
const profileNote = document.getElementById("profile-note");
const done = document.getElementById("done");

done.href = `/${query}`;
const arrange = document.getElementById("arrange");
if (arrange) arrange.href = `/edit${query}`;
const toEdit = document.getElementById("to-edit");
if (toEdit) toEdit.href = `/edit${query}`;

const INTERVALS = [
  [10, "10s"],
  [15, "15s"],
  [30, "30s"],
  [60, "1 min"],
  [300, "5 min"],
];

const FORECASTS = [
  ["match", "Match screens"],
  [4, "4"],
  [5, "5"],
];

const TRANSITIONS = [
  ["slide-left", "Slide left"],
  ["slide-right", "Slide right"],
  ["slide-up", "Slide up"],
  ["slide-down", "Slide down"],
  ["fade", "Fade"],
  ["star", "Star wipe"],
  ["sparkle", "Sparkles"],
];

const SPEEDS = [
  [400, "0.4s"],
  [1000, "1s"],
  [1800, "1.8s"],
  [3000, "3s"],
];

const ROLE_FIELDS = [
  ["indoorTemperature", "Indoor temperature", "sensor.indoor_temperature"],
  ["weather", "Weather", "weather.local"],
  ["sun", "Sun", "sun.local"],
  ["moon", "Moon", ""],
];

let state = null;

function selectedForecast(value) {
  if (value === 4 || value === 5) return value;
  return "match";
}

async function save(patch) {
  const response = await fetch(`/api/settings${query}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  if (!response.ok) throw new Error("save");
  const body = await response.json();
  state.settings = body.settings;
  state.needsSetup = body.needsSetup;
  if (body.roles) state.roles = body.roles;
  render();
}

function render() {
  const settings = state.settings || {};
  albumHelp.textContent = state.demoPhotos
    ? "The real list is the albums on your Immich server. Until that key is set, the only album is these original stand-in photos."
    : "These are the albums on your Immich server.";

  albumsEl.innerHTML = "";
  if (state.albumsFailed && !state.albums.length) {
    albumsEl.innerHTML = '<p class="empty-note">The album list didn\'t load. It will be tried again.</p>';
  } else if (!state.albums.length) {
    albumsEl.innerHTML = '<p class="empty-note">No albums yet.</p>';
  } else {
    for (const album of state.albums) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "album";
      if (album.id === settings.albumId) button.classList.add("selected");
      const meta = document.createElement("span");
      meta.className = "meta";
      meta.textContent = album.id === settings.albumId ? "Selected" : album.count != null ? `${album.count}` : "";
      button.append(document.createTextNode(album.name), meta);
      button.addEventListener("click", () => {
        save({ albumId: album.id }).catch(() => render());
      });
      albumsEl.appendChild(button);
    }
  }

  timingEl.innerHTML = "";
  for (const [value, label] of INTERVALS) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "pill";
    button.textContent = label;
    if (value === settings.intervalSec) button.classList.add("selected");
    button.addEventListener("click", () => {
      save({ intervalSec: value }).catch(() => render());
    });
    timingEl.appendChild(button);
  }

  transitionEl.innerHTML = "";
  for (const [value, label] of TRANSITIONS) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "pill";
    button.textContent = label;
    if (value === (settings.transition || "fade")) button.classList.add("selected");
    button.addEventListener("click", () => {
      save({ transition: value }).catch(() => render());
    });
    transitionEl.appendChild(button);
  }

  transitionSpeedEl.innerHTML = "";
  const speed = settings.transitionMs || 1000;
  for (const [value, label] of SPEEDS) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "pill";
    button.textContent = label;
    if (value === speed) button.classList.add("selected");
    button.addEventListener("click", () => {
      save({ transitionMs: value }).catch(() => render());
    });
    transitionSpeedEl.appendChild(button);
  }

  renderRoles();

  forecastEl.innerHTML = "";
  const current = selectedForecast(settings.forecast);
  for (const [value, label] of FORECASTS) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "pill";
    button.textContent = label;
    if (value === current) button.classList.add("selected");
    button.addEventListener("click", () => {
      save({ forecast: value }).catch(() => render());
    });
    forecastEl.appendChild(button);
  }

  profileNote.textContent =
    state.profile && state.profile !== "shared"
      ? `This address keeps album, timing, forecast, and layout for “${state.profile}”. Home Assistant roles are shared. The bare address uses the shared profile.`
      : "Both tablets share these settings. Add ?tablet=name on an address when a tablet should keep its own album, timing, forecast, and layout. Home Assistant roles stay shared.";
}

function renderRoles() {
  const roles = state.roles || {
    indoorTemperature: "",
    weather: "",
    sun: "",
    moon: "",
  };
  const live = !state.demoHome && state.entities && !state.entitiesFailed;
  rolesHelp.textContent = state.demoHome
    ? "No Home Assistant token is set, so type an entity id for each role. Leave moon blank and the page computes the phase. The choices are saved with the other server settings."
    : state.entitiesFailed
      ? "The live entity list didn't load, so type an entity id. Leave moon blank and the page computes the phase."
      : "Pick a live entity for each role. Leave moon blank and the page computes the phase. The choices are saved with the other server settings.";

  rolesEl.innerHTML = "";
  for (const [key, label, placeholder] of ROLE_FIELDS) {
    const row = document.createElement("label");
    row.className = "role";
    const name = document.createElement("span");
    name.textContent = label;
    row.appendChild(name);
    if (live) {
      const select = document.createElement("select");
      select.name = key;
      const blank = document.createElement("option");
      blank.value = "";
      blank.textContent = key === "moon" ? "Compute the phase" : "None";
      select.appendChild(blank);
      const options = state.entities[key] || [];
      const known = new Set(options.map((option) => option.id));
      if (roles[key] && !known.has(roles[key])) {
        const extra = document.createElement("option");
        extra.value = roles[key];
        extra.textContent = roles[key];
        select.appendChild(extra);
      }
      for (const option of options) {
        const item = document.createElement("option");
        item.value = option.id;
        item.textContent = option.name === option.id ? option.id : `${option.name} (${option.id})`;
        select.appendChild(item);
      }
      select.value = roles[key] || "";
      select.addEventListener("change", () => {
        save({ roles: { [key]: select.value } }).catch(() => render());
      });
      row.appendChild(select);
    } else {
      const input = document.createElement("input");
      input.name = key;
      input.type = "text";
      input.spellcheck = false;
      input.autocomplete = "off";
      input.placeholder = placeholder || "Leave blank";
      input.value = roles[key] || "";
      input.addEventListener("change", () => {
        save({ roles: { [key]: input.value } }).catch(() => render());
      });
      row.appendChild(input);
    }
    rolesEl.appendChild(row);
  }
}

const response = await fetch(`/api/state${query}`);
state = await response.json();
if (!state.demoHome) {
  try {
    const listed = await fetch("/api/entities");
    const body = await listed.json();
    state.entities = body.entities;
    state.entitiesFailed = Boolean(body.failed || !listed.ok);
  } catch {
    state.entities = null;
    state.entitiesFailed = true;
  }
}
render();
document.documentElement.dataset.ready = "1";
