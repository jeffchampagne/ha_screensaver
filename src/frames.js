import { pickFrame } from "./layout.js";

export function cycleFrames(photos, screen) {
  const queue = photos.slice();
  const frames = [];
  let guard = 0;
  while (queue.length && guard < 1000) {
    const frame = pickFrame(queue, screen);
    if (!frame.used) break;
    frames.push(frame);
    queue.splice(0, frame.used);
    guard += 1;
  }
  return frames;
}

export function shuffle(items, random) {
  const out = items.slice();
  for (let index = out.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [out[index], out[swap]] = [out[swap], out[index]];
  }
  return out;
}

export function mulberry32(seed) {
  let state = seed >>> 0;
  return function random() {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function pageFrames({ photos, screen, seed = 1, cursor = 0, count = 10, shuffled = false }) {
  const order = shuffled ? shuffle(photos, mulberry32(seed)) : photos.slice();
  const all = cycleFrames(order, screen);
  if (!all.length) {
    return { seed, cursor: 0, total: 0, frames: [], wrapped: false };
  }
  if (cursor >= all.length) {
    if (shuffled) {
      return pageFrames({
        photos,
        screen,
        seed: seed + 1,
        cursor: 0,
        count,
        shuffled,
      });
    }
    cursor = 0;
  }
  const slice = all.slice(cursor, cursor + count).map((frame, offset) => ({
    ...frame,
    id: `${seed}-${cursor + offset}`,
  }));
  return {
    seed,
    cursor: cursor + slice.length,
    total: all.length,
    frames: slice,
    wrapped: cursor === 0 && seed !== 1 && shuffled,
  };
}
