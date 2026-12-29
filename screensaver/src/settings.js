import fs from "node:fs";
import path from "node:path";
import { LAYOUT_REV, normalizeLayout, upgradeLayout } from "./board.js";

export const INTERVALS = [10, 15, 30, 60, 300];
export const TRANSITIONS = ["slide-left", "slide-right", "slide-up", "slide-down", "fade", "star", "confetti"];
export const TRANSITION_SPEEDS = [400, 1000, 1800, 3000];
export const CONFETTI_SIZES = ["small", "medium", "large"];

const INTERVAL_SET = new Set(INTERVALS);
const TRANSITION_SET = new Set(TRANSITIONS);
const SPEED_SET = new Set(TRANSITION_SPEEDS);
const CONFETTI_SET = new Set(CONFETTI_SIZES);

export function cleanTransitions(value, strict = false) {
  const raw = Array.isArray(value) ? value : [value];
  const picked = [];
  for (const item of raw) {
    if (item == null || item === "") continue;
    const name = item === "sparkle" ? "confetti" : item;
    if (!TRANSITION_SET.has(name)) {
      if (strict) throw new Error("transition");
      continue;
    }
    if (!picked.includes(name)) picked.push(name);
  }
  if (!picked.length) {
    if (strict) throw new Error("transition");
    return ["fade"];
  }
  return picked;
}

export function cleanAlbumIds(value, strict = false) {
  const raw = Array.isArray(value) ? value : value == null || value === "" ? [] : [value];
  const picked = [];
  for (const item of raw) {
    if (item == null || item === "") continue;
    const id = String(item).trim();
    if (!/^[\w-]+$/.test(id) || id.length > 200) {
      if (strict) throw new Error("album");
      continue;
    }
    if (!picked.includes(id)) picked.push(id);
  }
  return picked;
}

export function cleanConfettiSize(value, strict = false) {
  if (CONFETTI_SET.has(value)) return value;
  if (strict && value != null && value !== "") throw new Error("transition");
  return "medium";
}
const ROLES_KEY = "$roles";
const ROLE_KEYS = ["indoorTemperature", "weather", "sun", "moon", "climate"];

export function emptyRoles() {
  return { indoorTemperature: "", weather: "", sun: "", moon: "", climate: "" };
}

export function cleanEntityId(value, strict = false) {
  if (value == null) return "";
  const id = String(value).trim().toLowerCase();
  if (!id) return "";
  if (/^[a-z][a-z0-9_]*\.[a-z0-9_]+$/.test(id) && id.length <= 200) return id;
  if (strict) throw new Error("entity");
  return "";
}

export function normalizeForecast(value) {
  if (value === 4 || value === "4") return 4;
  if (value === 5 || value === "5") return 5;
  return "match";
}

export function forecastLength(forecast, portrait) {
  if (forecast === 4 || forecast === 5) return forecast;
  return portrait ? 4 : 5;
}

export function createSettings(file) {
  let saved = {};
  try {
    saved = JSON.parse(fs.readFileSync(file, "utf8"));
    if (!saved || typeof saved !== "object") saved = {};
  } catch {
    saved = {};
  }
  for (const row of Object.values(saved)) {
    if (!row?.layout || row.layoutRev >= LAYOUT_REV) continue;
    row.layout = upgradeLayout(row.layout);
    row.layoutRev = LAYOUT_REV;
  }

  function persist() {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const temp = `${file}.tmp`;
    fs.writeFileSync(temp, JSON.stringify(saved, null, 2));
    fs.renameSync(temp, file);
  }

  function get(profile) {
    const row = saved[profile] || {};
    const intervalSec = INTERVAL_SET.has(row.intervalSec) ? row.intervalSec : 15;
    const transitions = cleanTransitions(
      Array.isArray(row.transitions) ? row.transitions : [row.transition],
    );
    const albumIds = cleanAlbumIds(Array.isArray(row.albumIds) ? row.albumIds : row.albumId ? [row.albumId] : []);
    return {
      albumId: albumIds[0] || null,
      albumIds,
      intervalSec,
      forecast: normalizeForecast(row.forecast),
      transition: transitions[0],
      transitions,
      transitionMs: SPEED_SET.has(row.transitionMs) ? row.transitionMs : 1000,
      confettiSize: cleanConfettiSize(row.confettiSize),
      layout: normalizeLayout(row.layout),
    };
  }

  function set(profile, patch) {
    const current = get(profile);
    const next = { ...current };
    if (Object.prototype.hasOwnProperty.call(patch, "albumIds")) {
      next.albumIds = cleanAlbumIds(patch.albumIds, true);
      next.albumId = next.albumIds[0] || null;
    } else if (Object.prototype.hasOwnProperty.call(patch, "albumId")) {
      next.albumIds = cleanAlbumIds(patch.albumId ? [patch.albumId] : [], true);
      next.albumId = next.albumIds[0] || null;
    }
    if (Object.prototype.hasOwnProperty.call(patch, "intervalSec")) {
      const interval = Number(patch.intervalSec);
      if (!INTERVAL_SET.has(interval)) {
        throw new Error("interval");
      }
      next.intervalSec = interval;
    }
    if (Object.prototype.hasOwnProperty.call(patch, "forecast")) {
      next.forecast = normalizeForecast(patch.forecast);
    }
    if (Object.prototype.hasOwnProperty.call(patch, "transitions")) {
      next.transitions = cleanTransitions(patch.transitions, true);
      next.transition = next.transitions[0];
    } else if (Object.prototype.hasOwnProperty.call(patch, "transition")) {
      next.transitions = cleanTransitions([patch.transition], true);
      next.transition = next.transitions[0];
    }
    if (Object.prototype.hasOwnProperty.call(patch, "transitionMs")) {
      const speed = Number(patch.transitionMs);
      if (!SPEED_SET.has(speed)) throw new Error("transition");
      next.transitionMs = speed;
    }
    if (Object.prototype.hasOwnProperty.call(patch, "confettiSize")) {
      next.confettiSize = cleanConfettiSize(patch.confettiSize, true);
    }
    if (Object.prototype.hasOwnProperty.call(patch, "layout")) {
      const layout = normalizeLayout(patch.layout);
      if (!layout) throw new Error("layout");
      next.layout = layout;
    }
    const stored = {
      albumId: next.albumIds[0] || null,
      albumIds: next.albumIds,
      intervalSec: next.intervalSec,
      forecast: next.forecast,
      transition: next.transitions[0],
      transitions: next.transitions,
      transitionMs: next.transitionMs,
      confettiSize: next.confettiSize,
    };
    if (next.layout) stored.layout = next.layout;
    saved[profile] = next.layout ? { ...stored, layoutRev: LAYOUT_REV } : stored;
    persist();
    return { ...stored, layout: stored.layout || null };
  }

  function getRoles() {
    if (!Object.prototype.hasOwnProperty.call(saved, ROLES_KEY)) return null;
    const source = saved[ROLES_KEY] && typeof saved[ROLES_KEY] === "object" ? saved[ROLES_KEY] : {};
    const roles = emptyRoles();
    for (const key of ROLE_KEYS) roles[key] = cleanEntityId(source[key]);
    return roles;
  }

  function setRoles(patch) {
    if (!patch || typeof patch !== "object") throw new Error("roles");
    const current = getRoles() || emptyRoles();
    const next = { ...current };
    let seen = false;
    for (const key of ROLE_KEYS) {
      if (!Object.prototype.hasOwnProperty.call(patch, key)) continue;
      next[key] = cleanEntityId(patch[key], true);
      seen = true;
    }
    if (!seen) throw new Error("roles");
    saved[ROLES_KEY] = next;
    persist();
    return { ...next };
  }

  return { get, set, getRoles, setRoles };
}
