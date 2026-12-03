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
    },
    root,
    dataDir: path.join(root, "data"),
  };
  config.demoPhotos = !(config.immichUrl && config.immichApiKey);
  config.demoHome = !(config.haUrl && config.haToken);
  return config;
}

export function profileFrom(value) {
  const clean = text(value)
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "")
    .slice(0, 32);
  return clean || "shared";
}
