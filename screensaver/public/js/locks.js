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
  return { id, edge: raw.edge, gap: round(Math.min(1, Math.max(-1, gap))) };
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
