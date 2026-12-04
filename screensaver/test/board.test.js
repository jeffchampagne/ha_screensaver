import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { defaultLayout, normalizeLayout } from "../src/board.js";
import { createSettings } from "../src/settings.js";

test("the built-in layout has the screensaver's own elements in both shapes", () => {
  const layout = defaultLayout();
  for (const shape of ["portrait", "landscape"]) {
    const types = layout[shape].map((element) => element.type);
    assert.deepEqual(types, ["photos", "clock", "date", "indoor", "weather"]);
  }
  assert.notEqual(layout.portrait[1].w, layout.landscape[1].w);
  assert.notEqual(layout.portrait[4].h, layout.landscape[4].h);
});

test("unknown elements are dropped and boxes stay on the page", () => {
  const layout = normalizeLayout({
    portrait: [
      { id: "clock", type: "clock", x: 2, y: -1, w: 0.01, h: 3, hour12: false },
      { type: "map", x: 0, y: 0, w: 0.2, h: 0.2 },
      { id: "Bad ID", type: "date", x: 0.1, y: 0.1, w: 0.4, h: 0.05, style: "short" },
    ],
    landscape: [],
  });
  assert.equal(layout.portrait.length, 2);
  assert.equal(layout.landscape.length, 0);
  assert.equal(layout.portrait[0].type, "clock");
  assert.equal(layout.portrait[0].hour12, false);
  assert.equal(layout.portrait[0].x, 0.92);
  assert.equal(layout.portrait[0].w, 0.08);
  assert.ok(layout.portrait[0].h <= 1);
  assert.equal(layout.portrait[1].id, "date-2");
  assert.equal(layout.portrait[1].style, "short");
  assert.equal(normalizeLayout("nope"), null);
});

test("layout is stored with the other settings and survives a new process", () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "screen-")), "settings.json");
  const first = createSettings(file);
  assert.equal(first.get("shared").layout, null);
  const portrait = defaultLayout().portrait.map((element) =>
    element.id === "clock" ? { ...element, x: 0.2, y: 0.2 } : element,
  );
  first.set("shared", {
    layout: { portrait, landscape: defaultLayout().landscape },
  });
  first.set("kitchen", { intervalSec: 30 });
  assert.equal(first.get("kitchen").layout, null);
  assert.equal(first.get("kitchen").intervalSec, 30);
  assert.throws(() => first.set("shared", { layout: "bad" }), /layout/);

  const second = createSettings(file);
  const saved = second.get("shared");
  assert.equal(saved.intervalSec, 15);
  assert.equal(saved.layout.portrait.find((element) => element.id === "clock").x, 0.2);
  assert.equal(saved.layout.landscape.find((element) => element.type === "weather").y, 0.59);
  second.set("shared", { intervalSec: 30 });
  const kept = createSettings(file).get("shared");
  assert.equal(kept.intervalSec, 30);
  assert.equal(kept.layout.portrait.find((element) => element.id === "clock").x, 0.2);
});

test("photo transitions are saved with the slideshow settings", () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "fx-")), "settings.json");
  const first = createSettings(file);
  assert.equal(first.get("shared").transition, "fade");
  assert.equal(first.get("shared").transitionMs, 1000);
  first.set("shared", { transition: "star", transitionMs: 1800 });
  assert.throws(() => first.set("shared", { transition: "spin" }), /transition/);
  assert.throws(() => first.set("shared", { transitionMs: 50 }), /transition/);

  const saved = createSettings(file).get("shared");
  assert.equal(saved.transition, "star");
  assert.equal(saved.transitionMs, 1800);
  assert.equal(saved.intervalSec, 15);
  first.set("kitchen", { transition: "slide-left" });
  assert.equal(createSettings(file).get("kitchen").transition, "slide-left");
  assert.equal(createSettings(file).get("shared").transition, "star");
});

test("entity roles are saved with the server settings and moon starts blank", () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "roles-")), "settings.json");
  const first = createSettings(file);
  assert.equal(first.getRoles(), null);
  first.set("shared", { intervalSec: 60 });
  const saved = first.setRoles({ indoorTemperature: "Sensor.Indoor_Temperature" });
  assert.deepEqual(saved, {
    indoorTemperature: "sensor.indoor_temperature",
    weather: "",
    sun: "",
    moon: "",
  });
  first.setRoles({ weather: "weather.local", sun: "sun.local" });
  assert.throws(() => first.setRoles({ moon: "not an entity" }), /entity/);

  const second = createSettings(file);
  assert.equal(second.get("shared").intervalSec, 60);
  assert.deepEqual(second.getRoles(), {
    indoorTemperature: "sensor.indoor_temperature",
    weather: "weather.local",
    sun: "sun.local",
    moon: "",
  });
});
