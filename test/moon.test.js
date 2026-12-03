import assert from "node:assert/strict";
import test from "node:test";
import { moonPhase, phaseLabel } from "../src/moon.js";

test("the reference new moon is a new moon", () => {
  assert.equal(moonPhase(new Date(Date.UTC(2000, 0, 6, 18, 14, 0))), "New moon");
});

test("a phase name is always one of the eight", () => {
  const names = new Set([
    "New moon",
    "Waxing crescent",
    "First quarter",
    "Waxing gibbous",
    "Full moon",
    "Waning gibbous",
    "Last quarter",
    "Waning crescent",
  ]);
  const start = Date.UTC(2026, 0, 1);
  for (let day = 0; day < 60; day += 1) {
    assert.ok(names.has(moonPhase(new Date(start + day * 86400000))));
  }
});

test("a sensor state becomes a label", () => {
  assert.equal(phaseLabel("waning_crescent"), "Waning crescent");
  assert.equal(phaseLabel("unknown"), null);
});
