import { cleanLock } from "../public/js/locks.js";

// Dashboard elements the screensaver already draws. A layout is two lists,
// because a portrait tablet and a landscape tablet do not share a frame.
// Missing layout means the built-in lists below.

export const ELEMENT_TYPES = ["clock", "date", "indoor", "weather", "photos"];

const TYPE_SET = new Set(ELEMENT_TYPES);
const MIN_W = 0.08;
const MIN_H = 0.02;
const ALIGN_X = new Set(["left", "center", "right"]);
const ALIGN_Y = new Set(["top", "middle", "bottom"]);

export function defaultLayout() {
  return {
    portrait: [
      box("photos", "photos", 0, 0, 1, 1, { scrim: true }),
      box("clock", "clock", 0.04, 0.03, 0.6, 0.077, { hour12: true }),
      box("date", "date", 0.04, 0.122, 0.55, 0.04, {
        style: "long",
        lock: { id: "clock", edge: "bottom", gap: 0.1948, scale: 0.5195, spread: 7.1429 },
      }),
      // At this height the digits match the clock's.
      box("indoor", "indoor", 0.66, 0.03, 0.3, 0.121, { label: false, alignX: "right" }),
      box("weather", "weather", 0.022, 0.78, 0.956, 0.22, { facts: true }),
    ],
    landscape: [
      box("photos", "photos", 0, 0, 1, 1, { scrim: true }),
      box("clock", "clock", 0.03, 0.03, 0.34, 0.14, { hour12: true }),
      box("date", "date", 0.03, 0.185, 0.32, 0.045, {
        style: "long",
        lock: { id: "clock", edge: "bottom", gap: 0.1071, scale: 0.3214, spread: 2.2857 },
      }),
      box("indoor", "indoor", 0.78, 0.03, 0.19, 0.2, { label: false }),
      box("weather", "weather", 0.022, 0.68, 0.956, 0.32, { facts: true }),
    ],
  };
}

function box(id, type, x, y, w, h, extra) {
  return { id, type, x, y, w, h, ...extra };
}

// Layouts saved before revision 2 had a larger portrait clock, and an indoor
// temperature that started at the left of its box. Settings upgrades each saved
// layout once, so a later choice in the editor is kept.
export const LAYOUT_REV = 2;
const CLOCK_SHRINK = 0.85;
const UNDER_CLOCK = 0.08;

export function upgradeLayout(value) {
  const layout = normalizeLayout(value);
  if (!layout) return null;
  return { ...layout, portrait: upgradePortrait(layout.portrait) };
}

function upgradePortrait(list) {
  const clocks = list.filter((element) => element.type === "clock");
  return list.map((element) => {
    if (element.type === "clock") return { ...element, h: smallerClock(element) };
    if (element.type === "date") return followClock(element, clocks);
    if (element.type === "indoor") return rightAligned(element, clocks[0]);
    return element;
  });
}

function smallerClock(clock) {
  return round(Math.max(MIN_H, clock.h * CLOCK_SHRINK));
}

// The date keeps its size and its distance from the clock.
function followClock(date, clocks) {
  const locked = clocks.find((clock) => clock.id === date.lock?.id);
  const clock = locked || clocks.find((item) => {
    const gap = date.y - (item.y + item.h);
    return gap > -0.02 && gap < UNDER_CLOCK && date.x < item.x + item.w && date.x + date.w > item.x;
  });
  if (!clock) return date;
  const height = smallerClock(clock);
  const next = { ...date };
  if (date.y > clock.y) next.y = round(Math.max(0, date.y - (clock.h - height)));
  if (locked && date.lock.scale > 0) {
    const ratio = clock.h / height;
    next.lock = { ...date.lock, gap: round(date.lock.gap * ratio), scale: round(date.lock.scale * ratio) };
    if (date.lock.spread > 0) next.lock.spread = round(date.lock.spread * ratio);
  }
  return next;
}

// The right margin matches the clock's left margin. A temperature on the left
// half of the screen, or one with its own alignment, stays where it is.
function rightAligned(indoor, clock) {
  if (indoor.alignX || indoor.x + indoor.w / 2 <= 0.5) return indoor;
  const margin = clock && clock.x <= 0.1 ? clock.x : 0.04;
  const next = { ...indoor, x: round(Math.max(0, 1 - margin - indoor.w)), alignX: "right" };
  if (next.lock?.edge === "left" || next.lock?.edge === "right") delete next.lock;
  return next;
}

export function normalizeLayout(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  if (!Object.prototype.hasOwnProperty.call(value, "portrait") && !Object.prototype.hasOwnProperty.call(value, "landscape")) {
    return null;
  }
  return {
    portrait: normalizeList(value.portrait),
    landscape: normalizeList(value.landscape),
  };
}

function normalizeList(list) {
  if (!Array.isArray(list)) return [];
  const used = new Set();
  const out = [];
  for (const raw of list.slice(0, 24)) {
    const element = normalizeElement(raw, out.length);
    if (!element) continue;
    let id = element.id;
    let n = 2;
    while (used.has(id)) {
      id = `${element.type}-${out.length + 1}-${n}`.slice(0, 40);
      n += 1;
    }
    element.id = id;
    used.add(id);
    out.push(element);
  }
  const ids = new Set(out.map((element) => element.id));
  for (const element of out) {
    if (element.lock && !ids.has(element.lock.id)) delete element.lock;
  }
  return out;
}

function normalizeElement(raw, index) {
  if (!raw || typeof raw !== "object" || !TYPE_SET.has(raw.type)) return null;
  const w = span(raw.w, 0.3, MIN_W);
  const h = span(raw.h, 0.12, MIN_H);
  let x = unit(raw.x, 0);
  let y = unit(raw.y, 0);
  if (x + w > 1) x = round(Math.max(0, 1 - w));
  if (y + h > 1) y = round(Math.max(0, 1 - h));
  const id = typeof raw.id === "string" && /^[a-z0-9-]{1,40}$/.test(raw.id) ? raw.id : `${raw.type}-${index + 1}`;
  const element = { id, type: raw.type, x, y, w: round(w), h: round(h) };
  if (raw.type === "clock") element.hour12 = raw.hour12 !== false;
  if (raw.type === "date") element.style = raw.style === "short" ? "short" : "long";
  if (raw.type === "indoor") element.label = raw.label === true;
  if (raw.type === "weather") element.facts = raw.facts !== false;
  if (raw.type === "photos") element.scrim = raw.scrim !== false;
  const lock = cleanLock(raw.lock, element.id);
  if (lock) element.lock = lock;
  const defaultY = raw.type === "weather" ? "bottom" : "top";
  if (ALIGN_X.has(raw.alignX) && raw.alignX !== "left") element.alignX = raw.alignX;
  if (ALIGN_Y.has(raw.alignY) && raw.alignY !== defaultY) element.alignY = raw.alignY;
  return element;
}

function unit(value, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return round(Math.min(1, Math.max(0, number)));
}

function span(value, fallback, min) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return round(Math.min(1, Math.max(min, number)));
}

function round(number) {
  return Math.round(number * 10000) / 10000;
}
