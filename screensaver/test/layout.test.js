import assert from "node:assert/strict";
import test from "node:test";
import { DEMO_PHOTOS } from "../src/demo.js";
import { cycleFrames } from "../src/frames.js";
import { cropFraction, pickFrame } from "../src/layout.js";

const LANDSCAPE = { width: 1920, height: 1080 };
const PORTRAIT = { width: 768, height: 1366 };

test("crop fraction matches the losses measured on the two tablets", () => {
  const portrait = 768 / 1366;
  const landscape = 1920 / 1080;
  assert.ok(Math.abs(cropFraction(0.75, portrait) - 0.25) < 0.02);
  assert.ok(Math.abs(cropFraction(4 / 3, portrait) - 0.58) < 0.02);
  assert.ok(Math.abs(cropFraction(2, portrait) - 0.72) < 0.03);
  assert.ok(cropFraction(16 / 9, landscape) < 0.01);
  assert.ok(Math.abs(cropFraction(1.5, landscape) - 0.16) < 0.02);
  assert.ok(Math.abs(cropFraction(4 / 3, landscape) - 0.25) < 0.02);
  assert.ok(Math.abs(cropFraction(0.75, landscape) - 0.58) < 0.02);
});

test("portrait photo on a 16:9 screen", () => {
  const frame = pickFrame(
    [
      { id: "p1", width: 3, height: 4 },
      { id: "p2", width: 3, height: 4 },
      { id: "wide", width: 16, height: 9 },
    ],
    LANDSCAPE,
  );

  assert.notEqual(frame.fit, "mat");
  assert.equal(frame.used, 2);
  assert.equal(frame.cells.length, 2);
  assert.equal(frame.cells[0].photoId, "p1");
  assert.equal(frame.cells[1].photoId, "p2");
  assert.equal(frame.cells[0].fit, "cover");
  assert.equal(frame.cells[1].fit, "cover");
  assert.ok(frame.maxCrop <= 0.16, `crop ${frame.maxCrop} should stay under about 15%`);
  assert.ok(frame.maxCrop > 0.08);
  assert.equal(frame.cells[0].x, 0);
  assert.ok(frame.cells[1].x >= 0.49);
  assert.ok(Math.abs(frame.cells[0].y - frame.cells[1].y) < 0.001);
  assert.ok(Math.abs(frame.cells[0].h - 1) < 0.001);
});

test("panorama on a tall screen", () => {
  const frame = pickFrame([{ id: "pano", width: 2000, height: 1000 }], PORTRAIT);

  assert.equal(frame.fit, "mat");
  assert.equal(frame.used, 1);
  assert.equal(frame.cells.length, 1);
  assert.equal(frame.cells[0].photoId, "pano");
  assert.equal(frame.cells[0].fit, "contain");
  assert.equal(frame.cells[0].crop, 0);
  assert.ok(frame.maxCrop === 0);
});

test("near-match single photo fills the screen", () => {
  const frame = pickFrame(
    [
      { id: "close", width: 1700, height: 1000 },
      { id: "other", width: 3, height: 4 },
    ],
    LANDSCAPE,
  );

  assert.equal(frame.fit, "tight");
  assert.equal(frame.used, 1);
  assert.equal(frame.cells.length, 1);
  assert.equal(frame.cells[0].photoId, "close");
  assert.equal(frame.cells[0].fit, "cover");
  assert.ok(frame.maxCrop <= 0.08);
  assert.ok(frame.maxCrop > 0.02);
  assert.equal(frame.cells[0].w, 1);
  assert.equal(frame.cells[0].h, 1);
});

test("face box that would be cut uses a black mat", () => {
  const frame = pickFrame(
    [
      {
        id: "group",
        width: 1920,
        height: 1000,
        faces: [{ x: 0, y: 0.4, w: 1, h: 0.2 }],
      },
    ],
    LANDSCAPE,
  );

  assert.equal(frame.fit, "mat");
  assert.equal(frame.cells[0].fit, "contain");
  assert.equal(frame.cells[0].crop, 0);
  assert.equal(frame.cells[0].photoId, "group");
});

test("the stand-in album produces a single and a multi frame on each tablet", () => {
  for (const screen of [PORTRAIT, LANDSCAPE]) {
    const frames = cycleFrames(DEMO_PHOTOS, screen);
    const single = frames.find((frame) => frame.fit !== "mat" && frame.cells.length === 1 && frame.cells[0].fit === "cover");
    const multi = frames.find((frame) => frame.fit !== "mat" && frame.cells.length >= 2 && frame.cells.every((cell) => cell.fit === "cover"));
    assert.ok(single, "expected a cover single");
    assert.ok(multi, "expected a cover multi");
  }
});

test("a caller can replace the type bands the faces avoid", () => {
  const photo = {
    id: "corner",
    width: 1920,
    height: 1080,
    faces: [{ x: 0.02, y: 0.02, w: 0.1, h: 0.1 }],
  };
  const blocked = pickFrame([photo], LANDSCAPE);
  const open = pickFrame([photo], { ...LANDSCAPE, reserved: [] });
  assert.equal(blocked.fit, "mat");
  assert.notEqual(open.fit, "mat");
  assert.equal(open.cells[0].fit, "cover");
});

test("a face at the edge shifts the crop instead of being cut", () => {
  const frame = pickFrame(
    [
      {
        id: "left-face",
        width: 2000,
        height: 1000,
        faces: [{ x: 0, y: 0.36, w: 0.1, h: 0.12 }],
      },
    ],
    LANDSCAPE,
  );

  assert.equal(frame.fit, "loose");
  assert.equal(frame.cells[0].fit, "cover");
  assert.ok(frame.cells[0].panX < 0.15, `panX ${frame.cells[0].panX} should favor the left edge`);
  assert.ok(frame.maxCrop <= 0.16);
});
