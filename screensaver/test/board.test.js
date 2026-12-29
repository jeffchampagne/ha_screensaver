import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { defaultLayout, normalizeLayout, upgradeLayout } from "../src/board.js";
import { alignInk, baselineOffset, fitClockSize, fitFontSize, PERIOD_SCALE, TEXT_LINE } from "../public/js/fit.js";
import { activeLocks, applyLock, lockJoin, lockOrder, nearestEdge, placeClockDate, relateClockDate, repairLock, snapMove, snapResize } from "../public/js/locks.js";
import { createSettings } from "../src/settings.js";

test("the built-in layout has the screensaver's own elements in both shapes", () => {
  const layout = defaultLayout();
  for (const shape of ["portrait", "landscape"]) {
    const types = layout[shape].map((element) => element.type);
    assert.deepEqual(types, ["photos", "clock", "date", "indoor", "weather"]);
  }
  assert.notEqual(layout.portrait[1].w, layout.landscape[1].w);
  assert.notEqual(layout.portrait[4].h, layout.landscape[4].h);
  for (const shape of ["portrait", "landscape"]) {
    const date = layout[shape].find((element) => element.type === "date");
    const clock = layout[shape].find((element) => element.type === "clock");
    assert.equal(date.lock.edge, "bottom");
    assert.equal(date.lock.id, "clock");
    assert.equal(Math.round(date.lock.gap * clock.h * 10000) / 10000, 0.015);
    assert.equal(Math.round(date.lock.scale * clock.h * 10000) / 10000, date.h);
    assert.equal(Math.round(date.lock.spread * clock.h * 10000) / 10000, date.w);
    assert.equal(date.y, Math.round((clock.y + clock.h + 0.015) * 10000) / 10000);
    assert.equal(clock.lock, undefined);
    assert.equal(date.alignX, undefined);
    assert.equal(clock.alignY, undefined);
  }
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

test("a date locked to the clock bottom keeps its gap when the clock block moves up", () => {
  const layout = normalizeLayout({
    portrait: [
      { id: "clock", type: "clock", x: 0.042, y: 0.03, w: 0.62, h: 0.11 },
      { id: "date", type: "date", x: 0.042, y: 0.145, w: 0.5, h: 0.045, lock: { id: "clock", edge: "bottom", gap: 0.02 } },
      { id: "indoor", type: "indoor", x: 0.7, y: 0.03, w: 0.25, h: 0.09, lock: { id: "indoor", edge: "left", gap: 0 } },
      { id: "weather", type: "weather", x: 0.02, y: 0.7, w: 0.9, h: 0.24, lock: { id: "gone", edge: "top", gap: 0.01 } },
      { id: "photos", type: "photos", x: 0, y: 0, w: 1, h: 1, lock: { id: "clock", edge: "spin", gap: 0 } },
    ],
    landscape: [],
  });
  const date = layout.portrait.find((element) => element.id === "date");
  assert.deepEqual(date.lock, { id: "clock", edge: "bottom", gap: 0.02 });
  assert.equal(layout.portrait.find((element) => element.id === "indoor").lock, undefined);
  assert.equal(layout.portrait.find((element) => element.id === "weather").lock, undefined);
  assert.equal(layout.portrait.find((element) => element.id === "photos").lock, undefined);
  const clockBox = { left: 0.042, top: 0.03, right: 0.66, bottom: 0.14 };
  assert.equal(nearestEdge(clockBox, date), "bottom");
  const moved = applyLock(date, { left: 0.04, top: 0.02, right: 0.5, bottom: 0.1 });
  assert.equal(moved.y, 0.12);
  assert.equal(moved.x, date.x);
  const order = lockOrder([
    { id: "indoor", lock: { id: "date", edge: "bottom", gap: 0.01 } },
    { id: "date", lock: { id: "clock", edge: "bottom", gap: 0.02 } },
    { id: "clock" },
  ]);
  assert.deepEqual(order.map((element) => element.id), ["date", "indoor"]);
});

test("a shorter clock shrinks the date and the gap by the same ratio", () => {
  const clock = { id: "clock", type: "clock", x: 0.04, y: 0.03, w: 0.6, h: 0.09 };
  const date = {
    id: "date",
    type: "date",
    x: 0.04,
    y: 0.135,
    w: 0.55,
    h: 0.04,
    lock: { id: "clock", edge: "bottom", gap: 0.015 },
  };
  const lock = relateClockDate(date, clock);
  assert.equal(lock.edge, "bottom");
  assert.equal(lock.scale, 0.4444);
  assert.equal(lock.gap, 0.1667);
  assert.equal(lock.spread, 6.1111);
  const full = placeClockDate({ ...date, lock }, clock.y + clock.h, clock.h);
  assert.equal(full.h, 0.04);
  assert.equal(full.w, 0.55);
  assert.equal(full.y, 0.135);
  const half = placeClockDate({ ...date, lock }, 0.06, clock.h / 2);
  assert.equal(half.h, 0.02);
  assert.equal(half.y, 0.0675);
  assert.ok(half.w < date.w);
  const css = fs.readFileSync(new URL("../public/css/screen.css", import.meta.url), "utf8");
  assert.match(css, /data-align-x="right"/);
  assert.match(css, /data-align-y="bottom"/);
});

test("alignment is stored only when it differs from the current look", () => {
  const layout = normalizeLayout({
    portrait: [
      { id: "indoor", type: "indoor", x: 0.6, y: 0.03, w: 0.3, h: 0.12, alignX: "right", alignY: "top" },
      { id: "clock", type: "clock", x: 0.04, y: 0.03, w: 0.4, h: 0.1, alignX: "left", alignY: "top" },
      { id: "date", type: "date", x: 0.04, y: 0.14, w: 0.4, h: 0.04, alignX: "center", alignY: "middle" },
      { id: "weather", type: "weather", x: 0.02, y: 0.7, w: 0.9, h: 0.24, alignX: "nope", alignY: "bottom" },
      { id: "weather-2", type: "weather", x: 0.02, y: 0.4, w: 0.9, h: 0.2, alignY: "top" },
    ],
    landscape: [],
  });
  const indoor = layout.portrait.find((element) => element.id === "indoor");
  const clock = layout.portrait.find((element) => element.id === "clock");
  const date = layout.portrait.find((element) => element.id === "date");
  const weather = layout.portrait.find((element) => element.id === "weather");
  const raised = layout.portrait.find((element) => element.id === "weather-2");
  assert.equal(indoor.alignX, "right");
  assert.equal(indoor.alignY, undefined);
  assert.equal(clock.alignX, undefined);
  assert.equal(clock.alignY, undefined);
  assert.equal(date.alignX, "center");
  assert.equal(date.alignY, "middle");
  assert.equal(weather.alignX, undefined);
  assert.equal(weather.alignY, undefined);
  assert.equal(raised.alignY, "top");
});

test("a mutual clock and date attach keeps the lower one and the side it sits on", () => {
  const clock = {
    id: "clock",
    x: 0.0435,
    y: 0.0363,
    w: 0.3989,
    h: 0.1198,
    lock: { id: "date", edge: "bottom", gap: -0.1452 },
  };
  const date = {
    id: "date",
    x: 0.042,
    y: 0.15,
    w: 0.4,
    h: 0.045,
    lock: { id: "clock", edge: "top", gap: -0.1587 },
  };
  const kept = activeLocks([clock, date]);
  assert.deepEqual(kept.map((element) => element.id), ["date"]);
  const anchor = { left: 0.0435, top: 0.0363, right: 0.4424, bottom: 0.1561 };
  const fixed = repairLock(date.lock, anchor, date);
  assert.equal(fixed.edge, "bottom");
  const raised = applyLock({ ...date, lock: fixed }, { ...anchor, bottom: 0.1 });
  assert.ok(raised.y < date.y);
});

test("a tall clock box fills its height instead of staying small", () => {
  const wideLimit = fitFontSize(200, 400, 280, 84, 100);
  const filled = fitClockSize(200, 400, 280, 84, 100);
  assert.equal(wideLimit, 71.43);
  assert.equal(filled, 476.19);
  assert.ok(filled > wideLimit);
  const css = fs.readFileSync(new URL("../public/css/screen.css", import.meta.url), "utf8");
  assert.match(css, /widget\[data-type="clock"\] \.widget-body \{ overflow: visible; \}/);
  assert.match(css, /locked\[data-lock-edge="bottom"\]/);
  assert.match(css, /locked\[data-lock-edge="top"\]/);
});

test("resizing near another box snaps width or height to match", () => {
  const clock = { x: 0.1, y: 0.1, w: 0.3, h: 0.2 };
  const date = { x: 0.41, y: 0.31, w: 0.5, h: 0.08 };
  const wider = snapResize({ ...clock, w: 0.31 }, [date], "e");
  assert.equal(wider.w, 0.5);
  assert.equal(wider.x, 0.1);
  const taller = snapResize({ ...clock, h: 0.21 }, [date], "s");
  assert.equal(taller.h, 0.08);
  assert.equal(taller.y, 0.1);
  const bottom = snapResize({ ...clock, h: 0.21 }, [date], "se");
  assert.equal(bottom.h, 0.08);
  assert.equal(bottom.y, 0.1);
  const past = snapResize({ ...clock, w: 0.36 }, [date], "e");
  assert.equal(past.w, 0.36);
  const bottomPast = snapResize({ x: 0.1, y: 0.1, w: 0.3, h: 0.4 }, [{ x: 0.8, y: 0.1, w: 0.1, h: 0.5 }], "s");
  assert.equal(bottomPast.h, 0.4);
  assert.equal(bottomPast.y, 0.1);
  const alone = snapResize({ ...clock, w: 0.5 }, [date], "e");
  assert.equal(alone.w, 0.5);
});

test("moving snaps to a nearby edge and can leave it", () => {
  const other = { x: 0.2, y: 0.4, w: 0.3, h: 0.1 };
  const left = snapMove({ x: 0.208, y: 0.1, w: 0.25, h: 0.08 }, [other]);
  assert.equal(left.x, 0.2);
  assert.equal(left.y, 0.1);
  const right = snapMove({ x: 0.19, y: 0.1, w: 0.3, h: 0.08 }, [other]);
  assert.equal(right.x, 0.2);
  const top = snapMove({ x: 0.5, y: 0.392, w: 0.2, h: 0.08 }, [other]);
  assert.equal(top.y, 0.4);
  const bottom = snapMove({ x: 0.5, y: 0.43, w: 0.2, h: 0.06 }, [other]);
  assert.equal(bottom.y, 0.44);
  const past = snapMove({ x: 0.28, y: 0.1, w: 0.25, h: 0.08 }, [other]);
  assert.equal(past.x, 0.28);
  assert.equal(past.y, 0.1);
});

test("the lock sits between attached boxes and the lines grow when they separate", () => {
  const clock = { id: "clock", x: 0.1, y: 0.1, w: 0.4, h: 0.1 };
  const date = { id: "date", x: 0.12, y: 0.24, w: 0.36, h: 0.05, lock: { id: "clock", edge: "bottom", gap: 0.04 } };
  const joined = lockJoin(clock, date);
  assert.equal(joined.anchor.y, 0.2);
  assert.equal(joined.follower.y, 0.24);
  assert.equal(joined.lock.y, 0.22);
  const apart = lockJoin(clock, { ...date, y: 0.5 });
  assert.equal(apart.lock.y, 0.35);
  assert.ok(apart.follower.y - apart.anchor.y > joined.follower.y - joined.anchor.y);
  const css = fs.readFileSync(new URL("../public/css/screen.css", import.meta.url), "utf8");
  assert.match(css, /\.lock-join/);
  assert.match(css, /\.lock-link/);
});

test("the clock font grows until the time block fills its box", () => {
  const wide = fitFontSize(768, 118.8, 280, 84, 100);
  assert.equal(wide, 141.43);
  assert.ok(Math.abs(84 * (wide / 100) - 118.8) < 0.02);
  assert.equal(fitFontSize(200, 400, 280, 84, 100), 71.43);
  assert.equal(fitFontSize(0, 100, 280, 84, 100), null);
});

test("top alignment puts clock digits and indoor digits on the same text top", () => {
  const clockTop = baselineOffset(100, 84) - 72;
  const indoorTop = baselineOffset(100, 132) - 73;
  assert.ok(Math.abs(baselineOffset(100, 132) - 104.84) < 0.05);
  assert.ok(Math.abs(baselineOffset(100, 84) - 80.84) < 0.05);
  const clock = alignInk(500, 84, { top: clockTop, left: 0, width: 240, height: 73 }, "left", "top");
  const indoor = alignInk(280, 160, { top: indoorTop, left: 3, width: 140, height: 74 }, "right", "top");
  assert.ok(Math.abs(clock.y + clockTop) < 0.02);
  assert.ok(Math.abs(indoor.y + indoorTop) < 0.02);
  const middle = alignInk(280, 160, { top: indoorTop, left: 3, width: 140, height: 74 }, "center", "middle");
  assert.ok(Math.abs(middle.y + indoorTop + 37 - 80) < 0.02);
  const bottom = alignInk(280, 160, { top: indoorTop, left: 0, width: 140, height: 74 }, "left", "bottom");
  assert.ok(Math.abs(bottom.y + indoorTop + 74 - 160) < 0.02);
  assert.equal(indoor.x, Math.round((280 - 140 - 3) * 100) / 100);
});

test("the date line box is tall enough for descenders", () => {
  assert.ok(TEXT_LINE >= (2146 + 555) / 2048);
  const clipped = fitFontSize(640, 54, 420, 90, 100);
  const full = fitFontSize(640, 54, 420, TEXT_LINE * 100, 100);
  assert.equal(full, 40.91);
  assert.ok(full < clipped);
  const css = fs.readFileSync(new URL("../public/css/screen.css", import.meta.url), "utf8");
  assert.match(css, /\.widget \.date,\s*\.widget \.indoor\s*\{[^}]*line-height:\s*1\.32/);
});

test("a date line and an indoor line fill their boxes the same way the clock does", () => {
  const date = fitFontSize(640, 54, 420, 90, 100);
  assert.equal(date, 60);
  assert.ok(Math.abs(90 * (date / 100) - 54) < 0.02);
  const indoor = fitFontSize(240, 160, 90, 90, 100);
  assert.equal(indoor, 177.78);
  assert.ok(Math.abs(90 * (indoor / 100) - 160) < 0.02);
  assert.equal(PERIOD_SCALE, 0.5);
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
  assert.equal(saved.layout.landscape.find((element) => element.type === "weather").y, 0.68);
  second.set("shared", { intervalSec: 30 });
  const kept = createSettings(file).get("shared");
  assert.equal(kept.intervalSec, 30);
  assert.equal(kept.layout.portrait.find((element) => element.id === "clock").x, 0.2);
});

test("a layout saved before the upgrade gets a smaller portrait clock and a right-aligned temperature once", () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "rev-")), "settings.json");
  const landscape = defaultLayout().landscape;
  const portrait = [
    { id: "clock", type: "clock", x: 0.04, y: 0.03, w: 0.6, h: 0.12 },
    { id: "date", type: "date", x: 0.05, y: 0.17, w: 0.5, h: 0.04, lock: { id: "clock", edge: "bottom", gap: 0.1667, scale: 0.3333, spread: 4.1667 } },
    { id: "indoor", type: "indoor", x: 0.68, y: 0.03, w: 0.2, h: 0.09, lock: { id: "clock", edge: "right", gap: 0.1 } },
  ];
  fs.writeFileSync(file, JSON.stringify({ shared: { layout: { portrait, landscape } } }));
  const first = createSettings(file);
  const [clock, date, indoor] = first.get("shared").layout.portrait;
  assert.equal(clock.h, 0.102);
  assert.equal(clock.y, 0.03);
  assert.equal(date.y, 0.152);
  assert.ok(Math.abs(date.lock.scale * clock.h - 0.04) < 0.0001);
  assert.ok(Math.abs(date.lock.gap * clock.h - 0.02) < 0.0001);
  assert.ok(Math.abs(date.lock.spread * clock.h - 0.5) < 0.0001);
  assert.equal(indoor.alignX, "right");
  assert.ok(Math.abs(indoor.x + indoor.w - 0.96) < 0.0001);
  assert.equal(indoor.lock, undefined);
  assert.deepEqual(first.get("shared").layout.landscape, normalizeLayout({ portrait: [], landscape }).landscape);

  const edited = first.get("shared").layout;
  delete edited.portrait[2].alignX;
  first.set("shared", { layout: edited });
  const again = createSettings(file).get("shared").layout.portrait;
  assert.equal(again[0].h, 0.102);
  assert.equal(again[2].alignX, undefined);
});

test("the upgrade leaves a temperature alone when it has its own alignment or sits on the left", () => {
  const { portrait } = upgradeLayout({
    portrait: [
      { id: "a", type: "indoor", x: 0.6, y: 0.03, w: 0.3, h: 0.1, alignX: "center" },
      { id: "b", type: "indoor", x: 0.05, y: 0.3, w: 0.3, h: 0.1 },
    ],
  });
  assert.equal(portrait[0].alignX, "center");
  assert.equal(portrait[0].x, 0.6);
  assert.equal(portrait[1].alignX, undefined);
  assert.equal(portrait[1].x, 0.05);
});

test("photo transitions are saved with the slideshow settings", () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "fx-")), "settings.json");
  const first = createSettings(file);
  assert.deepEqual(first.get("shared").transitions, ["fade"]);
  assert.equal(first.get("shared").transition, "fade");
  assert.equal(first.get("shared").transitionMs, 1000);
  assert.equal(first.get("shared").confettiSize, "medium");
  first.set("shared", { transition: "star", transitionMs: 1800 });
  assert.throws(() => first.set("shared", { transition: "spin" }), /transition/);
  assert.throws(() => first.set("shared", { transitionMs: 50 }), /transition/);
  assert.throws(() => first.set("shared", { transitions: [] }), /transition/);
  assert.throws(() => first.set("shared", { confettiSize: "huge" }), /transition/);

  const saved = createSettings(file).get("shared");
  assert.equal(saved.transition, "star");
  assert.deepEqual(saved.transitions, ["star"]);
  assert.equal(saved.transitionMs, 1800);
  assert.equal(saved.intervalSec, 15);
  first.set("shared", { transitions: ["fade", "confetti", "fade"], confettiSize: "large" });
  const mix = createSettings(file).get("shared");
  assert.deepEqual(mix.transitions, ["fade", "confetti"]);
  assert.equal(mix.transition, "fade");
  assert.equal(mix.confettiSize, "large");
  first.set("kitchen", { transition: "slide-left" });
  assert.equal(createSettings(file).get("kitchen").transition, "slide-left");
  assert.deepEqual(createSettings(file).get("shared").transitions, ["fade", "confetti"]);

  const albums = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "albums-")), "settings.json");
  const picked = createSettings(albums);
  assert.deepEqual(picked.get("shared").albumIds, []);
  picked.set("shared", { albumIds: ["album-b", "album-a", "album-b"] });
  assert.deepEqual(createSettings(albums).get("shared").albumIds, ["album-b", "album-a"]);
  assert.equal(createSettings(albums).get("shared").albumId, "album-b");
  picked.set("shared", { albumIds: [] });
  assert.deepEqual(createSettings(albums).get("shared").albumIds, []);
  assert.throws(() => picked.set("shared", { albumIds: ["../secret"] }), /album/);
  const oldAlbum = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "album-old-")), "settings.json");
  fs.writeFileSync(oldAlbum, JSON.stringify({ shared: { albumId: "album-one" } }));
  assert.deepEqual(createSettings(oldAlbum).get("shared").albumIds, ["album-one"]);

  const legacy = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "fx-old-")), "settings.json");
  fs.writeFileSync(legacy, JSON.stringify({ shared: { transition: "sparkle" } }));
  assert.deepEqual(createSettings(legacy).get("shared").transitions, ["confetti"]);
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
    climate: "",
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
    climate: "",
  });
});

test("AM and PM are half the clock digits", () => {
  assert.equal(PERIOD_SCALE, 0.5);
  const css = fs.readFileSync(new URL("../public/css/screen.css", import.meta.url), "utf8");
  assert.match(css, /\.hm\s*\{[^}]*font-size:\s*1em/);
  assert.match(css, /\.ampm\s*\{[^}]*font-size:\s*0\.5em/);
});
