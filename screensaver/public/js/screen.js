import { climateIcon, moonIcon, weatherIcon } from "./icons.js";
import { alignInk, baselineOffset, fitClockSize, fitFontSize, PERIOD_SCALE, TEXT_LINE } from "./fit.js";
import { activeLocks, applyLock, captureClockDate, lockGap, lockJoin, lockOrder, nearestEdge, placeClockDate, relateClockDate, repairLock, snapMove, snapResize } from "./locks.js";

const params = new URLSearchParams(location.search);
const tablet = params.get("tablet");
const pinned = params.has("frame") ? Number(params.get("frame")) : null;
const query = tablet ? `?tablet=${encodeURIComponent(tablet)}` : "";
const editing = location.pathname === "/edit";

const stage = document.getElementById("stage");
const board = document.getElementById("board");
const banner = document.getElementById("banner");
const messageEl = document.getElementById("message");
const corner = document.getElementById("corner");
const setupLink = document.getElementById("setup-link");
const editLink = document.getElementById("edit-link");
const options = document.getElementById("options");
const saveState = document.getElementById("save-state");
const addMenu = document.getElementById("add-menu");

if (setupLink) setupLink.href = `/setup${query}`;
if (editLink) editLink.href = `/edit${query}`;
const toSetup = document.getElementById("to-setup");
if (toSetup) toSetup.href = `/setup${query}`;
const done = document.getElementById("done");
if (done) done.href = `/${query}`;

const LABELS = {
  clock: "Clock",
  date: "Date",
  indoor: "Indoor temperature",
  weather: "Weather strip",
  photos: "Photo field",
};

const HELP = {
  clock: "Twelve-hour time matches the tablets. Twenty-four-hour drops AM and PM.",
  date: "The date uses New York time, on its own so it can sit apart from the clock.",
  indoor: "The indoor temperature. The word Indoor can sit with the number.",
  weather: "The current temperature, the forecast, and the line for sunset, moon, wind, and humidity.",
  photos: "Pictures from the album fill this box. Another photo field plays the same album, one slide later.",
};

const PRESET = {
  clock: { w: 0.42, h: 0.12, hour12: true },
  date: { w: 0.5, h: 0.06, style: "long" },
  indoor: { w: 0.28, h: 0.1, label: false },
  weather: { w: 0.92, h: 0.28, facts: true },
  photos: { w: 0.46, h: 0.36, scrim: true },
};

const MIN_W = 0.08;
const MIN_H = 0.04;

let state = null;
let layout = null;
let elements = [];
let fields = [];
let fieldById = new Map();
let customLayout = false;
let forced = editing ? (window.innerHeight >= window.innerWidth ? "portrait" : "landscape") : null;
let selectedId = null;
let generation = 0;
let failed = new Set();
let saveChain = Promise.resolve();

function orientation() {
  if (forced) return forced;
  return window.innerHeight >= window.innerWidth ? "portrait" : "landscape";
}

function applyTypeScale() {
  const width = stage.clientWidth || window.innerWidth;
  const portrait = orientation() === "portrait";
  const px = (fraction) => `${(fraction / 100) * width}px`;
  const values = portrait
    ? { time: 15.6, indoor: 12.4, date: 3.55, now: 8.6, feels: 2.55, "day-name": 2.7, "day-icon": 4.4, precip: 2.45, high: 3.15, low: 2.7, fact: 2.35, "fact-label": 1.55 }
    : { time: 5, indoor: 4.5, date: 1.35, now: 3.35, feels: 1.05, "day-name": 1.15, "day-icon": 2.3, precip: 1.05, high: 1.45, low: 1.25, fact: 1.2, "fact-label": 0.78 };
  for (const [name, fraction] of Object.entries(values)) {
    stage.style.setProperty(`--${name}`, px(fraction));
  }
}

function sizeStage() {
  document.body.dataset.shape = orientation();
  if (!editing) {
    stage.style.width = "";
    stage.style.height = "";
    applyTypeScale();
    return;
  }
  const wrap = document.getElementById("stage-wrap");
  const portrait = orientation() === "portrait";
  const aspect = portrait ? 800 / 1340 : 2000 / 1200;
  const maxW = wrap.clientWidth;
  const maxH = wrap.clientHeight;
  if (maxW < 20 || maxH < 20) return;
  let width = maxW;
  let height = width / aspect;
  if (height > maxH) {
    height = maxH;
    width = height * aspect;
  }
  stage.style.width = `${Math.floor(width)}px`;
  stage.style.height = `${Math.floor(height)}px`;
  applyTypeScale();
}

function applyOrientation() {
  document.documentElement.dataset.orientation = orientation();
  if (layout) elements = layout[orientation()];
  sizeStage();
  document.getElementById("orient-portrait")?.classList.toggle("selected", orientation() === "portrait");
  document.getElementById("orient-landscape")?.classList.toggle("selected", orientation() === "landscape");
}

function forecastCount() {
  if (!state) return orientation() === "portrait" ? 4 : 5;
  const lengths = state.forecastLengths || {};
  return orientation() === "portrait" ? lengths.portrait || 4 : lengths.landscape || 5;
}

function formatClock(hour12) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    hour: "numeric",
    minute: "2-digit",
    hour12,
  }).formatToParts(new Date());
  const hour = parts.find((part) => part.type === "hour")?.value || "";
  const minute = parts.find((part) => part.type === "minute")?.value || "";
  const period = hour12 ? (parts.find((part) => part.type === "dayPeriod")?.value || "").toUpperCase() : "";
  return { hour, minute, period };
}

function formatDate(style) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    weekday: style === "short" ? "short" : "long",
    month: style === "short" ? "short" : "long",
    day: "numeric",
  }).format(new Date());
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

function baseElement(type) {
  return (state?.defaults?.[orientation()] || []).find((item) => item.type === type) || null;
}

function scaleWidget(widget, element) {
  if (element.type === "clock") {
    fitClock(widget, element);
    return;
  }
  if (element.type === "date" || element.type === "indoor") {
    fitLine(widget, element);
    return;
  }
  const base = baseElement(element.type);
  const scale = base ? Math.max(0.35, Math.min(element.w / base.w, element.h / base.h)) : 1;
  if (element.type === "weather") {
    const wrap = widget.querySelector(".weather-wrap");
    if (!wrap) return;
    wrap.style.transform = "";
    const needed = wrap.scrollHeight || widget.clientHeight;
    const limit = widget.clientHeight || needed;
    let next = scale;
    if (needed * next > limit + 1) next = Math.max(0.45, limit / needed);
    wrap.style.transformOrigin = "bottom left";
    wrap.style.transform = Math.abs(next - 1) < 0.03 ? "" : `scale(${next})`;
    return;
  }
}

function fitClock(widget, element) {
  const type = widget.querySelector(".time");
  const hm = widget.querySelector(".hm");
  const period = widget.querySelector(".ampm");
  const boxW = widget.clientWidth;
  const boxH = widget.clientHeight;
  if (!type || !hm || boxW < 2 || boxH < 2) return;
  const saved = { hm: hm.textContent, period: period?.textContent, hidden: period?.hidden };
  hm.textContent = "00:00";
  if (period) {
    period.hidden = element.hour12 === false;
    if (element.hour12 !== false) period.textContent = "AM";
  }
  type.style.maxWidth = "none";
  type.style.width = "max-content";
  type.style.fontSize = "100px";
  const size = fitClockSize(boxW, boxH, type.scrollWidth, type.getBoundingClientRect().height, 100);
  type.style.maxWidth = "";
  type.style.width = "";
  hm.textContent = saved.hm;
  if (period) {
    period.textContent = saved.period;
    period.hidden = saved.hidden;
  }
  type.style.fontSize = size ? `${size}px` : "";
  placeInk(widget, element, hm, type);
}

function fitLine(widget, element) {
  const node = widget.querySelector(element.type === "date" ? ".date" : ".indoor");
  const boxW = widget.clientWidth;
  const boxH = widget.clientHeight;
  if (!node || boxW < 2 || boxH < 2 || !node.textContent) return;
  node.style.width = "max-content";
  node.style.maxWidth = "none";
  node.style.lineHeight = String(TEXT_LINE);
  node.style.fontSize = "100px";
  const size = fitFontSize(boxW, boxH, node.scrollWidth, node.getBoundingClientRect().height, 100);
  node.style.width = "";
  node.style.maxWidth = "";
  node.style.fontSize = size ? `${size}px` : "";
  if (element.type === "indoor" && size) {
    const chip = widget.querySelector(".climate-chip");
    // On a narrow portrait screen the chip stays close to the width of the temperature.
    const chipScale = orientation() === "portrait" ? 0.26 : 0.42;
    if (chip) chip.style.fontSize = `${(size * chipScale).toFixed(2)}px`;
  }
  const mover = element.type === "indoor" ? widget.querySelector(".indoor-stack") : node;
  placeInk(widget, element, node, mover || node);
}

function textInk(node) {
  const style = getComputedStyle(node);
  const fontSize = parseFloat(style.fontSize);
  let lineHeight = parseFloat(style.lineHeight);
  if (!(lineHeight > 0) && node.parentElement) lineHeight = parseFloat(getComputedStyle(node.parentElement).lineHeight);
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx || !(fontSize > 0) || !(lineHeight > 0)) return null;
  ctx.font = style.font;
  const metrics = ctx.measureText(node.textContent || "");
  const ascent = metrics.actualBoundingBoxAscent;
  const descent = metrics.actualBoundingBoxDescent;
  if (!(ascent > 0)) return null;
  const baseline = baselineOffset(fontSize, lineHeight);
  const left = Number.isFinite(metrics.actualBoundingBoxLeft) ? -metrics.actualBoundingBoxLeft : 0;
  // The canvas measures without letter spacing, which would leave right-aligned text short of the edge.
  const spacing = (parseFloat(style.letterSpacing) || 0) * Math.max(0, (node.textContent || "").length - 1);
  const right = Number.isFinite(metrics.actualBoundingBoxRight)
    ? metrics.actualBoundingBoxRight + spacing
    : node.getBoundingClientRect().width;
  return {
    top: baseline - ascent,
    left,
    width: Math.max(1, right - left),
    height: ascent + (Number.isFinite(descent) ? descent : 0),
  };
}

function placeInk(widget, element, textNode, mover) {
  if (!textNode || !mover) return;
  mover.style.transform = "none";
  const ink = textInk(textNode);
  const boxW = widget.clientWidth;
  const boxH = widget.clientHeight;
  if (!ink || boxW < 2 || boxH < 2) return;
  const moverRect = mover.getBoundingClientRect();
  const textRect = textNode.getBoundingClientRect();
  const local = {
    top: textRect.top - moverRect.top + ink.top,
    left: textRect.left - moverRect.left + ink.left,
    width: ink.width,
    height: ink.height,
  };
  const alignX = element.alignX || "left";
  const alignY = element.alignY || (element.type === "weather" ? "bottom" : "top");
  const shift = alignInk(boxW, boxH, local, alignX, alignY);
  mover.style.transform = `translate(${shift.x}px, ${shift.y}px)`;
}

function fillText(widget, element) {
  if (element.type === "clock") {
    const clock = formatClock(element.hour12 !== false);
    widget.querySelector(".hm").textContent = `${clock.hour}:${clock.minute}`;
    const period = widget.querySelector(".ampm");
    period.textContent = clock.period;
    period.hidden = !clock.period;
    period.style.fontSize = `${PERIOD_SCALE}em`;
    const digits = widget.querySelector(".hm");
    if (digits) digits.style.fontSize = "1em";
  }
  if (element.type === "date") {
    widget.querySelector(".date").textContent = formatDate(element.style);
  }
  if (element.type === "indoor") {
    const node = widget.querySelector(".indoor");
    const reading = state?.reading;
    if (reading?.indoor == null) {
      node.hidden = !editing;
      node.textContent = editing ? "Indoor" : "";
    } else {
      node.hidden = false;
      node.textContent = element.label ? `Indoor ${reading.indoor}°` : `${reading.indoor}°`;
    }
    paintClimate(widget, reading?.climate);
  }
}

function paintClimate(widget, activity) {
  const chip = widget.querySelector(".climate-chip");
  if (!chip) return;
  const label = activity === "heating" ? "Heating" : activity === "cooling" ? "Cooling" : "";
  chip.hidden = !label;
  chip.classList.toggle("heating", activity === "heating");
  chip.classList.toggle("cooling", activity === "cooling");
  if (!label) return;
  chip.replaceChildren();
  const icon = document.createElement("span");
  icon.className = "climate-icon";
  icon.innerHTML = climateIcon(activity);
  const text = document.createElement("span");
  text.textContent = label;
  chip.append(icon, text);
}

function fillWeather(widget, element) {
  const wrap = widget.querySelector(".weather-wrap");
  const nowEl = widget.querySelector(".now");
  const daysEl = widget.querySelector(".days");
  const factsEl = widget.querySelector(".facts");
  const reading = state?.reading;
  const days = (reading?.forecast || []).slice(0, forecastCount());
  const hasWeather = Boolean(reading && (reading.now || days.length || reading.sunset || reading.moon));
  wrap.classList.toggle("no-facts", element.facts === false);
  if (!hasWeather) {
    wrap.hidden = !editing;
    if (editing) {
      nowEl.textContent = "Weather";
      daysEl.replaceChildren();
      factsEl.replaceChildren();
    }
    return;
  }
  wrap.hidden = false;
  nowEl.replaceChildren();
  daysEl.replaceChildren();
  factsEl.replaceChildren();
  if (reading.now) {
    const top = document.createElement("div");
    top.className = "now-top";
    if (reading.now.temperature != null) {
      const temp = document.createElement("span");
      temp.className = "now-temp";
      temp.textContent = `${reading.now.temperature}°`;
      top.append(temp);
    }
    const icon = document.createElement("span");
    icon.className = "now-icon";
    icon.innerHTML = weatherIcon(reading.now.condition);
    top.append(icon);
    nowEl.append(top);
    if (reading.now.feelsLike != null) {
      const feels = document.createElement("div");
      feels.className = "now-feels";
      feels.textContent = `Feels like ${reading.now.feelsLike}`;
      nowEl.append(feels);
    }
    if (reading.now.label) {
      const label = document.createElement("div");
      label.className = "now-cond";
      label.textContent = reading.now.label;
      nowEl.append(label);
    }
  }
  for (const day of days) {
    const node = document.createElement("div");
    node.className = "day";
    const name = document.createElement("div");
    name.className = "day-name";
    name.textContent = day.name;
    const icon = document.createElement("div");
    icon.className = "day-icon";
    icon.innerHTML = weatherIcon(day.condition, day.precip);
    node.append(name, icon);
    if (day.precip != null) appendLine(node, "day-precip", `${day.precip}%`);
    if (day.high != null) appendLine(node, "day-high", `${day.high}°`);
    if (day.low != null) appendLine(node, "day-low", `${day.low}°`);
    daysEl.append(node);
  }
  if (element.facts !== false) {
    const facts = [
      ["Sunset", reading.sunset],
      ["Moon", reading.moon],
      ["Wind", reading.now?.wind || null],
      ["Humidity", reading.now?.humidity == null ? null : `${reading.now.humidity}%`],
    ].filter(([, value]) => value);
    for (const [label, value] of facts) {
      const node = document.createElement("div");
      node.className = "fact";
      const key = document.createElement("span");
      key.className = "k";
      key.textContent = label;
      const val = document.createElement("span");
      val.className = "v";
      if (label === "Moon") {
        val.classList.add("with-moon");
        const icon = document.createElement("span");
        icon.className = "moon-icon";
        icon.innerHTML = moonIcon(value);
        const text = document.createElement("span");
        text.textContent = value;
        val.append(icon, text);
      } else {
        val.textContent = value;
      }
      node.append(key, val);
      factsEl.append(node);
    }
  }
}

function appendLine(parent, className, text) {
  const node = document.createElement("div");
  node.className = className;
  node.textContent = text;
  parent.append(node);
}

function paintClocks() {
  for (const widget of board.querySelectorAll(".widget")) {
    const element = elements.find((item) => item.id === widget.dataset.id);
    if (!element || (element.type !== "clock" && element.type !== "date")) continue;
    fillText(widget, element);
  }
}

function paintReadings() {
  if (banner) banner.hidden = !state?.reading?.stale;
  for (const widget of board.querySelectorAll(".widget")) {
    const element = elements.find((item) => item.id === widget.dataset.id);
    if (!element) continue;
    if (element.type === "indoor") fillText(widget, element);
    if (element.type === "weather") fillWeather(widget, element);
    scaleWidget(widget, element);
  }
}

function place(widget, element) {
  widget.style.left = `${element.x * 100}%`;
  widget.style.top = `${element.y * 100}%`;
  widget.style.width = `${element.w * 100}%`;
  widget.style.height = `${element.h * 100}%`;
}

function svgIcon(path) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "16");
  svg.setAttribute("height", "16");
  svg.setAttribute("aria-hidden", "true");
  const shape = document.createElementNS("http://www.w3.org/2000/svg", "path");
  shape.setAttribute("fill", "currentColor");
  shape.setAttribute("d", path);
  svg.append(shape);
  return svg;
}

function renderWidget(element) {
  const widget = document.createElement("div");
  widget.className = "widget";
  widget.dataset.id = element.id;
  widget.dataset.type = element.type;
  place(widget, element);
  const body = document.createElement("div");
  body.className = "widget-body";
  if (element.type === "clock") {
    body.innerHTML = '<div class="time scale-type"><span class="hm">–:–</span><span class="ampm"></span></div>';
  } else if (element.type === "date") {
    body.innerHTML = '<div class="date scale-type"></div>';
  } else if (element.type === "indoor") {
    body.innerHTML = '<div class="indoor-stack"><div class="indoor scale-type"></div><div class="climate-chip" hidden></div></div>';
  } else if (element.type === "weather") {
    body.innerHTML = '<section class="weather-wrap"><div class="forecast-row"><div class="now"></div><div class="days"></div></div><div class="facts"></div></section>';
  } else if (element.type === "photos") {
    const field = document.createElement("div");
    field.className = element.scrim === false ? "photo-field no-scrim" : "photo-field";
    const layerA = document.createElement("div");
    const layerB = document.createElement("div");
    layerA.className = "layer";
    layerB.className = "layer";
    const veil = document.createElement("div");
    veil.className = "veil";
    const scrim = document.createElement("div");
    scrim.className = "scrim";
    field.append(layerA, layerB, veil, scrim);
    body.append(field);
  }
  widget.append(body);
  applyAlign(widget, element);
  if (editing) addChrome(widget, element);
  return widget;
}

function addChrome(widget, element) {
  const label = LABELS[element.type] || "Element";
  const edit = document.createElement("button");
  edit.type = "button";
  edit.className = "icon-btn edit";
  edit.setAttribute("aria-label", `Edit ${label}`);
  edit.append(svgIcon("M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"));
  edit.addEventListener("click", (event) => {
    event.stopPropagation();
    openOptions(element);
  });
  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "icon-btn delete";
  remove.setAttribute("aria-label", `Remove ${label}`);
  remove.append(svgIcon("M6 7h12l-1 14H7L6 7zm3.5-3h5l1 2h-7l1-2zM4 7h16v2H4V7z"));
  remove.addEventListener("click", (event) => {
    event.stopPropagation();
    removeElement(element.id);
  });
  widget.append(edit, remove);
  for (const corner of ["nw", "ne", "sw", "se"]) {
    const handle = document.createElement("button");
    handle.type = "button";
    handle.className = `handle handle-${corner}`;
    handle.dataset.corner = corner;
    handle.setAttribute("aria-label", `Resize ${label}`);
    widget.append(handle);
  }
  widget.addEventListener("pointerdown", (event) => {
    if (event.target.closest(".icon-btn")) return;
    const handle = event.target.closest(".handle");
    event.preventDefault();
    selectedId = element.id;
    highlight();
    const rect = stage.getBoundingClientRect();
    const startX = event.clientX;
    const startY = event.clientY;
    const orig = { x: element.x, y: element.y, w: element.w, h: element.h };
    widget.classList.add("dragging");
    const move = (ev) => {
      if (ev.pointerId !== event.pointerId) return;
      const dx = (ev.clientX - startX) / rect.width;
      const dy = (ev.clientY - startY) / rect.height;
      if (handle) {
        const raw = resized(orig, handle.dataset.corner, dx, dy);
        const others = elements.filter((item) => item !== element);
        Object.assign(element, snapResize(raw, others, handle.dataset.corner));
      }
      else {
        const raw = { x: orig.x + dx, y: orig.y + dy, w: orig.w, h: orig.h };
        const others = elements.filter((item) => item !== element);
        const snapped = snapMove(raw, others);
        element.x = snapped.x;
        element.y = snapped.y;
      }
      place(widget, element);
      scaleWidget(widget, element);
      applyLocks(element.id);
    };
    const up = (ev) => {
      if (ev.pointerId !== event.pointerId) return;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      widget.classList.remove("dragging");
      customLayout = true;
      if (element.lock) {
        const anchor = elements.find((item) => item.id === element.lock.id);
        if (anchor?.type === "clock" && element.type === "date") {
          const box = contentBox(anchor);
          const span = box.bottom - box.top;
          const captured = captureClockDate(anchor.id, element, box.bottom, span > 0.005 ? span : anchor.h);
          if (captured) element.lock = captured;
        } else if (anchor) {
          element.lock.gap = lockGap(element.lock.edge, contentBox(anchor), element);
        }
      }
      applyLocks(element.id);
      if (element.type === "photos") fieldById.get(element.id)?.restart();
      saveLayout();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  });
}

function resized(orig, corner, dx, dy) {
  let x1 = orig.x;
  let x2 = orig.x + orig.w;
  let y1 = orig.y;
  let y2 = orig.y + orig.h;
  if (corner.includes("w")) x1 += dx;
  if (corner.includes("e")) x2 += dx;
  if (corner.includes("n")) y1 += dy;
  if (corner.includes("s")) y2 += dy;
  if (x2 - x1 < MIN_W) {
    if (corner.includes("w")) x1 = x2 - MIN_W;
    else x2 = x1 + MIN_W;
  }
  if (y2 - y1 < MIN_H) {
    if (corner.includes("n")) y1 = y2 - MIN_H;
    else y2 = y1 + MIN_H;
  }
  x1 = Math.max(0, Math.min(x1, 1 - MIN_W));
  x2 = Math.max(x1 + MIN_W, Math.min(1, x2));
  y1 = Math.max(0, Math.min(y1, 1 - MIN_H));
  y2 = Math.max(y1 + MIN_H, Math.min(1, y2));
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

function highlight() {
  for (const widget of board.querySelectorAll(".widget")) {
    widget.classList.toggle("selected", widget.dataset.id === selectedId);
  }
}

function openOptions(element) {
  if (!options) return;
  selectedId = element.id;
  highlight();
  options.hidden = false;
  options.replaceChildren();
  const head = document.createElement("div");
  head.className = "options-head";
  const title = document.createElement("h2");
  title.textContent = LABELS[element.type];
  const close = document.createElement("button");
  close.type = "button";
  close.textContent = "Close";
  close.addEventListener("click", () => {
    options.hidden = true;
  });
  head.append(title, close);
  const help = document.createElement("p");
  help.className = "help";
  help.textContent = HELP[element.type];
  const row = document.createElement("div");
  row.className = "pills";
  if (element.type === "clock") {
    row.append(
      optionButton("12-hour", element.hour12 !== false, () => {
        element.hour12 = true;
        commitOption(element);
      }),
      optionButton("24-hour", element.hour12 === false, () => {
        element.hour12 = false;
        commitOption(element);
      }),
    );
  } else if (element.type === "date") {
    row.append(
      optionButton("Full date", element.style !== "short", () => {
        element.style = "long";
        commitOption(element);
      }),
      optionButton("Short date", element.style === "short", () => {
        element.style = "short";
        commitOption(element);
      }),
    );
  } else if (element.type === "indoor") {
    row.append(
      optionButton("Just the number", element.label !== true, () => {
        element.label = false;
        commitOption(element);
      }),
      optionButton("Show Indoor", element.label === true, () => {
        element.label = true;
        commitOption(element);
      }),
    );
  } else if (element.type === "weather") {
    row.append(
      optionButton("With sunset and wind", element.facts !== false, () => {
        element.facts = true;
        commitOption(element);
      }),
      optionButton("Forecast only", element.facts === false, () => {
        element.facts = false;
        commitOption(element);
      }),
    );
  } else if (element.type === "photos") {
    row.append(
      optionButton("Darken for the type", element.scrim !== false, () => {
        element.scrim = true;
        commitOption(element);
      }),
      optionButton("Leave the photo plain", element.scrim === false, () => {
        element.scrim = false;
        commitOption(element);
      }),
    );
  }
  options.append(head, help, row, alignmentOptions(element), lockOptions(element));
}

function alignmentOptions(element) {
  const wrap = document.createElement("div");
  const help = document.createElement("p");
  help.className = "help";
  help.textContent = "Alignment";
  const horizontal = document.createElement("div");
  horizontal.className = "pills";
  for (const [value, label] of [["left", "Left"], ["center", "Center"], ["right", "Right"]]) {
    horizontal.append(optionButton(label, (element.alignX || "left") === value, () => {
      if (value === "left") delete element.alignX;
      else element.alignX = value;
      commitOption(element);
    }));
  }
  const vertical = document.createElement("div");
  vertical.className = "pills";
  const fallback = element.type === "weather" ? "bottom" : "top";
  for (const [value, label] of [["top", "Top"], ["middle", "Middle"], ["bottom", "Bottom"]]) {
    vertical.append(optionButton(label, (element.alignY || fallback) === value, () => {
      if (value === fallback) delete element.alignY;
      else element.alignY = value;
      commitOption(element);
    }));
  }
  wrap.append(help, horizontal, vertical);
  return wrap;
}

function applyAlign(widget, element) {
  const body = widget.querySelector(".widget-body");
  if (!body) return;
  const x = element.alignX || "left";
  const y = element.alignY || (element.type === "weather" ? "bottom" : "top");
  body.dataset.alignX = x;
  body.dataset.alignY = y;
  if (element.type !== "weather") return;
  const wrap = widget.querySelector(".weather-wrap");
  if (!wrap) return;
  wrap.style.justifyContent = y === "top" ? "flex-start" : y === "middle" ? "center" : "flex-end";
  wrap.style.alignItems = x === "center" ? "center" : x === "right" ? "flex-end" : "";
}

function elementName(element) {
  const same = elements.filter((item) => item.type === element.type);
  const label = LABELS[element.type] || "Element";
  if (same.length < 2) return label;
  return `${label} ${same.indexOf(element) + 1}`;
}

function contentBox(element) {
  const widget = board.querySelector(`[data-id="${CSS.escape(element.id)}"]`);
  const stageRect = stage?.getBoundingClientRect();
  if (!widget || !stageRect || stageRect.width < 1 || stageRect.height < 1) {
    return { left: element.x, top: element.y, right: element.x + element.w, bottom: element.y + element.h };
  }
  const node = widget.querySelector(".scale-type, .weather-wrap") || widget;
  let rect = node.getBoundingClientRect();
  if (rect.width < 1 || rect.height < 1) rect = widget.getBoundingClientRect();
  return {
    left: (rect.left - stageRect.left) / stageRect.width,
    top: (rect.top - stageRect.top) / stageRect.height,
    right: (rect.right - stageRect.left) / stageRect.width,
    bottom: (rect.bottom - stageRect.top) / stageRect.height,
  };
}

function applyLocks(skipId) {
  const byId = new Map(elements.map((element) => [element.id, element]));
  const keep = new Set(activeLocks(elements).map((element) => element.id));
  for (const element of elements) {
    if (element.lock && !keep.has(element.id)) delete element.lock;
  }
  for (const element of lockOrder(elements)) {
    if (!element.lock || element.id === skipId) continue;
    const anchor = byId.get(element.lock.id);
    if (!anchor) {
      delete element.lock;
      continue;
    }
    if (element.type === "date" && anchor.type === "clock") {
      element.lock = relateClockDate(element, anchor);
      const box = contentBox(anchor);
      const span = box.bottom - box.top;
      const placed = placeClockDate(element, box.bottom, span > 0.005 ? span : anchor.h);
      if (!placed) continue;
      element.x = placed.x;
      element.y = placed.y;
      element.w = placed.w;
      element.h = placed.h;
      const widget = board.querySelector(`[data-id="${CSS.escape(element.id)}"]`);
      if (widget) {
        place(widget, element);
        scaleWidget(widget, element);
      }
      continue;
    }
    const box = contentBox(anchor);
    element.lock = repairLock(element.lock, box, element);
    const next = applyLock(element, box);
    element.x = next.x;
    element.y = next.y;
    const widget = board.querySelector(`[data-id="${CSS.escape(element.id)}"]`);
    if (widget) place(widget, element);
  }
  paintLockMarks();
}

const OPPOSITE_EDGE = { bottom: "top", top: "bottom", left: "right", right: "left" };

const LOCK_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7 10V8a5 5 0 0 1 10 0v2h1.2A1.8 1.8 0 0 1 20 11.8v7.4a1.8 1.8 0 0 1-1.8 1.8H5.8A1.8 1.8 0 0 1 4 19.2v-7.4A1.8 1.8 0 0 1 5.8 10H7zm2 0h6V8a3 3 0 0 0-6 0v2z"/></svg>';

function svgLine(from, to) {
  const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
  line.setAttribute("x1", String(from.x * 100));
  line.setAttribute("y1", String(from.y * 100));
  line.setAttribute("x2", String(to.x * 100));
  line.setAttribute("y2", String(to.y * 100));
  return line;
}

function unlockPair(element, anchor) {
  delete element.lock;
  if (anchor?.lock?.id === element.id) delete anchor.lock;
  customLayout = true;
  applyLocks();
  saveLayout();
  if (options && !options.hidden) {
    const selected = elements.find((item) => item.id === selectedId);
    if (selected) openOptions(selected);
  }
}

function paintLockMarks() {
  const byId = new Map(elements.map((item) => [item.id, item]));
  board.querySelectorAll(".lock-link, .lock-join").forEach((node) => node.remove());
  for (const widget of board.querySelectorAll(".widget")) {
    widget.classList.remove("locked");
    delete widget.dataset.lockEdge;
  }
  for (const element of elements) {
    if (!element.lock) continue;
    const anchor = byId.get(element.lock.id);
    if (!anchor) continue;
    const anchorWidget = board.querySelector(`[data-id="${CSS.escape(anchor.id)}"]`);
    const follower = board.querySelector(`[data-id="${CSS.escape(element.id)}"]`);
    if (anchorWidget) {
      anchorWidget.classList.add("locked");
      anchorWidget.dataset.lockEdge = element.lock.edge;
    }
    if (follower) {
      follower.classList.add("locked");
      follower.dataset.lockEdge = OPPOSITE_EDGE[element.lock.edge] || element.lock.edge;
    }
    if (!editing) continue;
    const join = lockJoin(anchor, element);
    if (!join) continue;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.classList.add("lock-link");
    svg.setAttribute("viewBox", "0 0 100 100");
    svg.setAttribute("preserveAspectRatio", "none");
    svg.append(svgLine(join.anchor, join.lock), svgLine(join.lock, join.follower));
    const button = document.createElement("button");
    button.type = "button";
    button.className = "lock-join";
    button.style.left = `${join.lock.x * 100}%`;
    button.style.top = `${join.lock.y * 100}%`;
    button.setAttribute("aria-label", "Unlock");
    button.innerHTML = LOCK_ICON;
    button.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      event.stopPropagation();
    });
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      unlockPair(element, anchor);
    });
    board.append(svg, button);
  }
}

function attachTo(element, anchor) {
  if (anchor.lock?.id === element.id) delete anchor.lock;
  const box = contentBox(anchor);
  const edge = nearestEdge(box, element);
  element.lock = { id: anchor.id, edge, gap: lockGap(edge, box, element) };
  commitOption(element);
}

function lockOptions(element) {
  const wrap = document.createElement("div");
  const help = document.createElement("p");
  help.className = "help";
  help.textContent = "Attach to…";
  const targets = document.createElement("div");
  targets.className = "pills";
  targets.append(optionButton("Not attached", !element.lock, () => {
    delete element.lock;
    commitOption(element);
  }));
  for (const other of elements.filter((item) => item.id !== element.id)) {
    targets.append(optionButton(elementName(other), element.lock?.id === other.id, () => {
      if (element.lock?.id === other.id) return;
      attachTo(element, other);
    }));
  }
  wrap.append(help, targets);
  return wrap;
}

function optionButton(label, pressed, onClick) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "pill";
  if (pressed) button.classList.add("selected");
  button.textContent = label;
  button.addEventListener("click", onClick);
  return button;
}

function commitOption(element) {
  const widget = board.querySelector(`[data-id="${CSS.escape(element.id)}"]`);
  if (!widget) return;
  if (element.type === "photos") {
    widget.querySelector(".photo-field")?.classList.toggle("no-scrim", element.scrim === false);
  } else if (element.type === "weather") {
    fillWeather(widget, element);
  } else {
    fillText(widget, element);
  }
  scaleWidget(widget, element);
  applyAlign(widget, element);
  customLayout = true;
  saveLayout();
  openOptions(element);
}

function removeElement(id) {
  const name = orientation();
  layout[name] = layout[name].filter((item) => item.id !== id);
  for (const item of layout[name]) {
    if (item.lock?.id === id) delete item.lock;
  }
  elements = layout[name];
  if (selectedId === id) {
    selectedId = null;
    if (options) options.hidden = true;
  }
  customLayout = true;
  saveLayout();
  build();
}

function addElement(type) {
  const spec = PRESET[type];
  if (!spec) return;
  const spot = type === "weather"
    ? { x: 0.04, y: Math.max(0, 1 - spec.h - 0.02) }
    : type === "photos"
      ? { x: 0.08, y: 0.22 }
      : type === "indoor"
        ? { x: 0.66, y: 0.08 }
        : { x: 0.08, y: Math.min(0.7, 0.08 + elements.filter((item) => item.type === type).length * 0.06) };
  const element = {
    id: `${type}-${Math.random().toString(36).slice(2, 7)}`,
    type,
    ...spot,
    ...spec,
  };
  elements.push(element);
  selectedId = element.id;
  customLayout = true;
  saveLayout();
  if (addMenu) addMenu.hidden = true;
  build().then(() => openOptions(element));
}

function saveLayout() {
  if (!editing) return;
  customLayout = true;
  const snapshot = structuredClone(layout);
  if (saveState) saveState.textContent = "Saving…";
  saveChain = saveChain
    .then(async () => {
      const response = await fetch(`/api/settings${query}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ layout: snapshot }),
      });
      if (!response.ok) throw new Error("save");
      const body = await response.json();
      if (state) state.settings = { ...state.settings, ...body.settings };
      if (saveState) saveState.textContent = "Saved";
    })
    .catch(() => {
      if (saveState) saveState.textContent = "Not saved";
    });
}

function frameSize(element) {
  let width = Math.max(1, Math.round(element.w * (stage.clientWidth || 1)));
  let height = Math.max(1, Math.round(element.h * (stage.clientHeight || 1)));
  const scale = Math.max(200 / width, 200 / height, 1);
  return {
    width: Math.min(8000, Math.round(width * scale)),
    height: Math.min(8000, Math.round(height * scale)),
  };
}

function coverParam(element) {
  if (!customLayout) return "";
  const regions = [];
  for (const other of elements) {
    if (other === element || other.type === "photos") continue;
    const x1 = Math.max(element.x, other.x);
    const y1 = Math.max(element.y, other.y);
    const x2 = Math.min(element.x + element.w, other.x + other.w);
    const y2 = Math.min(element.y + element.h, other.y + other.h);
    const w = x2 - x1;
    const h = y2 - y1;
    if (w <= 0.01 || h <= 0.01 || element.w <= 0 || element.h <= 0) continue;
    regions.push({
      x: (x1 - element.x) / element.w,
      y: (y1 - element.y) / element.h,
      w: w / element.w,
      h: h / element.h,
    });
  }
  if (!regions.length) return "&cover=none";
  const text = regions
    .map((region) => [region.x, region.y, region.w, region.h].map((number) => number.toFixed(4)).join(","))
    .join(";");
  return `&cover=${encodeURIComponent(text)}`;
}

const SLIDES = {
  "slide-left": { enter: "translateX(100%)", exit: "translateX(-100%)" },
  "slide-right": { enter: "translateX(-100%)", exit: "translateX(100%)" },
  "slide-up": { enter: "translateY(100%)", exit: "translateY(-100%)" },
  "slide-down": { enter: "translateY(-100%)", exit: "translateY(100%)" },
};

function starPolygon(scale) {
  const points = [];
  for (let i = 0; i < 10; i += 1) {
    const radius = (i % 2 === 0 ? 78 : 32) * scale;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    points.push(`${(50 + radius * Math.cos(angle)).toFixed(2)}% ${(50 + radius * Math.sin(angle)).toFixed(2)}%`);
  }
  return `polygon(${points.join(",")})`;
}

function effectNow() {
  const settings = state?.settings || {};
  const raw = Array.isArray(settings.transitions) && settings.transitions.length
    ? settings.transitions
    : [settings.transition];
  const pool = raw
    .map((name) => (name === "sparkle" ? "confetti" : name))
    .filter((name) => Object.hasOwn(SLIDES, name) || name === "fade" || name === "star" || name === "confetti");
  const choices = pool.length ? pool : ["fade"];
  const ms = Number(settings.transitionMs);
  const size = settings.confettiSize;
  return {
    name: choices[Math.floor(Math.random() * choices.length)],
    ms: [400, 1000, 1800, 3000].includes(ms) ? ms : 1000,
    confettiSize: size === "small" || size === "large" ? size : "medium",
  };
}

function resetLayer(layer) {
  delete layer.dataset.fx;
  layer.style.transition = "";
  layer.style.transform = "";
  layer.style.clipPath = "";
  layer.style.background = "";
  layer.querySelector(".shatter")?.remove();
  layer.querySelector(".confetti")?.remove();
}

function shatter(layer, ms, sizeName) {
  const bounds = layer.getBoundingClientRect();
  const width = Math.max(1, bounds.width);
  const height = Math.max(1, bounds.height);
  const count = sizeName === "small" ? 420 : sizeName === "large" ? 70 : 180;
  const cols = Math.max(4, Math.round(Math.sqrt(count * (width / height))));
  const rows = Math.max(3, Math.round(count / cols));
  const tileW = width / cols;
  const tileH = height / rows;
  const burst = document.createElement("div");
  burst.className = "shatter";
  const images = [...layer.querySelectorAll("img")];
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
      if (images.length) {
        for (const image of images) {
          const cell = image.parentElement;
          if (!cell) continue;
          const cellRect = cell.getBoundingClientRect();
          const cellX = cellRect.left - bounds.left;
          const cellY = cellRect.top - bounds.top;
          const overlap = x < cellX + cellRect.width && x + tileW > cellX && y < cellY + cellRect.height && y + tileH > cellY;
          if (!overlap) continue;
          const clone = document.createElement("img");
          clone.alt = "";
          clone.src = image.currentSrc || image.src;
          clone.style.position = "absolute";
          clone.style.width = `${cellRect.width}px`;
          clone.style.height = `${cellRect.height}px`;
          clone.style.left = `${cellX - x}px`;
          clone.style.top = `${cellY - y}px`;
          clone.style.objectFit = image.style.objectFit || "cover";
          clone.style.objectPosition = image.style.objectPosition || "50% 50%";
          tile.append(clone);
        }
      } else if (painted.backgroundImage && painted.backgroundImage !== "none") {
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

// How many times each picture in a grid is replaced before the next slide.
const GRID_ROUNDS = 4;
const SHOWN_LIMIT = 100;

// The outgoing picture moves off its cell. The new one is already in place
// underneath, and the cell clips the motion.
function slideAway(outgoing) {
  const { ms } = effectNow();
  const settings = state?.settings || {};
  const chosen = (settings.transitions || [settings.transition]).filter((name) => Object.hasOwn(SLIDES, name));
  const pool = chosen.length ? chosen : Object.keys(SLIDES);
  const name = pool[Math.floor(Math.random() * pool.length)];
  void outgoing.offsetWidth;
  outgoing.style.transition = `transform ${ms}ms ease`;
  outgoing.style.transform = SLIDES[name].exit;
  setTimeout(() => outgoing.remove(), ms + 80);
}

let effectSerial = 0;

function beginEffect(outgoing, incoming, fx) {
  const token = String(++effectSerial);
  incoming.dataset.fx = token;
  const ms = fx.ms;
  setTimeout(() => {
    if (incoming.dataset.fx !== token) return;
    incoming.style.transition = "none";
    incoming.style.transform = "";
    incoming.style.clipPath = "";
    incoming.querySelector(".confetti")?.remove();
  }, ms + 80);

  incoming.style.transition = "none";
  outgoing.style.transition = "none";
  if (fx.name === "confetti") {
    incoming.classList.add("on");
    outgoing.style.transform = "";
    outgoing.style.clipPath = "";
    const field = incoming.parentElement;
    if (field) field.insertBefore(incoming, outgoing);
    const burst = shatter(outgoing, ms, fx.confettiSize);
    outgoing.style.background = "transparent";
    outgoing.append(burst);
    for (const node of outgoing.children) {
      if (node !== burst) node.style.visibility = "hidden";
    }
    return;
  }
  if (fx.name === "star") {
    incoming.style.clipPath = starPolygon(0);
    incoming.classList.add("on");
  } else if (SLIDES[fx.name]) {
    incoming.style.transform = SLIDES[fx.name].enter;
    incoming.classList.add("on");
  }

  const field = incoming.parentElement;
  const veil = field?.querySelector(".veil");
  if (veil) field.insertBefore(incoming, veil);
  void incoming.offsetWidth;

  if (fx.name === "star") {
    incoming.style.transition = `clip-path ${ms}ms ease-out`;
    incoming.style.clipPath = starPolygon(3);
    return;
  }
  if (SLIDES[fx.name]) {
    incoming.style.transition = `transform ${ms}ms ease`;
    outgoing.style.transition = `transform ${ms}ms ease`;
    incoming.style.transform = "translate(0, 0)";
    outgoing.style.transform = SLIDES[fx.name].exit;
    return;
  }

  incoming.style.transition = `opacity ${ms}ms ease`;
  outgoing.style.transition = `opacity ${ms}ms ease`;
  void incoming.offsetWidth;
  incoming.classList.add("on");
  outgoing.classList.remove("on");
}

function playbackSeed() {
  return Math.floor(Math.random() * 0x7ffffffe) + 1;
}

function createField(element, index, runSeed) {
  const widget = board.querySelector(`[data-id="${CSS.escape(element.id)}"]`);
  const layers = [...widget.querySelectorAll(".layer")];
  let front = layers[0];
  let back = layers[1];
  let queue = [];
  let cursor = index;
  let seed = runSeed || playbackSeed();
  let seen = false;
  let loading = false;
  let alive = true;
  let lastStatus = "ok";
  let result = "ok";
  let playTimer = null;
  let busy = false;
  let slots = [];
  let shown = [];
  let turns = [];

  function cellImage(cell) {
    const image = document.createElement("img");
    image.alt = "";
    image.style.objectFit = cell.fit === "contain" ? "contain" : "cover";
    if (element.alignX || element.alignY) {
      const alignY = element.alignY === "middle" ? "center" : (element.alignY || "center");
      image.style.objectPosition = `${element.alignX || "center"} ${alignY}`;
    } else {
      image.style.objectPosition = `${cell.panX * 100}% ${cell.panY * 100}%`;
    }
    image.src = cell.url;
    return image;
  }

  function remember(ids) {
    shown = [...ids, ...shown.filter((id) => !ids.includes(id))].slice(0, SHOWN_LIMIT);
  }

  // Every picture gets a turn in each round, in a random order. A round does
  // not open with the picture that closed the one before it.
  function dealTurns(count) {
    const order = [];
    for (let round = 0; count > 1 && round < GRID_ROUNDS; round += 1) {
      const pool = Array.from({ length: count }, (_, at) => at);
      while (pool.length) {
        const options = pool.filter((at) => at !== order.at(-1));
        const pick = options[Math.floor(Math.random() * options.length)];
        order.push(pick);
        pool.splice(pool.indexOf(pick), 1);
      }
    }
    return order;
  }

  function paintCells(layer, frame) {
    layer.replaceChildren();
    layer.classList.toggle("multi", frame.cells.length > 1);
    const gap = frame.cells.length > 1 ? 0.003 : 0;
    const images = [];
    for (const cell of frame.cells) {
      const node = document.createElement("div");
      node.className = "cell";
      node.style.left = `${(cell.x + gap) * 100}%`;
      node.style.top = `${(cell.y + gap) * 100}%`;
      node.style.width = `${Math.max(0, cell.w - gap * 2) * 100}%`;
      node.style.height = `${Math.max(0, cell.h - gap * 2) * 100}%`;
      const image = cellImage(cell);
      node.append(image);
      layer.append(node);
      images.push(image);
    }
    return images;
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
    if (!alive) return false;
    if (results.some((ok) => !ok)) {
      frame.cells.forEach((cell, cellIndex) => {
        if (!results[cellIndex]) failed.add(cell.photoId);
      });
      back.replaceChildren();
      return false;
    }
    resetLayer(back);
    back.classList.remove("on");
    if (animate && seen) beginEffect(front, back, effectNow());
    else {
      back.classList.add("on");
      front.classList.remove("on");
      resetLayer(front);
    }
    [front, back] = [back, front];
    seen = true;
    slots = frame.cells.map((cell, at) => ({ cell, photoId: cell.photoId, node: images[at].parentElement }));
    turns = dealTurns(slots.length);
    remember(slots.map((slot) => slot.photoId));
    return true;
  }

  async function fill() {
    if (loading) return;
    loading = true;
    try {
      const size = frameSize(element);
      const skip = [...failed].join(",");
      const count = pinned == null ? 6 : Math.max(6, pinned + 1);
      const url = `/api/frames${query}${query ? "&" : "?"}width=${size.width}&height=${size.height}&seed=${seed}&cursor=${pinned == null ? cursor : 0}&count=${count}${skip ? `&skip=${encodeURIComponent(skip)}` : ""}${coverParam(element)}`;
      const response = await fetch(url);
      if (!response.ok) throw new Error("frames");
      const page = await response.json();
      if (!alive) return;
      seed = page.seed || seed;
      if (pinned == null) cursor = page.cursor || 0;
      if (page.needsSetup && pinned == null && !editing) {
        lastStatus = "setup";
        location.replace(`/setup${query}`);
        return;
      }
      if (page.empty) {
        lastStatus = "empty";
        return;
      }
      if (page.failed || !page.frames?.length) {
        lastStatus = "fail";
        return;
      }
      lastStatus = "ok";
      queue.push(...page.frames);
    } catch {
      lastStatus = "fail";
    } finally {
      loading = false;
    }
  }

  // A grid can already have shown a photo that a waiting slide holds. Another
  // waiting slide goes first when there is one.
  function nextIndex() {
    const recent = new Set(shown.slice(0, 20));
    const at = queue.findIndex((frame) => !frame.cells.some((cell) => recent.has(cell.photoId)));
    return Math.max(0, at);
  }

  // Replaces one picture in the grid. False means nothing fits that cell.
  async function swap(slot) {
    const size = frameSize(element);
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const { x, y, w, h, crop } = slot.cell;
      const search = new URLSearchParams({
        width: size.width,
        height: size.height,
        cell: [x, y, w, h].join(","),
        crop: crop || 0,
        skip: [...failed, ...fields.flatMap((field) => field.visible())].join(","),
        shown: [...new Set([...queue.flatMap((frame) => frame.cells.map((cell) => cell.photoId)), ...shown])].join(","),
      });
      if (tablet) search.set("tablet", tablet);
      const response = await fetch(`/api/cell?${search}${coverParam(element)}`);
      if (!response.ok) throw new Error("cell");
      const page = await response.json();
      if (page.failed) throw new Error("cell");
      if (!alive || !page.cell) return false;
      const image = cellImage(page.cell);
      const [ok] = await waitImages([image]);
      if (!alive) return false;
      if (!ok) {
        failed.add(page.cell.photoId);
        continue;
      }
      await image.decode?.().catch(() => {});
      if (!alive) return false;
      const outgoing = slot.node.querySelector("img");
      slot.node.prepend(image);
      slot.photoId = page.cell.photoId;
      remember([slot.photoId]);
      slideAway(outgoing);
      return true;
    }
    return false;
  }

  // The interval is how long one picture stays up. In a grid the pictures
  // share it, so the changes come sooner and at uneven times.
  function play() {
    if (busy) return;
    clearTimeout(playTimer);
    if (!alive || pinned != null) return;
    const interval = (state?.settings?.intervalSec || 15) * 1000;
    const wait = turns.length
      ? Math.max(effectNow().ms + 1000, (interval / slots.length) * (0.5 + Math.random()))
      : interval;
    playTimer = setTimeout(async () => {
      busy = true;
      try {
        if (turns.length) {
          const slot = slots[turns.shift()];
          if (!(await swap(slot))) turns = turns.filter((at) => slots[at] !== slot);
        } else {
          result = await step(true);
        }
      } catch {
        // The server did not answer. The pictures stay up until the next turn.
      } finally {
        busy = false;
      }
      if (!alive) return;
      showFieldMessage(fields.map((field) => field.result()));
      markReady();
      play();
    }, wait);
  }

  async function start() {
    result = await step(false);
    return result;
  }

  async function step(animate) {
    if (!alive) return "dead";
    if (!queue.length) await fill();
    if (!alive) return "dead";
    if (!queue.length) return seen ? "ok" : lastStatus === "empty" ? "empty" : lastStatus === "setup" ? "setup" : "fail";
    const at = pinned == null ? nextIndex() : Math.min(pinned, queue.length - 1);
    const frame = queue[at];
    const ok = await present(frame, animate);
    if (!alive) return "dead";
    if (pinned == null) queue.splice(at, 1);
    if (!ok) {
      if (pinned == null && queue.length) return step(false);
      return seen ? "ok" : "fail";
    }
    if (pinned == null && queue.length <= 2) fill();
    return "ok";
  }

  function restart() {
    queue = [];
    cursor = index;
    seed = playbackSeed();
    return step(Boolean(seen));
  }

  function destroy() {
    alive = false;
    clearTimeout(playTimer);
  }

  const api = {
    start,
    play,
    restart,
    destroy,
    seen: () => seen,
    result: () => result,
    visible: () => slots.map((slot) => slot.photoId),
  };
  fieldById.set(element.id, api);
  return api;
}

function albumKey(settings) {
  const ids = Array.isArray(settings?.albumIds) ? settings.albumIds : settings?.albumId ? [settings.albumId] : [];
  return ids.join("\n");
}

function showFieldMessage(results) {
  if (results.includes("setup")) return;
  if (!fields.length || fields.some((field) => field.seen())) {
    showMessage("");
    return;
  }
  if (results.includes("empty")) showMessage("No photos in the selected albums.");
  else showMessage("Photos didn't load.");
}

function markReady() {
  const clocks = [...board.querySelectorAll('[data-type="clock"] .hm')];
  const clockOk = clocks.length === 0 || clocks.every((node) => node.textContent && node.textContent !== "–:–");
  const photoOk = fields.length === 0 || fields.some((field) => field.seen()) || !messageEl.hidden;
  if (clockOk && photoOk) document.documentElement.dataset.ready = "1";
}

async function build() {
  const gen = ++generation;
  for (const field of fields) field.destroy();
  fields = [];
  fieldById = new Map();
  board.replaceChildren();
  const seed = playbackSeed();
  let photoIndex = 0;
  for (const element of elements) {
    board.append(renderWidget(element));
    if (element.type === "photos") fields.push(createField(element, photoIndex++, seed));
  }
  paintClocks();
  paintReadings();
  applyLocks();
  highlight();
  const results = await Promise.all(fields.map((field) => field.start()));
  if (gen !== generation) return;
  showFieldMessage(results);
  markReady();
  schedule();
}

function schedule() {
  for (const field of fields) field.play();
}

function wireEditor() {
  if (!editing) return;
  if (saveState) saveState.textContent = customLayout ? "Saved" : "Built-in layout";
  document.getElementById("add")?.addEventListener("click", () => {
    addMenu.hidden = !addMenu.hidden;
  });
  addMenu?.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    addElement(button.dataset.add);
  });
  document.getElementById("orient-portrait")?.addEventListener("click", () => switchShape("portrait"));
  document.getElementById("orient-landscape")?.addEventListener("click", () => switchShape("landscape"));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && options) options.hidden = true;
  });
  document.addEventListener("pointerdown", (event) => {
    if (addMenu && !event.target.closest("#add") && !event.target.closest("#add-menu")) addMenu.hidden = true;
  });
}

function switchShape(name) {
  forced = name;
  selectedId = null;
  if (options) options.hidden = true;
  applyOrientation();
  build();
}

if (corner && setupLink) {
  let hideTimer = null;
  corner.addEventListener("click", () => {
    setupLink.hidden = false;
    if (editLink) editLink.hidden = false;
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      setupLink.hidden = true;
      if (editLink) editLink.hidden = true;
    }, 10000);
  });
}

async function boot() {
  applyOrientation();
  const response = await fetch(`/api/state${query}`);
  state = await response.json();
  layout = structuredClone(state.settings?.layout || state.defaults);
  customLayout = Boolean(state.settings?.layout);
  elements = layout[orientation()];
  if (state.needsSetup && pinned == null && !editing) {
    location.replace(`/setup${query}`);
    return;
  }
  wireEditor();
  await build();
  setInterval(paintClocks, 1000);
  setInterval(async () => {
    try {
      const next = await fetch("/api/reading").then((res) => res.json());
      if (state) state.reading = next;
      paintReadings();
    } catch {
      // Keep the last reading on the glass.
    }
  }, 60 * 1000);
  setInterval(async () => {
    try {
      const next = await fetch(`/api/state${query}`).then((res) => res.json());
      if (editing) {
        const albumChanged = albumKey(next.settings) !== albumKey(state?.settings);
        state.reading = next.reading;
        state.forecastLengths = next.forecastLengths;
        state.settings = { ...state.settings, ...next.settings, layout: state.settings.layout };
        paintReadings();
        if (albumChanged && pinned == null) build();
        return;
      }
      const layoutChanged = JSON.stringify(next.settings?.layout || null) !== JSON.stringify(state?.settings?.layout || null);
      const intervalChanged = next.settings?.intervalSec !== state?.settings?.intervalSec;
      const albumChanged = albumKey(next.settings) !== albumKey(state?.settings);
      state = next;
      layout = structuredClone(state.settings?.layout || state.defaults);
      customLayout = Boolean(state.settings?.layout);
      elements = layout[orientation()];
      paintReadings();
      if ((layoutChanged || albumChanged) && pinned == null) await build();
      else if (intervalChanged) schedule();
    } catch {
      // Settings stay as they were.
    }
  }, 30 * 1000);
}

let resizeTimer = null;
window.addEventListener("resize", () => {
  applyOrientation();
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (!layout || pinned != null) {
      paintReadings();
      return;
    }
    build();
  }, 250);
});

boot();
