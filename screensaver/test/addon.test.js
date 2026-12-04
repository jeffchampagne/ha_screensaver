import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { applyAddonOptions, loadConfig } from "../src/config.js";
import { assetsFromSearch, immichFailure, isEnotfound, photoFromAsset, urlForAddress } from "../src/immich.js";
import { chooseSunset, climateActivity, haFailure, roleChoices } from "../src/ha.js";
import { iconKey, moonIcon, moonPhaseKey, weatherIcon } from "../public/js/icons.js";

const EVENING = new Date("2026-12-03T23:30:00Z");
const TODAY_SETTING = "2026-12-03T21:29:00Z";
const TOMORROW_SETTING = "2026-12-04T21:28:08Z";

test("a sunset learned today stays after the sun entity rolls to tomorrow", () => {
  const learned = chooseSunset({ nextSetting: TODAY_SETTING, now: EVENING, remembered: null });
  assert.match(learned.sunset, /4:29/);
  assert.equal(learned.remembered.day, "2026-12-03");

  const rolled = chooseSunset({
    nextSetting: TOMORROW_SETTING,
    now: EVENING,
    remembered: learned.remembered,
  });
  assert.equal(rolled.sunset, learned.sunset);
  assert.equal(rolled.remembered.label, learned.sunset);
});

test("a cold start after the roll still shows the clock time on the sun entity", () => {
  const cold = chooseSunset({ nextSetting: TOMORROW_SETTING, now: EVENING, remembered: null });
  assert.match(cold.sunset, /4:28/);
  assert.equal(cold.remembered.day, "2026-12-03");
  const again = chooseSunset({
    nextSetting: TOMORROW_SETTING,
    now: EVENING,
    remembered: cold.remembered,
  });
  assert.equal(again.sunset, cold.sunset);
});

test("yesterday's sunset is not kept on a later day", () => {
  const choice = chooseSunset({
    nextSetting: null,
    now: EVENING,
    remembered: { day: "2026-12-02", label: "4:40 PM" },
  });
  assert.equal(choice.sunset, null);
});

test("role lists keep temperature, weather, sun, and moon entities apart", () => {
  const choices = roleChoices([
    { entity_id: "sensor.indoor_temperature", attributes: { device_class: "temperature", friendly_name: "Indoor" } },
    { entity_id: "sensor.humidity", attributes: { device_class: "humidity", friendly_name: "Humidity" } },
    { entity_id: "weather.local", state: "cloudy", attributes: { friendly_name: "Local" } },
    { entity_id: "sun.local", state: "below_horizon", attributes: { friendly_name: "Sun" } },
    { entity_id: "sensor.moon_phase", state: "waning_crescent", attributes: { friendly_name: "Moon phase" } },
    { entity_id: "light.moon_lamp", state: "off", attributes: { friendly_name: "Moon lamp" } },
    { entity_id: "climate.example", state: "heat", attributes: { friendly_name: "Example", hvac_action: "idle" } },
    { entity_id: "sensor.not_climate", state: "heat", attributes: { friendly_name: "Not climate" } },
  ]);
  assert.deepEqual(choices.indoorTemperature.map((row) => row.id), ["sensor.indoor_temperature"]);
  assert.deepEqual(choices.weather.map((row) => row.id), ["weather.local"]);
  assert.deepEqual(choices.sun.map((row) => row.id), ["sun.local"]);
  assert.deepEqual(choices.moon.map((row) => row.id), ["sensor.moon_phase"]);
  assert.deepEqual(choices.climate.map((row) => row.id), ["climate.example"]);
});

test("a high rain chance replaces a cloudy icon, and only heating or cooling shows", () => {
  assert.equal(iconKey("cloudy", 75), "rainy");
  assert.equal(iconKey("cloudy", 80), "lightning-rainy");
  assert.equal(iconKey("cloudy", 45), "cloudy");
  assert.equal(iconKey("rainy", 10), "rainy");
  assert.equal(iconKey("snowy", 90), "snowy");
  assert.equal(iconKey("partlycloudy", 59), "partlycloudy");
  const rain = weatherIcon("cloudy", 75);
  const storm = weatherIcon("cloudy", 80);
  const wind = weatherIcon("windy");
  const cloud = weatherIcon("cloudy");
  assert.match(rain, /weather-rain/);
  assert.match(rain, /class="rain-drop"/);
  assert.match(rain, /fill="#fff"/);
  assert.match(storm, /weather-storm/);
  assert.match(storm, /class="bolt"/);
  assert.equal(storm.includes("rain-drop"), false);
  assert.match(wind, /weather-wind/);
  assert.match(wind, /class="gust"/);
  assert.equal(cloud.includes("weather-rain"), false);
  assert.equal(cloud.includes("weather-storm"), false);
  assert.equal(cloud.includes("weather-wind"), false);
  assert.match(cloud, /fill="#fff"/);
  const phases = [
    "New moon",
    "Waxing crescent",
    "First quarter",
    "Waxing gibbous",
    "Full moon",
    "Waning gibbous",
    "Last quarter",
    "Waning crescent",
  ];
  const drawn = phases.map((phase) => moonIcon(phase));
  assert.equal(new Set(drawn).size, phases.length);
  assert.deepEqual(phases.map((phase) => moonPhaseKey(phase)), [
    "new",
    "waxing-crescent",
    "first-quarter",
    "waxing-gibbous",
    "full",
    "waning-gibbous",
    "last-quarter",
    "waning-crescent",
  ]);
  assert.equal(moonPhaseKey("third_quarter"), "last-quarter");
  for (const icon of drawn) assert.match(icon, /#fff/);
  assert.match(moonIcon("New moon"), /stroke="#fff"/);
  assert.match(moonIcon("Full moon"), /fill="#fff"/);
  assert.equal(climateActivity("heating"), "heating");
  assert.equal(climateActivity("preheating"), "heating");
  assert.equal(climateActivity("cooling"), "cooling");
  for (const action of ["idle", "off", "fan", "fan_only", "fan only", "dry", "drying", "auto", "heat", "cool", "unknown", ""]) {
    assert.equal(climateActivity(action), null);
  }
});

test("blank add-on options keep demo mode", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "addon-"));
  const file = path.join(dir, "options.json");
  fs.writeFileSync(file, JSON.stringify({
    ha_url: "",
    ha_token: "",
    immich_url: "  ",
    immich_key: "",
    port: 8787,
  }));
  process.env.ADDON_OPTIONS = file;
  try {
    const config = loadConfig(dir);
    assert.equal(config.haUrl, "http://127.0.0.1:8123");
    assert.equal(config.haToken, "");
    assert.equal(config.demoHome, true);
    assert.equal(config.demoPhotos, true);
    assert.equal(config.port, 8787);
    assert.equal(config.roles.moon, "");
    assert.equal(config.dataDir, "/data");
  } finally {
    delete process.env.ADDON_OPTIONS;
  }
});

test("add-on panel values replace empty secrets and map the Immich key", () => {
  const config = applyAddonOptions(
    {
      port: 8787,
      immichUrl: "",
      immichApiKey: "",
      haUrl: "",
      haToken: "",
      demoPhotos: true,
      demoHome: true,
    },
    {
      ha_url: "http://homeassistant.local:8123/",
      ha_token: "panel-token",
      immich_url: "http://immich.local:2283/",
      immich_key: "panel-key",
      port: 8790,
    },
  );
  assert.equal(config.haUrl, "http://homeassistant.local:8123");
  assert.equal(config.haToken, "panel-token");
  assert.equal(config.immichUrl, "http://immich.local:2283");
  assert.equal(config.immichApiKey, "panel-key");
  assert.equal(config.port, 8790);
  assert.equal(config.demoHome, false);
  assert.equal(config.demoPhotos, false);
});

test("a Home Assistant failure log keeps the host, status, and error name", () => {
  const denied = new Error("status");
  denied.status = 401;
  assert.equal(
    haFailure("http://127.0.0.1:8123/api/states", denied),
    "Home Assistant request failed host=127.0.0.1 status=401 error=unauthorized",
  );
  const missing = new Error("getaddrinfo");
  missing.code = "ENOTFOUND";
  assert.equal(
    haFailure("http://homeassistant.local:8123/api/states", missing),
    "Home Assistant request failed host=homeassistant.local status=none error=ENOTFOUND",
  );
});

test("album photos keep top-level width when exif is missing", () => {
  const photo = photoFromAsset({ id: "photo-1", width: 4000, height: 3000, type: "IMAGE" });
  assert.deepEqual(photo, { id: "photo-1", width: 4000, height: 3000, faces: [] });
  assert.equal(photoFromAsset({ id: "photo-2", exifInfo: { exifImageWidth: 800, exifImageHeight: 600 } }).width, 800);
  assert.equal(photoFromAsset({ id: "clip", type: "VIDEO", width: 1920, height: 1080 }), null);
  assert.equal(photoFromAsset({ id: "bare" }), null);
  const page = assetsFromSearch({ assets: { items: [{ id: "photo-1" }], nextPage: "2" } });
  assert.deepEqual(page.items.map((item) => item.id), ["photo-1"]);
  assert.equal(page.nextPage, 2);
  assert.equal(assetsFromSearch({ assets: { items: [{ id: "photo-2" }], nextPage: null } }).nextPage, null);
  assert.equal(assetsFromSearch({ assets: [{ id: "photo-3" }] }).items[0].id, "photo-3");
});

test("an Immich failure log keeps the host, status, and error name", () => {
  const refused = new Error("connect");
  refused.cause = { code: "ECONNREFUSED" };
  assert.equal(
    immichFailure("https://immich.example/api/albums", refused),
    "Immich request failed host=immich.example status=none error=ECONNREFUSED",
  );
  const denied = new Error("status 401");
  denied.status = 401;
  const line = immichFailure("http://immich.example:2283/api/albums?key=secret", denied);
  const view = new Error("status");
  view.status = 403;
  view.permission = "asset.view";
  assert.equal(
    immichFailure("http://immich.example/api/assets/photo/thumbnail", view),
    "Immich request failed host=immich.example status=403 error=asset.view",
  );
  assert.equal(line, "Immich request failed host=immich.example status=401 error=unauthorized");
  assert.equal(line.includes("secret"), false);
});

test("an unknown Immich host can be fetched by a MagicDNS address", () => {
  const missing = new Error("getaddrinfo");
  missing.cause = { code: "ENOTFOUND" };
  assert.equal(isEnotfound(missing), true);
  assert.equal(isEnotfound(new Error("status 401")), false);
  assert.equal(
    urlForAddress("http://immich.example:2283/api/albums", "100.75.82.44"),
    "http://100.75.82.44:2283/api/albums",
  );
});
