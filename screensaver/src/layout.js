// Picks one composed frame from the front of an album.
//
// A frame is one slide. The timer starts when the frame is up, whether it
// holds one photo or several. Photos are taken from the front of the line.
// A photo that does not fit stays there for the next frame; nothing is skipped.
//
// Arrangements are tried in the order from the design. The first one where
// every photo loses at most about 8% and no face box is cut is kept. Failing
// that, the smallest crop still under about 15% is kept, and only if every
// face box survives. Past that, the photo still fills its cell at a uniform
// scale. A black mat is not used. Faces are kept when a filled cell can do it.
//
// "About 15%" is 16% so a 3:4 portrait in half of a 16:9 screen (15.6%) can
// sit side by side, which is the layout that replaces a cover crop of the
// sides. The 8% line stays exact.

export const TIGHT_CROP = 0.08;
export const LOOSE_CROP = 0.16;

const PAN_STEPS = 21;

export function cropFraction(photoAspect, cellAspect) {
  if (!(photoAspect > 0) || !(cellAspect > 0)) return 1;
  const ratio = photoAspect / cellAspect;
  return 1 - Math.min(ratio, 1 / ratio);
}

export function pickFrame(photos, screen) {
  const list = Array.isArray(photos) ? photos.filter((photo) => photo && photo.width > 0 && photo.height > 0) : [];
  if (!list.length || !(screen?.width > 0) || !(screen?.height > 0)) {
    return { fit: "empty", name: "empty", maxCrop: 0, used: 0, cells: [] };
  }

  const candidates = arrangements(list, screen);
  const tight = candidates.find(
    (candidate) => candidate.maxCrop <= TIGHT_CROP + 1e-9 && candidate.facesOk && candidate.facesClear,
  );
  if (tight) return finish(tight, "tight");

  const loose = candidates
    .filter((candidate) => candidate.maxCrop <= LOOSE_CROP + 1e-9 && candidate.facesOk && candidate.facesClear)
    .sort((a, b) => a.maxCrop - b.maxCrop || a.order - b.order)[0];
  if (loose) return finish(loose, "loose");

  const faceSafe = candidates
    .filter((candidate) => candidate.facesOk && candidate.facesClear)
    .sort((a, b) => a.maxCrop - b.maxCrop || a.order - b.order)[0];
  if (faceSafe) return finish(faceSafe, "fill");

  const faceKept = candidates
    .filter((candidate) => candidate.facesOk)
    .sort((a, b) => a.maxCrop - b.maxCrop || a.order - b.order)[0];
  const closest = faceKept || [...candidates].sort((a, b) => a.maxCrop - b.maxCrop || a.order - b.order)[0];
  return finish(closest, "fill");
}

// Picks one photo for a cell that is already on the screen.
//
// The crop limit is the loose line, or the crop the cell was first shown with
// when that was larger. Faces stay whole. `skip` holds photos that must not be
// used. `shown` lists photos already seen, most recent first. They come back
// only when nothing else fits, longest ago first.
export function pickCell(photos, screen, rect, { crop = 0, skip = [], shown = [] } = {}) {
  if (!(screen?.width > 0) || !(screen?.height > 0) || !(rect?.w > 0) || !(rect?.h > 0)) return null;
  const limit = Math.max(LOOSE_CROP, Number(crop) || 0) + 1e-4;
  const banned = new Set(skip);
  const recency = new Map(shown.map((id, index) => [id, shown.length - index]));
  let best = null;
  for (const photo of Array.isArray(photos) ? photos : []) {
    if (!photo || !(photo.width > 0) || !(photo.height > 0) || banned.has(photo.id)) continue;
    const cell = coverCell(photo, rect, screen);
    if (cell.crop > limit || !cell.facesOk) continue;
    const rank = [recency.get(photo.id) || 0, cell.facesClear ? 0 : 1, cell.crop <= LOOSE_CROP + 1e-9 ? 0 : 1];
    if (!best || before(rank, best.rank)) best = { cell, rank };
  }
  return best ? publicCell(best.cell) : null;
}

function before(a, b) {
  const index = a.findIndex((value, at) => value !== b[at]);
  return index >= 0 && a[index] < b[index];
}

function finish(candidate, fit) {
  return {
    fit,
    name: candidate.name,
    maxCrop: round(candidate.maxCrop),
    used: candidate.used,
    cells: candidate.cells.map(publicCell),
  };
}

function publicCell(cell) {
  return {
    photoId: cell.photoId,
    x: round(cell.x),
    y: round(cell.y),
    w: round(cell.w),
    h: round(cell.h),
    fit: cell.fit,
    panX: round(cell.panX),
    panY: round(cell.panY),
    crop: round(cell.crop),
  };
}

function round(value) {
  return Math.round(value * 10000) / 10000;
}

function arrangements(photos, screen) {
  const portrait = screen.height > screen.width;
  const list = [];
  const add = (candidate) => {
    if (!candidate) return;
    candidate.order = list.length;
    list.push(candidate);
  };

  add(single(photos, screen));
  if (portrait) {
    add(twoEqual(photos, screen, "vertical"));
    add(twoEqual(photos, screen, "horizontal"));
    add(unequal(photos, screen, "vertical"));
    add(unequal(photos, screen, "horizontal"));
  } else {
    add(twoEqual(photos, screen, "horizontal"));
    add(twoEqual(photos, screen, "vertical"));
    add(unequal(photos, screen, "horizontal"));
    add(unequal(photos, screen, "vertical"));
  }
  add(threeEqual(photos, screen, portrait));
  for (const hero of heroPair(photos, screen)) add(hero);
  add(grid(photos, screen));
  return list;
}

function single(photos, screen) {
  return candidate("single", 1, [coverCell(photos[0], full(), screen)]);
}

function twoEqual(photos, screen, axis) {
  if (photos.length < 2) return null;
  const rects =
    axis === "vertical"
      ? [
          { x: 0, y: 0, w: 1, h: 0.5 },
          { x: 0, y: 0.5, w: 1, h: 0.5 },
        ]
      : [
          { x: 0, y: 0, w: 0.5, h: 1 },
          { x: 0.5, y: 0, w: 0.5, h: 1 },
        ];
  return candidate(
    `two-equal-${axis}`,
    2,
    rects.map((rect, index) => coverCell(photos[index], rect, screen)),
  );
}

// The larger cell takes the shape of the next photo. The remainder is offered
// to the photo after that. If matching the photo's shape would make the cell
// the smaller piece, this arrangement does not apply.
function unequal(photos, screen, axis) {
  if (photos.length < 2) return null;
  const aspect = photos[0].width / photos[0].height;
  let primary;
  let remainder;
  if (axis === "vertical") {
    const fraction = screen.width / aspect / screen.height;
    if (!(fraction > 0.5 && fraction < 0.86)) return null;
    primary = { x: 0, y: 0, w: 1, h: fraction };
    remainder = { x: 0, y: fraction, w: 1, h: 1 - fraction };
  } else {
    const fraction = (screen.height * aspect) / screen.width;
    if (!(fraction > 0.5 && fraction < 0.86)) return null;
    primary = { x: 0, y: 0, w: fraction, h: 1 };
    remainder = { x: fraction, y: 0, w: 1 - fraction, h: 1 };
  }
  return candidate(`unequal-${axis}`, 2, [
    coverCell(photos[0], primary, screen),
    coverCell(photos[1], remainder, screen),
  ]);
}

function threeEqual(photos, screen, portrait) {
  if (photos.length < 3) return null;
  const rects = portrait
    ? [0, 1, 2].map((index) => ({ x: 0, y: index / 3, w: 1, h: 1 / 3 }))
    : [0, 1, 2].map((index) => ({ x: index / 3, y: 0, w: 1 / 3, h: 1 }));
  return candidate(
    "three-equal",
    3,
    rects.map((rect, index) => coverCell(photos[index], rect, screen)),
  );
}

// One wide photo plus a pair, then a pair plus one wide photo.
// The wide slot is the widest of the next three, sized to that photo.
function heroPair(photos, screen) {
  if (photos.length < 3) return [];
  const trio = photos.slice(0, 3);
  let heroIndex = 0;
  for (let index = 1; index < trio.length; index += 1) {
    if (trio[index].width / trio[index].height > trio[heroIndex].width / trio[heroIndex].height) {
      heroIndex = index;
    }
  }
  const hero = trio[heroIndex];
  const others = trio.filter((_, index) => index !== heroIndex);
  const heroAspect = hero.width / hero.height;
  const found = [];

  const band = screen.width / heroAspect / screen.height;
  if (band >= 0.28 && band <= 0.7) {
    const rest = 1 - band;
    found.push(
      candidate("wide-then-pair", 3, [
        coverCell(hero, { x: 0, y: 0, w: 1, h: band }, screen),
        coverCell(others[0], { x: 0, y: band, w: 0.5, h: rest }, screen),
        coverCell(others[1], { x: 0.5, y: band, w: 0.5, h: rest }, screen),
      ]),
    );
    found.push(
      candidate("pair-then-wide", 3, [
        coverCell(others[0], { x: 0, y: 0, w: 0.5, h: rest }, screen),
        coverCell(others[1], { x: 0.5, y: 0, w: 0.5, h: rest }, screen),
        coverCell(hero, { x: 0, y: rest, w: 1, h: band }, screen),
      ]),
    );
  }

  const column = (screen.height * heroAspect) / screen.width;
  if (column >= 0.28 && column <= 0.7) {
    const rest = 1 - column;
    found.push(
      candidate("wide-then-pair-column", 3, [
        coverCell(hero, { x: 0, y: 0, w: column, h: 1 }, screen),
        coverCell(others[0], { x: column, y: 0, w: rest, h: 0.5 }, screen),
        coverCell(others[1], { x: column, y: 0.5, w: rest, h: 0.5 }, screen),
      ]),
    );
    found.push(
      candidate("pair-then-wide-column", 3, [
        coverCell(others[0], { x: 0, y: 0, w: rest, h: 0.5 }, screen),
        coverCell(others[1], { x: 0, y: 0.5, w: rest, h: 0.5 }, screen),
        coverCell(hero, { x: rest, y: 0, w: column, h: 1 }, screen),
      ]),
    );
  }

  return found;
}

// A two-by-two on these tablets repeats the screen's shape in every cell,
// which is a poor fit for ordinary photos. Offer it only when four photos
// actually match those cells, and only after the other arrangements.
function grid(photos, screen) {
  if (photos.length < 4) return null;
  const screenAspect = screen.width / screen.height;
  const four = photos.slice(0, 4);
  // Each cell of a 2x2 has the same shape as the screen on these tablets.
  const matches = four.every((photo) => cropFraction(photo.width / photo.height, screenAspect) <= LOOSE_CROP + 1e-9);
  if (!matches) return null;
  const rects = [
    { x: 0, y: 0, w: 0.5, h: 0.5 },
    { x: 0.5, y: 0, w: 0.5, h: 0.5 },
    { x: 0, y: 0.5, w: 0.5, h: 0.5 },
    { x: 0.5, y: 0.5, w: 0.5, h: 0.5 },
  ];
  return candidate(
    "grid",
    4,
    rects.map((rect, index) => coverCell(four[index], rect, screen)),
  );
}

function candidate(name, used, cells) {
  if (!cells || cells.some((cell) => !cell)) return null;
  return {
    name,
    used,
    cells,
    maxCrop: Math.max(...cells.map((cell) => cell.crop)),
    facesOk: cells.every((cell) => cell.facesOk),
    facesClear: cells.every((cell) => cell.facesClear),
  };
}

function full() {
  return { x: 0, y: 0, w: 1, h: 1 };
}

function coverCell(photo, rect, screen) {
  const photoAspect = photo.width / photo.height;
  const cellAspect = (rect.w * screen.width) / (rect.h * screen.height);
  const crop = cropFraction(photoAspect, cellAspect);
  const pan = choosePan(photo, rect, screen, photoAspect, cellAspect);
  return {
    photoId: photo.id,
    x: rect.x,
    y: rect.y,
    w: rect.w,
    h: rect.h,
    fit: "cover",
    panX: pan.panX,
    panY: pan.panY,
    crop,
    facesOk: pan.facesOk,
    facesClear: pan.facesClear,
  };
}

function choosePan(photo, rect, screen, photoAspect, cellAspect) {
  const faces = facesOf(photo);
  if (!faces.length) {
    return { panX: 0.5, panY: 0.5, facesOk: true, facesClear: true };
  }

  const wider = photoAspect > cellAspect + 1e-9;
  const taller = photoAspect < cellAspect - 1e-9;
  const visible = wider ? cellAspect / photoAspect : taller ? photoAspect / cellAspect : 1;
  const slack = 1 - visible;

  if (slack <= 0.001) {
    const placed = scorePan(faces, rect, screen, 0.5, 0.5, wider, taller, visible);
    return { panX: 0.5, panY: 0.5, ...placed };
  }

  let best = null;
  for (let step = 0; step < PAN_STEPS; step += 1) {
    const pan = step / (PAN_STEPS - 1);
    const panX = wider ? pan : 0.5;
    const panY = taller ? pan : 0.5;
    const placed = scorePan(faces, rect, screen, panX, panY, wider, taller, visible);
    if (!placed.facesOk) continue;
    const rank = (placed.facesClear ? 0 : 1) * 10 + Math.abs(pan - 0.5);
    if (!best || rank < best.rank) best = { panX, panY, rank, ...placed };
  }

  if (!best) return { panX: 0.5, panY: 0.5, facesOk: false, facesClear: false };
  return { panX: best.panX, panY: best.panY, facesOk: true, facesClear: best.facesClear };
}

function scorePan(faces, rect, screen, panX, panY, wider, taller, visible) {
  const left = wider ? panX * (1 - visible) : 0;
  const top = taller ? panY * (1 - visible) : 0;
  const windowW = wider ? visible : 1;
  const windowH = taller ? visible : 1;
  const inside = faces.every(
    (face) =>
      face.x >= left - 0.004 &&
      face.y >= top - 0.004 &&
      face.x + face.w <= left + windowW + 0.004 &&
      face.y + face.h <= top + windowH + 0.004,
  );
  if (!inside) return { facesOk: false, facesClear: false };

  const cell = {
    x: rect.x * screen.width,
    y: rect.y * screen.height,
    w: rect.w * screen.width,
    h: rect.h * screen.height,
  };
  const clear = faces.every((face) => {
    const onScreen = {
      x: cell.x + ((face.x - left) / windowW) * cell.w,
      y: cell.y + ((face.y - top) / windowH) * cell.h,
      w: (face.w / windowW) * cell.w,
      h: (face.h / windowH) * cell.h,
    };
    return !hitsType(onScreen, screen);
  });
  return { facesOk: true, facesClear: clear };
}

function hitsType(screenRect, screen) {
  return reservedRegions(screen).some((region) => intersects(screenRect, region));
}

function reservedRegions(screen) {
  if (Array.isArray(screen.reserved)) {
    return screen.reserved
      .filter((region) => region && region.w > 0 && region.h > 0)
      .map((region) => ({
        x: region.x * screen.width,
        y: region.y * screen.height,
        w: region.w * screen.width,
        h: region.h * screen.height,
      }));
  }
  const portrait = screen.height >= screen.width;
  const regions = portrait
    ? [
        { x: 0, y: 0, w: 0.66, h: 0.19 },
        { x: 0.64, y: 0, w: 0.36, h: 0.21 },
        { x: 0, y: 0.78, w: 1, h: 0.22 },
      ]
    : [
        { x: 0, y: 0, w: 0.4, h: 0.25 },
        { x: 0.76, y: 0, w: 0.24, h: 0.25 },
        { x: 0, y: 0.68, w: 1, h: 0.32 },
      ];
  return regions.map((region) => ({
    x: region.x * screen.width,
    y: region.y * screen.height,
    w: region.w * screen.width,
    h: region.h * screen.height,
  }));
}

function intersects(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function facesOf(photo) {
  if (!Array.isArray(photo.faces)) return [];
  return photo.faces.map(normalizeFace).filter(Boolean);
}

function normalizeFace(face) {
  if (!face) return null;
  const x = clamp(Number(face.x), 0, 1);
  const y = clamp(Number(face.y), 0, 1);
  const w = Math.min(clamp(Number(face.w), 0, 1), 1 - x);
  const h = Math.min(clamp(Number(face.h), 0, 1), 1 - y);
  if (!(w > 0) || !(h > 0)) return null;
  return { x, y, w, h };
}

function clamp(value, min, max) {
  if (Number.isNaN(value)) return min;
  return Math.min(max, Math.max(min, value));
}
