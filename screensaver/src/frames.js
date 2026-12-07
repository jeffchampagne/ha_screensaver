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

// Uniform index in [0, length). A roll of 1 would land past the last photo.
export function startIndex(length, random = Math.random) {
  const count = Math.floor(Number(length));
  if (!(count > 0)) return 0;
  const roll = Number(typeof random === "function" ? random() : random);
  const unit = Number.isFinite(roll) ? Math.min(Math.max(roll, 0), 0.999999999999) : 0;
  return Math.floor(unit * count);
}

export function rotateAlbum(photos, start) {
  const list = Array.isArray(photos) ? photos.slice() : [];
  const count = list.length;
  if (count < 2) return list;
  const index = ((Math.floor(Number(start)) % count) + count) % count;
  if (!index) return list;
  return list.slice(index).concat(list.slice(0, index));
}

// A new seed shuffles the album, then picks a start in that order.
// The same seed repeats the same shuffle, so later pages keep walking it.
export function pageFrames({ photos, screen, seed = 1, cursor = 0, count = 10, random } = {}) {
  const list = Array.isArray(photos) ? photos : [];
  const roll = typeof random === "function" ? random : mulberry32(seed);
  const shuffled = shuffle(list, roll);
  const start = startIndex(shuffled.length, roll);
  const order = rotateAlbum(shuffled, start);
  const all = cycleFrames(order, screen);
  if (!all.length) {
    return { seed, start, cursor: 0, total: 0, frames: [], wrapped: false };
  }
  let position = Math.max(0, Number(cursor) || 0);
  let wrapped = false;
  if (position >= all.length) {
    position = 0;
    wrapped = true;
  }
  const slice = all.slice(position, position + count).map((frame, offset) => ({
    ...frame,
    id: `${seed}-${position + offset}`,
  }));
  return {
    seed,
    start,
    cursor: position + slice.length,
    total: all.length,
    frames: slice,
    wrapped,
  };
}
