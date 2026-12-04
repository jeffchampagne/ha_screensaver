import fs from "node:fs";
import path from "node:path";
import { normalizeLayout } from "./board.js";

export const INTERVALS = [10, 15, 30, 60, 300];
export const TRANSITIONS = ["slide-left", "slide-right", "slide-up", "slide-down", "fade", "star", "sparkle"];
export const TRANSITION_SPEEDS = [400, 1000, 1800, 3000];

const INTERVAL_SET = new Set(INTERVALS);
const TRANSITION_SET = new Set(TRANSITIONS);
const SPEED_SET = new Set(TRANSITION_SPEEDS);
const ROLES_KEY = "$roles";
const ROLE_KEYS = ["indoorTemperature", "weather", "sun", "moon"];

export function emptyRoles() {
  return { indoorTemperature: "", weather: "", sun: "", moon: "" };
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

  function persist() {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const temp = `${file}.tmp`;
    fs.writeFileSync(temp, JSON.stringify(saved, null, 2));
    fs.renameSync(temp, file);
  }

  function get(profile) {
    const row = saved[profile] || {};
    const intervalSec = INTERVAL_SET.has(row.intervalSec) ? row.intervalSec : 15;
    return {
      albumId: typeof row.albumId === "string" && row.albumId ? row.albumId : null,
      intervalSec,
      forecast: normalizeForecast(row.forecast),
      transition: TRANSITION_SET.has(row.transition) ? row.transition : "fade",
      transitionMs: SPEED_SET.has(row.transitionMs) ? row.transitionMs : 1000,
      layout: normalizeLayout(row.layout),
    };
  }

  function set(profile, patch) {
    const current = get(profile);
    const next = { ...current };
    if (Object.prototype.hasOwnProperty.call(patch, "albumId")) {
      next.albumId = patch.albumId ? String(patch.albumId) : null;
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
    if (Object.prototype.hasOwnProperty.call(patch, "transition")) {
      if (!TRANSITION_SET.has(patch.transition)) throw new Error("transition");
      next.transition = patch.transition;
    }
    if (Object.prototype.hasOwnProperty.call(patch, "transitionMs")) {
      const speed = Number(patch.transitionMs);
      if (!SPEED_SET.has(speed)) throw new Error("transition");
      next.transitionMs = speed;
    }
    if (Object.prototype.hasOwnProperty.call(patch, "layout")) {
      const layout = normalizeLayout(patch.layout);
      if (!layout) throw new Error("layout");
      next.layout = layout;
    }
    const stored = {
      albumId: next.albumId,
      intervalSec: next.intervalSec,
      forecast: next.forecast,
      transition: next.transition,
      transitionMs: next.transitionMs,
    };
    if (next.layout) stored.layout = next.layout;
    saved[profile] = stored;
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
