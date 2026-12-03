import fs from "node:fs";
import path from "node:path";
import { normalizeLayout } from "./board.js";

export const INTERVALS = [10, 15, 30, 60, 300];

const INTERVAL_SET = new Set(INTERVALS);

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
    if (Object.prototype.hasOwnProperty.call(patch, "layout")) {
      const layout = normalizeLayout(patch.layout);
      if (!layout) throw new Error("layout");
      next.layout = layout;
    }
    const stored = {
      albumId: next.albumId,
      intervalSec: next.intervalSec,
      forecast: next.forecast,
    };
    if (next.layout) stored.layout = next.layout;
    saved[profile] = stored;
    persist();
    return { ...stored, layout: stored.layout || null };
  }

  return { get, set };
}
