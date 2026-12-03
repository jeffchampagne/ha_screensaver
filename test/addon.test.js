import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { applyAddonOptions, loadConfig } from "../src/config.js";
import { chooseSunset } from "../src/ha.js";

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
