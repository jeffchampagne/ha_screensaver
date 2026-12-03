const params = new URLSearchParams(location.search);
const tablet = params.get("tablet");
const query = tablet ? `?tablet=${encodeURIComponent(tablet)}` : "";

const albumsEl = document.getElementById("albums");
const albumHelp = document.getElementById("album-help");
const timingEl = document.getElementById("timing");
const forecastEl = document.getElementById("forecast");
const profileNote = document.getElementById("profile-note");
const done = document.getElementById("done");

done.href = `/${query}`;
const arrange = document.getElementById("arrange");
if (arrange) arrange.href = `/edit${query}`;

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
      ? `This address keeps settings for “${state.profile}”. The bare address uses the shared profile.`
      : "Both tablets share these settings. Add ?tablet=name on an address when a tablet should keep its own later.";
}

const response = await fetch(`/api/state${query}`);
state = await response.json();
render();
document.documentElement.dataset.ready = "1";
