import fs from "node:fs";
import path from "node:path";
import { moonPhase, phaseLabel } from "./moon.js";

const NY = "America/New_York";
const COMPASS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];

const LABELS = {
  "clear-night": "Clear",
  clear: "Clear",
  cloudy: "Cloudy",
  exceptional: "Weather",
  fog: "Fog",
  hail: "Hail",
  lightning: "Storm",
  "lightning-rainy": "Storm",
  partlycloudy: "Partly cloudy",
  pouring: "Rain",
  rainy: "Rain",
  snowy: "Snow",
  "snowy-rainy": "Wintry mix",
  sunny: "Sunny",
  windy: "Windy",
  windy_variant: "Windy",
};

export function climateActivity(action) {
  const key = String(action || "").toLowerCase().replace(/[\s_]+/g, "");
  if (key === "heating" || key === "preheating") return "heating";
  if (key === "cooling") return "cooling";
  return null;
}

export function conditionLabel(condition) {
  if (!condition) return null;
  const key = String(condition).toLowerCase();
  if (LABELS[key]) return LABELS[key];
  return key.replace(/[_-]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function compass(bearing) {
  const value = Number(bearing);
  if (!Number.isFinite(value)) return "";
  const index = Math.round((((value % 360) + 360) % 360) / 22.5) % 16;
  return COMPASS[index];
}

export function formatWind(speed, bearing) {
  const value = Number(speed);
  if (!Number.isFinite(value)) return null;
  const direction = compass(bearing);
  return `${Math.round(value)} mph${direction ? ` ${direction}` : ""}`;
}

function nyKey(date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: NY,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function formatClock(date) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: NY,
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function weekday(date) {
  return new Intl.DateTimeFormat("en-US", { timeZone: NY, weekday: "short" }).format(date);
}

function roundOrNull(value) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.round(number) : null;
}

// After sunset, the sun entity's next_setting is tomorrow. Keep the clock time already
// learned for today. If this process never saw it, use the clock time still on
// the entity so the line does not go blank for the rest of the evening.
export function chooseSunset({ nextSetting, now = new Date(), remembered = null }) {
  const today = nyKey(now);
  const kept = remembered && remembered.day === today && remembered.label
    ? { day: today, label: String(remembered.label) }
    : null;
  const when = nextSetting ? new Date(nextSetting) : null;
  const valid = Boolean(when && !Number.isNaN(when.getTime()));
  if (valid && nyKey(when) === today) {
    const label = formatClock(when);
    return { sunset: label, sunsetDay: today, remembered: { day: today, label } };
  }
  if (kept) return { sunset: kept.label, sunsetDay: today, remembered: kept };
  if (valid) {
    const label = formatClock(when);
    return { sunset: label, sunsetDay: today, remembered: { day: today, label } };
  }
  return { sunset: null, sunsetDay: null, remembered: null };
}

const HA_HTTP_NAMES = {
  401: "unauthorized",
  403: "forbidden",
  404: "not-found",
  408: "timeout",
  429: "too-many",
};

export function haFailure(url, error) {
  let host = "unknown";
  try {
    host = new URL(url).hostname || host;
  } catch {
    host = "unknown";
  }
  const status = Number.isInteger(error?.status) ? error.status : "none";
  const code = error?.cause?.code || error?.code;
  let name = "request-failed";
  if (typeof code === "string" && /^[A-Za-z0-9_]+$/.test(code)) name = code;
  else if (error?.name === "AbortError") name = "timeout";
  else if (status !== "none") name = HA_HTTP_NAMES[status] || "http";
  return `Home Assistant request failed host=${host} status=${status} error=${name}`;
}

async function haFetch(config, path, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  const url = `${config.haUrl}${path}`;
  try {
    const response = await fetch(url, {
      method: options.method || "GET",
      body: options.body,
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${config.haToken}`,
        "Content-Type": "application/json",
      },
    });
    if (!response.ok) {
      const error = new Error("status");
      error.status = response.status;
      throw error;
    }
    return await response.json();
  } catch (error) {
    console.error(haFailure(url, error));
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

function forecastRows(payload, entity) {
  const piles = [];
  const service = payload?.service_response;
  if (service && typeof service === "object") {
    if (Array.isArray(service[entity]?.forecast)) piles.push(service[entity].forecast);
    for (const value of Object.values(service)) {
      if (Array.isArray(value?.forecast)) piles.push(value.forecast);
    }
  }
  if (Array.isArray(payload?.[entity]?.forecast)) piles.push(payload[entity].forecast);
  if (Array.isArray(payload?.forecast)) piles.push(payload.forecast);
  return piles.find((rows) => rows.length) || piles[0] || [];
}

function isIndoorTemperature(state) {
  const id = String(state?.entity_id || "");
  if (!id.startsWith("sensor.")) return false;
  const attributes = state.attributes || {};
  const unit = String(attributes.unit_of_measurement || "");
  return attributes.device_class === "temperature" || unit === "°C" || unit === "°F" || unit === "C" || unit === "F";
}

function isMoonEntity(state) {
  const id = String(state?.entity_id || "");
  if (!id.startsWith("sensor.")) return false;
  const attributes = state.attributes || {};
  const blob = `${id} ${attributes.friendly_name || ""}`.toLowerCase();
  return blob.includes("moon");
}

function choice(state) {
  const name = state.attributes?.friendly_name;
  return {
    id: state.entity_id,
    name: typeof name === "string" && name.trim() ? name.trim() : state.entity_id,
  };
}

export function roleChoices(states) {
  const rows = Array.isArray(states) ? states : [];
  const pick = (predicate) => {
    const seen = new Set();
    const out = [];
    for (const state of rows) {
      const id = state?.entity_id;
      if (typeof id !== "string" || seen.has(id) || !predicate(state)) continue;
      seen.add(id);
      out.push(choice(state));
    }
    out.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
    return out;
  };
  return {
    indoorTemperature: pick(isIndoorTemperature),
    weather: pick((state) => String(state.entity_id).startsWith("weather.")),
    sun: pick((state) => String(state.entity_id).startsWith("sun.")),
    moon: pick(isMoonEntity),
    climate: pick((state) => String(state.entity_id).startsWith("climate.")),
  };
}

function readRemembered(dataDir) {
  try {
    const parsed = JSON.parse(fs.readFileSync(path.join(dataDir, "sunset.json"), "utf8"));
    if (!parsed || typeof parsed.day !== "string" || typeof parsed.label !== "string") return null;
    return { day: parsed.day, label: parsed.label };
  } catch {
    return null;
  }
}

export function createHomeAssistant(config) {
  let roles = {
    indoorTemperature: config.roles?.indoorTemperature || "",
    weather: config.roles?.weather || "",
    sun: config.roles?.sun || "",
    moon: config.roles?.moon || "",
    climate: config.roles?.climate || "",
  };
  let indoor = null;
  let climate = null;
  let now = null;
  let forecast = [];
  let sunset = null;
  let sunsetDay = null;
  let remembered = readRemembered(config.dataDir);
  let moon = null;
  let lastOk = null;
  let firstFail = null;
  let failedSinceOk = false;
  let started = false;

  function watching() {
    return Boolean(roles.indoorTemperature || roles.weather || roles.sun || roles.moon || roles.climate);
  }

  function setRoles(next) {
    const previous = roles;
    roles = {
      indoorTemperature: next?.indoorTemperature || "",
      weather: next?.weather || "",
      sun: next?.sun || "",
      moon: next?.moon || "",
      climate: next?.climate || "",
    };
    if (roles.indoorTemperature !== previous.indoorTemperature) indoor = null;
    if (roles.weather !== previous.weather) {
      now = null;
      forecast = [];
    }
    if (roles.sun !== previous.sun) {
      sunset = null;
      sunsetDay = null;
    }
    if (roles.moon !== previous.moon) moon = null;
    if (roles.climate !== previous.climate) climate = null;
    const changed = ["indoorTemperature", "weather", "sun", "moon", "climate"].some((key) => previous[key] !== roles[key]);
    if (changed && started && !config.demoHome) refreshDue("all").catch(() => {});
  }

  async function refreshIndoor() {
    if (!roles.indoorTemperature) return;
    const state = await haFetch(config, `/api/states/${encodeURIComponent(roles.indoorTemperature)}`);
    const value = roundOrNull(state.state);
    if (value == null) return;
    indoor = value;
  }

  async function refreshClimate() {
    if (!roles.climate) return;
    const state = await haFetch(config, `/api/states/${encodeURIComponent(roles.climate)}`);
    climate = climateActivity(state.attributes?.hvac_action);
  }

  async function refreshWeather() {
    if (!roles.weather) return;
    const state = await haFetch(config, `/api/states/${encodeURIComponent(roles.weather)}`);
    const attributes = state.attributes || {};
    now = {
      temperature: roundOrNull(attributes.temperature),
      condition: state.state || "cloudy",
      label: conditionLabel(state.state) || "Weather",
      feelsLike: roundOrNull(attributes.apparent_temperature),
      humidity: roundOrNull(attributes.humidity),
      wind: formatWind(attributes.wind_speed, attributes.wind_bearing),
    };
    try {
      const payload = await haFetch(config, "/api/services/weather/get_forecasts?return_response", {
        method: "POST",
        body: JSON.stringify({ entity_id: roles.weather, type: "daily" }),
      });
      const rows = forecastRows(payload, roles.weather);
      const today = nyKey(new Date());
      forecast = rows.slice(0, 8).map((row, index) => {
        const when = new Date(row.datetime || row.date);
        const key = Number.isNaN(when.getTime()) ? "" : nyKey(when);
        const name = index === 0 && key === today ? "Today" : Number.isNaN(when.getTime()) ? "" : weekday(when);
        return {
          name,
          precip: roundOrNull(row.precipitation_probability),
          high: roundOrNull(row.temperature),
          low: roundOrNull(row.templow),
          condition: row.condition || "cloudy",
        };
      }).filter((row) => row.name);
    } catch {
      // Keep the last forecast. Current conditions still updated.
    }
  }

  function applySunset(nextSetting) {
    const choice = chooseSunset({ nextSetting, now: new Date(), remembered });
    sunset = choice.sunset;
    sunsetDay = choice.sunsetDay;
    const previous = remembered;
    remembered = choice.remembered;
    if (!remembered) return;
    if (previous && previous.day === remembered.day && previous.label === remembered.label) return;
    try {
      fs.mkdirSync(config.dataDir, { recursive: true });
      const file = path.join(config.dataDir, "sunset.json");
      const temp = `${file}.tmp`;
      fs.writeFileSync(temp, JSON.stringify(remembered));
      fs.renameSync(temp, file);
    } catch {
      // The page still keeps the sunset in memory.
    }
  }

  applySunset(null);

  async function refreshSun() {
    if (!roles.sun) return;
    const state = await haFetch(config, `/api/states/${encodeURIComponent(roles.sun)}`);
    const next = state.attributes?.next_setting || state.attributes?.next_dusk || null;
    applySunset(next);
  }

  async function refreshMoon() {
    const state = await haFetch(config, `/api/states/${encodeURIComponent(roles.moon)}`);
    moon = phaseLabel(state.state) || phaseLabel(state.attributes?.phase) || moonPhase(new Date());
  }

  async function refreshDue(kind) {
    const jobs = [];
    if ((kind === "indoor" || kind === "all") && roles.indoorTemperature) jobs.push(refreshIndoor());
    if ((kind === "indoor" || kind === "all") && roles.climate) jobs.push(refreshClimate());
    if (kind === "weather" || kind === "all") {
      if (!roles.moon) moon = moonPhase(new Date());
      if (roles.weather) jobs.push(refreshWeather());
      if (roles.sun) jobs.push(refreshSun());
      if (roles.moon) jobs.push(refreshMoon());
    }
    if (!jobs.length) return;
    const results = await Promise.allSettled(jobs);
    if (results.some((result) => result.status === "fulfilled")) {
      lastOk = Date.now();
      failedSinceOk = results.some((result) => result.status === "rejected");
    }
    if (results.some((result) => result.status === "rejected")) {
      if (!firstFail) firstFail = Date.now();
      if (lastOk) failedSinceOk = true;
    } else {
      firstFail = null;
    }
  }

  async function listRoleChoices() {
    if (config.demoHome) return { demoHome: true, failed: false, entities: null };
    try {
      const states = await haFetch(config, "/api/states");
      return { demoHome: false, failed: false, entities: roleChoices(states) };
    } catch {
      return { demoHome: false, failed: true, entities: null };
    }
  }

  function start() {
    if (started || config.demoHome) return;
    started = true;
    refreshDue("all").catch(() => {});
    setInterval(() => {
      refreshDue("indoor").catch(() => {});
    }, 2 * 60 * 1000);
    setInterval(() => {
      refreshDue("weather").catch(() => {});
    }, 20 * 60 * 1000);
  }

  function snapshot() {
    const nowMs = Date.now();
    const stale =
      watching() &&
      ((lastOk && failedSinceOk && nowMs - lastOk > 15 * 60 * 1000) ||
        (!lastOk && firstFail && nowMs - firstFail > 15 * 60 * 1000));
    return {
      indoor: roles.indoorTemperature ? indoor : null,
      climate: roles.climate ? climate : null,
      now: roles.weather ? now : null,
      forecast: roles.weather ? forecast : [],
      sunset: roles.sun ? sunset : null,
      moon: roles.moon ? moon : moonPhase(new Date()),
      stale: Boolean(stale),
    };
  }

  return { start, snapshot, setRoles, listRoleChoices };
}
