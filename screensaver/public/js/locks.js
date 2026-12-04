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
