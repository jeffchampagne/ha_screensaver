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

async function haFetch(config, path, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(`${config.haUrl}${path}`, {
      method: options.method || "GET",
      body: options.body,
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${config.haToken}`,
        "Content-Type": "application/json",
      },
    });
    if (!response.ok) {
      throw new Error(`status ${response.status}`);
    }
    return await response.json();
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

export function createHomeAssistant(config) {
  const roles = config.roles;
  let indoor = null;
  let now = null;
  let forecast = [];
  let sunset = null;
  let sunsetDay = null;
  let moon = null;
  let lastOk = null;
  let firstFail = null;
  let failedSinceOk = false;
  let started = false;

  const watched = [roles.indoorTemperature, roles.weather, roles.sun, roles.moon].some(Boolean);

  async function refreshIndoor() {
    if (!roles.indoorTemperature) return;
    const state = await haFetch(config, `/api/states/${encodeURIComponent(roles.indoorTemperature)}`);
    const value = roundOrNull(state.state);
    if (value == null) return;
    indoor = value;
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

  async function refreshSun() {
    if (!roles.sun) return;
    const state = await haFetch(config, `/api/states/${encodeURIComponent(roles.sun)}`);
    const next = state.attributes?.next_setting || state.attributes?.next_dusk;
    if (!next) return;
    const when = new Date(next);
    if (Number.isNaN(when.getTime())) return;
    const today = nyKey(new Date());
    if (nyKey(when) === today) {
      sunset = formatClock(when);
      sunsetDay = today;
      return;
    }
    if (sunsetDay === today) return;
    sunset = null;
  }

  async function refreshMoon() {
    const state = await haFetch(config, `/api/states/${encodeURIComponent(roles.moon)}`);
    moon = phaseLabel(state.state) || phaseLabel(state.attributes?.phase) || moonPhase(new Date());
  }

  async function refreshDue(kind) {
    const jobs = [];
    if ((kind === "indoor" || kind === "all") && roles.indoorTemperature) jobs.push(refreshIndoor());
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

  function start() {
    if (started || config.demoHome || !watched) return;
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
      watched &&
      ((lastOk && failedSinceOk && nowMs - lastOk > 15 * 60 * 1000) ||
        (!lastOk && firstFail && nowMs - firstFail > 15 * 60 * 1000));
    return {
      indoor: roles.indoorTemperature ? indoor : null,
      now: roles.weather ? now : null,
      forecast: roles.weather ? forecast : [],
      sunset: roles.sun ? sunset : null,
      moon: roles.moon ? moon : moonPhase(new Date()),
      stale: Boolean(stale),
    };
  }

  return { start, snapshot };
}
