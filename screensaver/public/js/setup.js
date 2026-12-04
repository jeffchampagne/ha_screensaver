const params = new URLSearchParams(location.search);
const tablet = params.get("tablet");
const query = tablet ? `?tablet=${encodeURIComponent(tablet)}` : "";

const albumsEl = document.getElementById("albums");
const albumHelp = document.getElementById("album-help");
const timingEl = document.getElementById("timing");
const transitionEl = document.getElementById("transition");
const transitionSpeedEl = document.getElementById("transition-speed");
const confettiSizeEl = document.getElementById("confetti-size");
const confettiSizeLabel = document.getElementById("confetti-size-label");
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
  ["confetti", "Confetti"],
];

const CONFETTI_SIZES = [
  ["small", "Small"],
  ["medium", "Medium"],
  ["large", "Large"],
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
  ["climate", "Climate"],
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
    ? "The real list is the albums on your Immich server. Until that key is set, the only album is these original stand-in photos. Selected albums sit under the search and can be removed."
    : state.albumsFailed
      ? "The album list didn't load. It will be tried again. Selected albums sit under the search and can be removed."
      : "Search the albums. Selected ones sit under the search and can be removed. The slideshow uses photos from every selected album.";

  albumsEl.innerHTML = "";
  const selectedIds = selectedAlbumIds(settings);
  albumsEl.append(albumPicker(state.albums || [], selectedIds, !state.albumsFailed));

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

  const selected = selectedTransitions(settings);
  transitionEl.innerHTML = "";
  for (const [value, label] of TRANSITIONS) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "pill";
    button.textContent = label;
    button.setAttribute("aria-pressed", selected.includes(value) ? "true" : "false");
    if (selected.includes(value)) button.classList.add("selected");
    button.addEventListener("click", () => {
      const next = new Set(selected);
      if (next.has(value)) next.delete(value);
      else next.add(value);
      const transitions = TRANSITIONS.map(([name]) => name).filter((name) => next.has(name));
      if (!transitions.length) return;
      save({ transitions }).catch(() => render());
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

  const showConfetti = selected.includes("confetti");
  if (confettiSizeLabel) confettiSizeLabel.hidden = !showConfetti;
  if (confettiSizeEl) {
    confettiSizeEl.hidden = !showConfetti;
    confettiSizeEl.innerHTML = "";
    const size = CONFETTI_SIZES.some(([value]) => value === settings.confettiSize) ? settings.confettiSize : "medium";
    for (const [value, label] of CONFETTI_SIZES) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "pill";
      button.textContent = label;
      if (value === size) button.classList.add("selected");
      button.addEventListener("click", () => {
        save({ confettiSize: value }).catch(() => render());
      });
      confettiSizeEl.appendChild(button);
    }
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

function selectedAlbumIds(settings) {
  if (Array.isArray(settings?.albumIds)) return settings.albumIds.filter(Boolean);
  return settings?.albumId ? [settings.albumId] : [];
}

function albumPicker(albums, selectedIds, live) {
  const wrap = document.createElement("div");
  const picker = document.createElement("div");
  picker.className = "picker";
  const search = document.createElement("input");
  search.type = "search";
  search.placeholder = "Search albums";
  search.autocomplete = "off";
  search.spellcheck = false;
  search.setAttribute("aria-label", "Search albums");
  search.setAttribute("aria-expanded", "false");
  const list = document.createElement("div");
  list.className = "picker-list";
  list.hidden = true;
  list.setAttribute("role", "listbox");

  function matching(queryText) {
    const query = queryText.trim().toLowerCase();
    return albums
      .filter((album) => {
        const hay = `${album.name || ""} ${album.id || ""}`.toLowerCase();
        return !query || hay.includes(query);
      })
      .slice(0, 40);
  }

  function paint(queryText) {
    list.replaceChildren();
    const items = live ? matching(queryText) : [];
    if (!items.length) {
      const empty = document.createElement("p");
      empty.className = "empty-note";
      empty.textContent = !live
        ? "The album list didn't load."
        : albums.length
          ? "No matching albums."
          : "No albums yet.";
      list.append(empty);
      return;
    }
    for (const album of items) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "picker-row";
      button.setAttribute("role", "option");
      if (selectedIds.includes(album.id)) button.classList.add("selected");
      const title = document.createElement("span");
      title.className = "picker-name";
      title.textContent = album.name || album.id;
      button.append(title);
      if (album.id && album.name && album.name !== album.id) {
        const id = document.createElement("span");
        id.className = "picker-id";
        id.textContent = album.id;
        button.append(id);
      }
      button.addEventListener("click", () => {
        list.hidden = true;
        search.setAttribute("aria-expanded", "false");
        search.value = "";
        if (selectedIds.includes(album.id)) return;
        save({ albumIds: [...selectedIds, album.id] }).catch(() => render());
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
  picker.append(search, list);

  const chips = document.createElement("div");
  chips.className = "chips";
  const byId = new Map(albums.map((album) => [album.id, album]));
  for (const id of selectedIds) {
    const album = byId.get(id);
    const name = album?.name || id;
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "chip";
    chip.setAttribute("aria-label", `Remove ${name}`);
    const label = document.createElement("span");
    label.textContent = name;
    const remove = document.createElement("span");
    remove.className = "chip-remove";
    remove.textContent = "Remove";
    chip.append(label, remove);
    chip.addEventListener("click", () => {
      save({ albumIds: selectedIds.filter((item) => item !== id) }).catch(() => render());
    });
    chips.append(chip);
  }
  wrap.append(picker, chips);
  return wrap;
}

function renderRoles() {
  const roles = state.roles || {
    indoorTemperature: "",
    weather: "",
    sun: "",
    moon: "",
    climate: "",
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

function selectedTransitions(settings) {
  const raw = Array.isArray(settings?.transitions) && settings.transitions.length
    ? settings.transitions
    : [settings?.transition];
  const picked = raw
    .map((name) => (name === "sparkle" ? "confetti" : name))
    .filter((name) => TRANSITIONS.some(([value]) => value === name));
  return picked.length ? picked : ["fade"];
}

function previewShatter(layer, ms, sizeName) {
  const bounds = layer.getBoundingClientRect();
  const width = Math.max(1, bounds.width);
  const height = Math.max(1, bounds.height);
  const count = sizeName === "small" ? 180 : sizeName === "large" ? 28 : 72;
  const cols = Math.max(4, Math.round(Math.sqrt(count * (width / height))));
  const rows = Math.max(3, Math.round(count / cols));
  const tileW = width / cols;
  const tileH = height / rows;
  const burst = document.createElement("div");
  burst.className = "shatter";
  const painted = getComputedStyle(layer);
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const x = col * tileW;
      const y = row * tileH;
      const tile = document.createElement("span");
      tile.className = "shard";
      tile.style.left = `${x}px`;
      tile.style.top = `${y}px`;
      tile.style.width = `${Math.ceil(tileW)}px`;
      tile.style.height = `${Math.ceil(tileH)}px`;
      if (painted.backgroundImage && painted.backgroundImage !== "none") {
        tile.style.backgroundImage = painted.backgroundImage;
        tile.style.backgroundSize = `${width}px ${height}px`;
        tile.style.backgroundPosition = `${-x}px ${-y}px`;
        tile.style.backgroundRepeat = "no-repeat";
      }
      tile.style.setProperty("--dx", `${(Math.random() - 0.5) * width * 0.55}px`);
      tile.style.setProperty("--dy", `${height * (0.12 + Math.random() * 0.55)}px`);
      tile.style.setProperty("--rot", `${(Math.random() - 0.5) * 360}deg`);
      tile.style.animationDuration = `${ms}ms`;
      tile.style.animationDelay = `${Math.random() * Math.min(90, ms * 0.12)}ms`;
      burst.append(tile);
    }
  }
  return burst;
}

function playPreview(outgoing, incoming, name, ms, sizeName) {
  incoming.style.transition = "none";
  outgoing.style.transition = "none";
  outgoing.style.transform = "";
  outgoing.style.clipPath = "";
  outgoing.style.background = "";
  outgoing.classList.add("on");
  outgoing.querySelector(".shatter")?.remove();
  incoming.style.transform = "";
  incoming.style.clipPath = "";
  incoming.style.background = "";
  incoming.classList.remove("on");
  incoming.querySelector(".shatter")?.remove();
  if (name === "confetti") {
    incoming.classList.add("on");
    const burst = previewShatter(outgoing, ms, sizeName);
    outgoing.style.background = "transparent";
    outgoing.append(burst);
    incoming.parentElement.insertBefore(incoming, outgoing);
    return;
  }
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
  const choices = selectedTransitions(settings);
  const ms = SPEEDS.some(([value]) => value === settings.transitionMs) ? settings.transitionMs : 1000;
  const size = CONFETTI_SIZES.some(([value]) => value === settings.confettiSize) ? settings.confettiSize : "medium";
  const key = `${choices.join(",")}:${ms}:${size}`;
  if (key === previewKey && previewTimer) return;
  previewKey = key;
  clearTimeout(previewTimer);
  if (!previewFront) {
    previewFront = stage.children[0];
    previewBack = stage.children[1];
  }
  const step = () => {
    const name = choices[Math.floor(Math.random() * choices.length)];
    if (previewSeen) playPreview(previewFront, previewBack, name, ms, size);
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
