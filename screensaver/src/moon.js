// Moon phase from the date, used when no moon entity is configured.
// The reference is the new moon of 6 January 2000, 18:14 UTC.

const SYNODIC = 29.530588853;
const KNOWN_NEW = Date.UTC(2000, 0, 6, 18, 14, 0);

const BOUNDARIES = [
  [1.84566, "New moon"],
  [5.53699, "Waxing crescent"],
  [9.22831, "First quarter"],
  [12.91963, "Waxing gibbous"],
  [16.61096, "Full moon"],
  [20.30228, "Waning gibbous"],
  [23.99361, "Last quarter"],
  [27.68493, "Waning crescent"],
];

export function moonPhase(date) {
  const when = date instanceof Date ? date : new Date(date);
  let age = ((when.getTime() - KNOWN_NEW) / 86400000) % SYNODIC;
  if (age < 0) age += SYNODIC;
  for (const [limit, name] of BOUNDARIES) {
    if (age < limit) return name;
  }
  return "New moon";
}

export function phaseLabel(value) {
  if (!value) return null;
  const text = String(value).replace(/[_-]+/g, " ").trim().toLowerCase();
  if (!text || text === "unknown" || text === "unavailable") return null;
  return text.charAt(0).toUpperCase() + text.slice(1);
}
