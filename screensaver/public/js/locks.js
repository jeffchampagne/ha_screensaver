export const LOCK_EDGES = ["top", "bottom", "left", "right"];

const EDGE_SET = new Set(LOCK_EDGES);

function round(number) {
  return Math.round(number * 10000) / 10000;
}

export function cleanLock(raw, selfId) {
  if (!raw || typeof raw !== "object") return null;
  const id = typeof raw.id === "string" && /^[a-z0-9-]{1,40}$/.test(raw.id) ? raw.id : "";
  if (!id || id === selfId || !EDGE_SET.has(raw.edge)) return null;
  const gap = Number(raw.gap);
  if (!Number.isFinite(gap)) return null;
  const lock = { id, edge: raw.edge, gap: round(Math.min(1, Math.max(-1, gap))) };
  const scale = Number(raw.scale);
  const spread = Number(raw.spread);
  if (scale > 0) lock.scale = round(Math.min(4, scale));
  if (spread > 0) lock.spread = round(Math.min(20, spread));
  return lock;
}

// The date follows the clock's rendered height, not a fixed slice of the stage.
// scale and spread are the date box compared with the clock height that was
// current when the lock was saved. gap is the space under the clock, in the
// same units. A later shorter clock shrinks the date and the gap together.
export function relateClockDate(date, clock) {
  if (!date?.lock || !clock || date.lock.id !== clock.id) return date?.lock || null;
  if (date.type !== "date" || clock.type !== "clock") return date.lock;
  if (date.lock.scale > 0) {
    return {
      id: clock.id,
      edge: "bottom",
      gap: round(Number(date.lock.gap) || 0),
      scale: round(date.lock.scale),
      ...(date.lock.spread > 0 ? { spread: round(date.lock.spread) } : {}),
    };
  }
  const basis = clock.h > 0 ? clock.h : 1;
  let stageGap = Number(date.lock.gap);
  if (date.lock.edge !== "bottom" || !(stageGap >= 0)) stageGap = date.y - (clock.y + clock.h);
  const lock = {
    id: clock.id,
    edge: "bottom",
    gap: round(stageGap / basis),
    scale: round(date.h / basis),
  };
  if (date.w > 0) lock.spread = round(date.w / basis);
  return lock;
}

export function placeClockDate(date, clockBottom, renderedHeight) {
  const lock = date?.lock;
  const span = Number(renderedHeight);
  if (!lock || !(lock.scale > 0) || !(span > 0)) return null;
  const h = round(Math.min(0.8, Math.max(0.02, lock.scale * span)));
  const gap = round(lock.gap * span);
  let w = date.w;
  if (lock.spread > 0) w = round(Math.min(1, Math.max(0.08, lock.spread * span)));
  const x = round(Math.min(Math.max(0, date.x), Math.max(0, 1 - w)));
  const y = round(Math.min(Math.max(0, clockBottom + gap), Math.max(0, 1 - h)));
  return { x, y, w, h };
}

export function captureClockDate(anchorId, date, clockBottom, renderedHeight) {
  const span = Number(renderedHeight);
  if (!(span > 0)) return null;
  const lock = {
    id: anchorId,
    edge: "bottom",
    gap: round((date.y - clockBottom) / span),
    scale: round(date.h / span),
  };
  if (date.w > 0) lock.spread = round(date.w / span);
  return lock;
}

export function nearestEdge(anchor, element) {
  let best = "bottom";
  let bestAbs = Infinity;
  for (const edge of LOCK_EDGES) {
    const distance = Math.abs(lockGap(edge, anchor, element));
    if (distance < bestAbs) {
      best = edge;
      bestAbs = distance;
    }
  }
  return best;
}

export function lockGap(edge, anchor, element) {
  if (edge === "bottom") return round(element.y - anchor.bottom);
  if (edge === "top") return round(anchor.top - (element.y + element.h));
  if (edge === "right") return round(element.x - anchor.right);
  return round(anchor.left - (element.x + element.w));
}

export function applyLock(element, anchor) {
  const edge = element.lock?.edge;
  const gap = Number(element.lock?.gap) || 0;
  let x = element.x;
  let y = element.y;
  if (edge === "bottom") y = anchor.bottom + gap;
  else if (edge === "top") y = anchor.top - gap - element.h;
  else if (edge === "right") x = anchor.right + gap;
  else if (edge === "left") x = anchor.left - gap - element.w;
  const maxX = Math.max(0, 1 - element.w);
  const maxY = Math.max(0, 1 - element.h);
  return {
    x: round(Math.min(Math.max(0, x), maxX)),
    y: round(Math.min(Math.max(0, y), maxY)),
  };
}

// A negative gap means the saved edge is the wrong side of the anchor.
// Measure the side the element actually sits on, and keep that gap.
export function repairLock(lock, anchor, element) {
  if (!lock) return null;
  const storedGap = Number(lock.gap);
  const along = lockGap(lock.edge, anchor, element);
  if (Number.isFinite(storedGap) && storedGap >= -0.02 && along >= -0.05) {
    return { id: lock.id, edge: lock.edge, gap: round(storedGap) };
  }
  const edge = nearestEdge(anchor, element);
  return { id: lock.id, edge, gap: lockGap(edge, anchor, element) };
}

// Two elements attached to each other fight. Keep the lower one as the follower.
export function activeLocks(elements) {
  const byId = new Map(elements.map((element) => [element.id, element]));
  const drop = new Set();
  for (const element of elements) {
    const other = element.lock ? byId.get(element.lock.id) : null;
    if (!other?.lock || other.lock.id !== element.id || drop.has(element.id)) continue;
    const upper = element.y >= other.y ? other : element;
    drop.add(upper.id);
  }
  return elements.filter((element) => element.lock && !drop.has(element.id));
}

const SNAP = 0.012;

function clampBox(box) {
  const w = Math.min(1, Math.max(0.08, box.w));
  const h = Math.min(1, Math.max(0.02, box.h));
  const x = Math.min(Math.max(0, box.x), Math.max(0, 1 - w));
  const y = Math.min(Math.max(0, box.y), Math.max(0, 1 - h));
  return { x: round(x), y: round(y), w: round(w), h: round(h) };
}

function nearestEdgeTarget(edge, others, axis, snap) {
  let best = Infinity;
  let match = null;
  for (const other of others || []) {
    if (!other) continue;
    const targets = axis === "x"
      ? [other.x, other.x + other.w]
      : [other.y, other.y + other.h];
    for (const target of targets) {
      const distance = Math.abs(edge - target);
      if (distance <= snap && distance < best) {
        best = distance;
        match = { target, size: axis === "x" ? other.w : other.h };
      }
    }
  }
  return match;
}

// Only the edge being dragged can snap, and only while the pointer is still
// inside the snap distance. Past that, the box follows the pointer again.
// A left or right drag matches width. A top or bottom drag matches height.
export function snapResize(box, others, corner, snap = SNAP) {
  if (!box || !corner) return box;
  const right = box.x + box.w;
  const bottom = box.y + box.h;
  const next = { x: box.x, y: box.y, w: box.w, h: box.h };
  if (corner.includes("e") || corner.includes("w")) {
    const west = corner.includes("w");
    const hit = nearestEdgeTarget(west ? box.x : right, others, "x", snap);
    if (hit?.size > 0) {
      if (west) next.x = right - hit.size;
      next.w = hit.size;
    }
  }
  if (corner.includes("n") || corner.includes("s")) {
    const north = corner.includes("n");
    const hit = nearestEdgeTarget(north ? box.y : bottom, others, "y", snap);
    if (hit?.size > 0) {
      if (north) next.y = bottom - hit.size;
      next.h = hit.size;
    }
  }
  return clampBox(next);
}

// Moving snaps a box's left, right, top, or bottom to the nearest matching
// edge. The raw pointer position is what leaves the snap.
export function snapMove(box, others, snap = SNAP) {
  if (!box) return box;
  const right = box.x + box.w;
  const bottom = box.y + box.h;
  let x = box.x;
  let y = box.y;
  let bestX = Infinity;
  let bestY = Infinity;
  for (const other of others || []) {
    if (!other) continue;
    const pairs = [
      [box.x, other.x],
      [box.x, other.x + other.w],
      [right, other.x],
      [right, other.x + other.w],
    ];
    for (const [edge, target] of pairs) {
      const distance = Math.abs(edge - target);
      if (distance <= snap && distance < bestX) {
        bestX = distance;
        x = box.x + (target - edge);
      }
    }
    const vertical = [
      [box.y, other.y],
      [box.y, other.y + other.h],
      [bottom, other.y],
      [bottom, other.y + other.h],
    ];
    for (const [edge, target] of vertical) {
      const distance = Math.abs(edge - target);
      if (distance <= snap && distance < bestY) {
        bestY = distance;
        y = box.y + (target - edge);
      }
    }
  }
  const w = box.w;
  const h = box.h;
  return {
    x: round(Math.min(Math.max(0, x), Math.max(0, 1 - w))),
    y: round(Math.min(Math.max(0, y), Math.max(0, 1 - h))),
    w: round(w),
    h: round(h),
  };
}

const OPPOSITE_EDGE = { bottom: "top", top: "bottom", left: "right", right: "left" };

function edgePoint(box, edge) {
  const x = box.x + box.w / 2;
  const y = box.y + box.h / 2;
  if (edge === "left") return { x: box.x, y };
  if (edge === "right") return { x: box.x + box.w, y };
  if (edge === "top") return { x, y: box.y };
  return { x, y: box.y + box.h };
}

// The lock sits halfway between the facing edges. Moving either box lengthens the span.
export function lockJoin(anchor, follower) {
  const edge = follower?.lock?.edge;
  const other = OPPOSITE_EDGE[edge];
  if (!anchor || !follower || !other) return null;
  const from = edgePoint(anchor, edge);
  const to = edgePoint(follower, other);
  return {
    anchor: from,
    follower: to,
    lock: { x: round((from.x + to.x) / 2), y: round((from.y + to.y) / 2) },
  };
}

export function lockOrder(elements) {
  const locked = elements.filter((element) => element.lock);
  const byId = new Map(locked.map((element) => [element.id, element]));
  const result = [];
  const seen = new Set();
  function visit(element, stack) {
    if (!element || seen.has(element.id)) return;
    if (stack.has(element.id)) return;
    stack.add(element.id);
    const anchor = element.lock ? byId.get(element.lock.id) : null;
    if (anchor) visit(anchor, stack);
    stack.delete(element.id);
    seen.add(element.id);
    result.push(element);
  }
  for (const element of locked) visit(element, new Set());
  return result;
}
