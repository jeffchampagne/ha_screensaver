import { weatherIcon } from "./icons.js";

const params = new URLSearchParams(location.search);
const tablet = params.get("tablet");
const pinned = params.has("frame") ? Number(params.get("frame")) : null;
const query = tablet ? `?tablet=${encodeURIComponent(tablet)}` : "";

const layerA = document.getElementById("layer-a");
const layerB = document.getElementById("layer-b");
const hm = document.getElementById("hm");
const ampm = document.getElementById("ampm");
const dateEl = document.getElementById("date");
const indoorEl = document.getElementById("indoor");
const banner = document.getElementById("banner");
const weatherEl = document.getElementById("weather");
const nowEl = document.getElementById("now");
const daysEl = document.getElementById("days");
const factsEl = document.getElementById("facts");
const messageEl = document.getElementById("message");
const corner = document.getElementById("corner");
const setupLink = document.getElementById("setup-link");

setupLink.href = `/setup${query}`;

let state = null;
let queue = [];
let seed = 1;
let cursor = 0;
let showing = 0;
let front = layerA;
let back = layerB;
let timer = null;
let advance = true;
let failed = new Set();
let seenFrame = false;
let loading = false;

function orientation() {
  return window.innerHeight >= window.innerWidth ? "portrait" : "landscape";
}

function applyOrientation() {
  document.documentElement.dataset.orientation = orientation();
}

function clock() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).formatToParts(new Date());
  const hour = parts.find((part) => part.type === "hour")?.value || "";
  const minute = parts.find((part) => part.type === "minute")?.value || "";
  const period = (parts.find((part) => part.type === "dayPeriod")?.value || "").toUpperCase();
  hm.textContent = `${hour}:${minute}`;
  ampm.textContent = period;
  dateEl.textContent = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(new Date());
}

function forecastCount() {
  if (!state) return orientation() === "portrait" ? 4 : 5;
  const lengths = state.forecastLengths || {};
  return orientation() === "portrait" ? lengths.portrait || 4 : lengths.landscape || 5;
}

function renderReading(reading) {
  if (!reading) return;
  if (reading.indoor == null) {
    indoorEl.hidden = true;
  } else {
    indoorEl.hidden = false;
    indoorEl.textContent = `${reading.indoor}°`;
  }
  banner.hidden = !reading.stale;

  const days = (reading.forecast || []).slice(0, forecastCount());
  const hasWeather = reading.now || days.length || reading.sunset || reading.moon;
  weatherEl.hidden = !hasWeather;
  nowEl.innerHTML = "";
  daysEl.innerHTML = "";
  factsEl.innerHTML = "";
  if (reading.now) {
    const feels = reading.now.feelsLike == null ? "" : `<div class="now-feels">Feels like ${reading.now.feelsLike}</div>`;
    const label = reading.now.label ? `<div class="now-cond">${reading.now.label}</div>` : "";
    const temp = reading.now.temperature == null ? "" : `<span class="now-temp">${reading.now.temperature}°</span>`;
    nowEl.innerHTML = `<div class="now-top">${temp}<span class="now-icon">${weatherIcon(reading.now.condition)}</span></div>${feels}${label}`;
  }
  for (const day of days) {
    const precip = day.precip == null ? "" : `<div class="day-precip">${day.precip}%</div>`;
    const high = day.high == null ? "" : `<div class="day-high">${day.high}°</div>`;
    const low = day.low == null ? "" : `<div class="day-low">${day.low}°</div>`;
    const node = document.createElement("div");
    node.className = "day";
    node.innerHTML = `<div class="day-name">${day.name}</div><div class="day-icon">${weatherIcon(day.condition)}</div>${precip}${high}${low}`;
    daysEl.appendChild(node);
  }
  const facts = [
    ["Sunset", reading.sunset],
    ["Moon", reading.moon],
    ["Wind", reading.now?.wind || null],
    ["Humidity", reading.now?.humidity == null ? null : `${reading.now.humidity}%`],
  ].filter(([, value]) => value);
  for (const [label, value] of facts) {
    const node = document.createElement("div");
    node.className = "fact";
    node.innerHTML = `<span class="k">${label}</span><span class="v">${value}</span>`;
    factsEl.appendChild(node);
  }
  fitWeather();
}

function fitWeather() {
  weatherEl.style.transform = "";
  if (weatherEl.hidden) return;
  const limit = weatherEl.clientHeight;
  const needed = weatherEl.scrollHeight;
  if (needed <= limit + 1) return;
  const scale = Math.max(0.68, limit / needed);
  weatherEl.style.transform = `scale(${scale})`;
}

function showMessage(text) {
  if (!text) {
    messageEl.hidden = true;
    messageEl.textContent = "";
    return;
  }
  messageEl.hidden = false;
  messageEl.textContent = text;
}

function paintCells(layer, frame) {
  layer.innerHTML = "";
  layer.classList.toggle("multi", frame.cells.length > 1);
  const gap = frame.cells.length > 1 ? 0.003 : 0;
  for (const cell of frame.cells) {
    const node = document.createElement("div");
    node.className = "cell";
    node.style.left = `${(cell.x + gap) * 100}%`;
    node.style.top = `${(cell.y + gap) * 100}%`;
    node.style.width = `${Math.max(0, cell.w - gap * 2) * 100}%`;
    node.style.height = `${Math.max(0, cell.h - gap * 2) * 100}%`;
    const image = document.createElement("img");
    image.alt = "";
    image.style.objectFit = cell.fit === "contain" ? "contain" : "cover";
    image.style.objectPosition = `${cell.panX * 100}% ${cell.panY * 100}%`;
    image.src = cell.url;
    node.appendChild(image);
    layer.appendChild(node);
  }
  return [...layer.querySelectorAll("img")];
}

function waitImages(images) {
  return Promise.all(
    images.map(
      (image) =>
        new Promise((resolve) => {
          if (image.complete && image.naturalWidth > 0) {
            resolve(true);
            return;
          }
          image.addEventListener("load", () => resolve(true), { once: true });
          image.addEventListener("error", () => resolve(false), { once: true });
        }),
    ),
  );
}

async function present(frame, animate) {
  const images = paintCells(back, frame);
  const results = await waitImages(images);
  if (results.some((ok) => !ok)) {
    for (const cell of frame.cells) {
      const image = [...back.querySelectorAll("img")].find((node) => node.src.includes(cell.photoId) || node.getAttribute("src") === cell.url);
      if (image && image.naturalWidth === 0) failed.add(cell.photoId);
    }
    frame.cells.forEach((cell, index) => {
      if (!results[index]) failed.add(cell.photoId);
    });
    back.innerHTML = "";
    return false;
  }
  if (animate && seenFrame) back.classList.add("fade");
  else back.classList.remove("fade");
  back.classList.add("on");
  front.classList.remove("on");
  [front, back] = [back, front];
  seenFrame = true;
  showMessage("");
  return true;
}

function markReady() {
  if (hm.textContent && hm.textContent !== "–:–") {
    document.documentElement.dataset.ready = "1";
  }
}

async function fetchFrames(count) {
  const skip = [...failed].join(",");
  const url = `/api/frames${query}${query ? "&" : "?"}width=${window.innerWidth}&height=${window.innerHeight}&seed=${seed}&cursor=${cursor}&count=${count}${skip ? `&skip=${encodeURIComponent(skip)}` : ""}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error("frames");
  return response.json();
}

async function fillQueue() {
  if (loading) return;
  loading = true;
  try {
    const page = await fetchFrames(pinned == null ? 10 : Math.max(10, pinned + 1));
    seed = page.seed || seed;
    cursor = page.cursor || 0;
    if (page.needsSetup && pinned == null) {
      location.replace(`/setup${query}`);
      return;
    }
    if (page.empty) {
      showMessage("No photos in this album.");
      markReady();
      return;
    }
    if (page.failed && !seenFrame) {
      showMessage("Photos didn't load.");
      markReady();
      return;
    }
    queue.push(...(page.frames || []));
  } catch {
    if (!seenFrame) {
      showMessage("Photos didn't load.");
      markReady();
    }
  } finally {
    loading = false;
  }
}

async function step(animate) {
  if (!queue.length) await fillQueue();
  if (!queue.length) return;
  const index = pinned == null ? 0 : Math.min(pinned, queue.length - 1);
  const frame = pinned == null ? queue[0] : queue[index];
  const ok = await present(frame, animate);
  if (pinned == null) queue.shift();
  if (!ok) {
    if (pinned == null && queue.length) {
      await step(false);
      return;
    }
    if (!seenFrame) {
      showMessage("Photos didn't load.");
      markReady();
    }
    return;
  }
  markReady();
  if (pinned == null && queue.length <= 2) fillQueue();
}

function schedule() {
  clearTimeout(timer);
  if (pinned != null || !advance) return;
  const seconds = state?.settings?.intervalSec || 15;
  timer = setTimeout(async () => {
    await step(true);
    schedule();
  }, seconds * 1000);
}

let hideTimer = null;
corner.addEventListener("click", () => {
  setupLink.hidden = false;
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => {
    setupLink.hidden = true;
  }, 10000);
});

async function boot() {
  applyOrientation();
  clock();
  setInterval(clock, 1000);
  const response = await fetch(`/api/state${query}`);
  state = await response.json();
  renderReading(state.reading);
  if (state.needsSetup && pinned == null) {
    location.replace(`/setup${query}`);
    return;
  }
  await step(false);
  schedule();
  setInterval(async () => {
    try {
      const next = await fetch("/api/reading").then((res) => res.json());
      if (state) state.reading = next;
      renderReading(next);
    } catch {
      // Keep the last reading on the glass.
    }
  }, 60 * 1000);
  setInterval(async () => {
    try {
      const next = await fetch(`/api/state${query}`).then((res) => res.json());
      const intervalChanged = next.settings?.intervalSec !== state?.settings?.intervalSec;
      const albumChanged = next.settings?.albumId !== state?.settings?.albumId;
      state = next;
      renderReading(state.reading);
      if (albumChanged && pinned == null) {
        queue = [];
        seed = 1;
        cursor = 0;
        await step(true);
      }
      if (intervalChanged) schedule();
    } catch {
      // Settings stay as they were.
    }
  }, 30 * 1000);
}

let resizeTimer = null;
window.addEventListener("resize", () => {
  applyOrientation();
  renderReading(state?.reading);
  clearTimeout(resizeTimer);
  if (pinned != null) return;
  resizeTimer = setTimeout(async () => {
    queue = [];
    seed = 1;
    cursor = 0;
    clearTimeout(timer);
    await step(false);
    schedule();
  }, 250);
});

boot();
