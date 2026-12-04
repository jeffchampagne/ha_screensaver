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
  ["indoorTemperature", "Indoor temperature"],
  ["weather", "Weather"],
  ["sun", "Sun"],
  ["moon", "Moon"],
];

const PREVIEW_SLIDES = {
  "slide-left": { enter: "translateX(100%)", exit: "translateX(-100%)" },
  "slide-right": { enter: "translateX(-100%)", exit: "translateX(100%)" },
  "slide-up": { enter: "translateY(100%)", exit: "translateY(-100%)" },
  "slide-down": { enter: "translateY(-100%)", exit: "translateY(100%)" },
};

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

  schedulePreview();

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
    ? "Set a Home Assistant token to search the live entities. The name is on the row, and the entity id is under it. Leave moon as compute the phase."
    : state.entitiesFailed
      ? "The live entity list didn't load. It will be tried again. Leave moon as compute the phase."
      : "Search the live entities. The name is on the row, and the entity id is under it. Leave moon as compute the phase. The choices are saved with the other server settings.";

  rolesEl.innerHTML = "";
  for (const [key, label] of ROLE_FIELDS) {
    const row = document.createElement("div");
    row.className = "role";
    const name = document.createElement("span");
    name.textContent = label;
    const options = live ? state.entities[key] || [] : [];
    row.append(name, entityPicker(key, roles[key] || "", options, live));
    rolesEl.appendChild(row);
  }
}

function entityPicker(key, selectedId, options, live) {
  const picker = document.createElement("div");
  picker.className = "picker";
  const blankName = key === "moon" ? "Compute the phase" : "None";
  const known = options.find((option) => option.id === selectedId);
  const selected = selectedId
    ? { id: selectedId, name: known?.name || selectedId }
    : { id: "", name: blankName };

  const current = document.createElement("div");
  current.className = "picker-current";
  const currentName = document.createElement("span");
  currentName.className = "picker-name";
  currentName.textContent = selected.name;
  current.append(currentName);
  if (selected.id) {
    const currentId = document.createElement("span");
    currentId.className = "picker-id";
    currentId.textContent = selected.id;
    current.append(currentId);
  }

  const search = document.createElement("input");
  search.type = "search";
  search.placeholder = "Search";
  search.autocomplete = "off";
  search.spellcheck = false;
  search.setAttribute("aria-label", `Search ${key === "moon" ? "moon" : key} entities`);
  search.setAttribute("aria-expanded", "false");

  const list = document.createElement("div");
  list.className = "picker-list";
  list.hidden = true;
  list.setAttribute("role", "listbox");

  function matching(queryText) {
    const query = queryText.trim().toLowerCase();
    const items = [];
    if (!query || blankName.toLowerCase().includes(query)) items.push({ id: "", name: blankName });
    const pool = [...options];
    if (selectedId && !options.some((option) => option.id === selectedId)) {
      pool.unshift({ id: selectedId, name: selectedId });
    }
    for (const option of pool) {
      const hay = `${option.name} ${option.id}`.toLowerCase();
      if (!query || hay.includes(query)) items.push(option);
    }
    return items.slice(0, 40);
  }

  function paint(queryText) {
    list.replaceChildren();
    const items = live ? matching(queryText) : [];
    if (!items.length) {
      const empty = document.createElement("p");
      empty.className = "empty-note";
      empty.textContent = live
        ? "No matching entities."
        : state.demoHome
          ? "A Home Assistant token is needed for the live list."
          : "The live entity list didn't load.";
      list.append(empty);
      return;
    }
    for (const item of items) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "picker-row";
      button.setAttribute("role", "option");
      if (item.id === selectedId) button.classList.add("selected");
      const title = document.createElement("span");
      title.className = "picker-name";
      title.textContent = item.name;
      button.append(title);
      if (item.id) {
        const id = document.createElement("span");
        id.className = "picker-id";
        id.textContent = item.id;
        button.append(id);
      }
      button.addEventListener("click", () => {
        list.hidden = true;
        search.setAttribute("aria-expanded", "false");
        save({ roles: { [key]: item.id } }).catch(() => render());
      });
      list.append(button);
    }
  }

  function open() {
    list.hidden = false;
    search.setAttribute("aria-expanded", "true");
    paint(search.value);
  }

  search.addEventListener("focus", open);
  search.addEventListener("input", open);
  search.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      list.hidden = true;
      search.setAttribute("aria-expanded", "false");
    }
  });

  picker.append(current, search, list);
  return picker;
}

function previewStar(scale) {
  const points = [];
  for (let i = 0; i < 10; i += 1) {
    const radius = (i % 2 === 0 ? 78 : 32) * scale;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    points.push(`${(50 + radius * Math.cos(angle)).toFixed(2)}% ${(50 + radius * Math.sin(angle)).toFixed(2)}%`);
  }
  return `polygon(${points.join(",")})`;
}

function previewConfetti(layer, ms) {
  const burst = document.createElement("div");
  burst.className = "confetti";
  const colors = ["#fff4c2", "#ffffff", "#f3b6c8", "#b9dcff", "#c6f0cf", "#f6c27a"];
  for (let i = 0; i < 28; i += 1) {
    const bit = document.createElement("span");
    bit.className = i % 5 === 0 ? "star" : i % 2 === 0 ? "dot" : "rect";
    bit.style.left = `${Math.random() * 100}%`;
    bit.style.top = `${Math.random() * 100}%`;
    bit.style.background = colors[i % colors.length];
    bit.style.setProperty("--dx", `${(Math.random() - 0.5) * 70}%`);
    bit.style.setProperty("--dy", `${(Math.random() - 0.65) * 80}%`);
    bit.style.setProperty("--rot", `${Math.random() * 540 - 180}deg`);
    bit.style.animationDuration = `${ms}ms`;
    burst.append(bit);
  }
  layer.append(burst);
}

function playPreview(outgoing, incoming, name, ms) {
  incoming.style.transition = "none";
  outgoing.style.transition = "none";
  outgoing.style.transform = "";
  outgoing.style.clipPath = "";
  outgoing.classList.add("on");
  outgoing.querySelector(".confetti")?.remove();
  incoming.style.transform = "";
  incoming.style.clipPath = "";
  incoming.classList.remove("on");
  incoming.querySelector(".confetti")?.remove();
  if (name === "star") {
    incoming.style.clipPath = previewStar(0);
    incoming.classList.add("on");
  } else if (PREVIEW_SLIDES[name]) {
    incoming.style.transform = PREVIEW_SLIDES[name].enter;
    incoming.classList.add("on");
  }
  incoming.parentElement.append(incoming);
  void incoming.offsetWidth;
  if (name === "star") {
    incoming.style.transition = `clip-path ${ms}ms ease-out`;
    incoming.style.clipPath = previewStar(3);
    return;
  }
  if (PREVIEW_SLIDES[name]) {
    incoming.style.transition = `transform ${ms}ms ease`;
    outgoing.style.transition = `transform ${ms}ms ease`;
    incoming.style.transform = "translate(0, 0)";
    outgoing.style.transform = PREVIEW_SLIDES[name].exit;
    return;
  }
  incoming.style.transition = `opacity ${ms}ms ease`;
  outgoing.style.transition = `opacity ${ms}ms ease`;
  void incoming.offsetWidth;
  incoming.classList.add("on");
  outgoing.classList.remove("on");
  if (name === "sparkle") previewConfetti(incoming, ms);
}

let previewTimer = null;
let previewFront = null;
let previewBack = null;
let previewSeen = false;
let previewKey = "";

function schedulePreview() {
  const stage = document.getElementById("transition-preview");
  if (!stage) return;
  const settings = state?.settings || {};
  const name = TRANSITIONS.some(([value]) => value === settings.transition) ? settings.transition : "fade";
  const ms = SPEEDS.some(([value]) => value === settings.transitionMs) ? settings.transitionMs : 1000;
  const key = `${name}:${ms}`;
  if (key === previewKey && previewTimer) return;
  previewKey = key;
  clearTimeout(previewTimer);
  if (!previewFront) {
    previewFront = stage.children[0];
    previewBack = stage.children[1];
  }
  const step = () => {
    if (previewSeen) playPreview(previewFront, previewBack, name, ms);
    else previewBack.classList.add("on");
    [previewFront, previewBack] = [previewBack, previewFront];
    previewSeen = true;
    previewTimer = setTimeout(step, ms + 700);
  };
  step();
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
document.addEventListener("pointerdown", (event) => {
  const owner = event.target.closest(".picker");
  for (const picker of document.querySelectorAll(".picker")) {
    if (picker === owner) continue;
    const list = picker.querySelector(".picker-list");
    const search = picker.querySelector("input");
    if (list) list.hidden = true;
    if (search) search.setAttribute("aria-expanded", "false");
  }
});

render();
document.documentElement.dataset.ready = "1";
