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
      box("clock", "clock", 0.04, 0.03, 0.6, 0.09, { hour12: true }),
      box("date", "date", 0.04, 0.135, 0.55, 0.04, {
        style: "long",
        lock: { id: "clock", edge: "bottom", gap: 0.1667, scale: 0.4444, spread: 6.1111 },
      }),
      box("indoor", "indoor", 0.66, 0.028, 0.3, 0.16, { label: false }),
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
