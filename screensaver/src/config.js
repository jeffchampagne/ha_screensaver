import fs from "node:fs";
import path from "node:path";

function text(value) {
  if (value == null) return "";
  return String(value).trim();
}

function fromEnvOrFile(envName, fileValue) {
  const fromEnv = text(process.env[envName]);
  if (fromEnv) return fromEnv;
  return text(fileValue);
}

export function applyAddonOptions(config, options) {
  if (!options || typeof options !== "object") return config;
  const haUrl = text(options.ha_url).replace(/\/+$/, "");
  const haToken = text(options.ha_token);
  const immichUrl = text(options.immich_url).replace(/\/+$/, "");
  const immichKey = text(options.immich_key);
  const port = Number(options.port);
  if (haUrl) config.haUrl = haUrl;
  else if (!config.haUrl) config.haUrl = "http://127.0.0.1:8123";
  if (haToken) config.haToken = haToken;
  if (immichUrl) config.immichUrl = immichUrl;
  if (immichKey) config.immichApiKey = immichKey;
  if (Number.isInteger(port) && port > 0 && port < 65536) config.port = port;
  config.demoPhotos = !(config.immichUrl && config.immichApiKey);
  config.demoHome = !(config.haUrl && config.haToken);
  return config;
}

function readJson(file) {
  let raw;
  try {
    raw = fs.readFileSync(file, "utf8");
  } catch (error) {
    if (error && error.code !== "ENOENT") console.error("Add-on options could not be read");
    return null;
  }
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed;
  } catch {
    console.error("Add-on options could not be read");
    return null;
  }
}

export function loadConfig(root) {
  const filePath = path.join(root, "config.json");
  let file = {};
  if (fs.existsSync(filePath)) {
    try {
      file = JSON.parse(fs.readFileSync(filePath, "utf8"));
    } catch {
      file = {};
    }
  }
  const roles = file.roles || {};
  const config = {
    port: Number(process.env.PORT || file.port || 8787) || 8787,
    immichUrl: fromEnvOrFile("IMMICH_URL", file.immichUrl).replace(/\/+$/, ""),
    immichApiKey: fromEnvOrFile("IMMICH_API_KEY", file.immichApiKey),
    haUrl: fromEnvOrFile("HA_URL", file.haUrl).replace(/\/+$/, ""),
    haToken: fromEnvOrFile("HA_TOKEN", file.haToken),
    roles: {
      indoorTemperature: fromEnvOrFile("HA_INDOOR_TEMPERATURE", roles.indoorTemperature),
      weather: fromEnvOrFile("HA_WEATHER", roles.weather),
      sun: fromEnvOrFile("HA_SUN", roles.sun),
      moon: fromEnvOrFile("HA_MOON", roles.moon),
      climate: fromEnvOrFile("HA_CLIMATE", roles.climate),
    },
    root,
    dataDir: path.join(root, "data"),
  };
  config.demoPhotos = !(config.immichUrl && config.immichApiKey);
  config.demoHome = !(config.haUrl && config.haToken);
  const addon = readJson(process.env.ADDON_OPTIONS || "/data/options.json");
  if (addon) {
    config.dataDir = "/data";
    applyAddonOptions(config, addon);
  }
  return config;
}

export function profileFrom(value) {
  const clean = text(value)
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "")
    .slice(0, 32);
  return clean || "shared";
}
