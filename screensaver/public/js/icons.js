function svg(inner, viewBox, className) {
  const name = className ? ` class="${className}"` : "";
  return `<svg${name} viewBox="${viewBox}" aria-hidden="true">${inner}</svg>`;
}

const cloud =
  '<path fill="#fff" d="M22 38h30.5a12.5 12.5 0 0 0 1.4-24.9A16.5 16.5 0 0 0 20.2 16 11.2 11.2 0 0 0 22 38z"/>';

const rainDrops =
  '<g fill="#fff"><rect class="rain-drop" x="27" y="41" width="2.2" height="7" rx="1"/><rect class="rain-drop" x="37" y="42" width="2.2" height="8" rx="1"/><rect class="rain-drop" x="47" y="41" width="2.2" height="7" rx="1"/></g>';

const bolt = '<path class="bolt" fill="#fff" d="M40 40l-8 12h6l-2 10 12-14h-6l2-8z"/>';

// The day icon follows the forecast condition. A cloudy condition with a high
// rain chance is misleading, so the chance replaces it.
// 60% or more, and the condition is not already rain, snow, or a storm: rain.
// 80% or more: thunderstorm. Snow and an existing storm stay as they are.
export function iconKey(condition, precip) {
  const key = String(condition || "cloudy").toLowerCase();
  if (/snow|rain|pour|lightning|hail/.test(key)) return key;
  const chance = Number(precip);
  if (Number.isFinite(chance) && chance >= 80) return "lightning-rainy";
  if (Number.isFinite(chance) && chance >= 60) return "rainy";
  return key;
}

export function weatherIcon(condition, precip) {
  const key = iconKey(condition, precip);
  if (key.includes("snow")) {
    return svg(
      `${cloud}<g fill="#fff"><circle cx="28" cy="44" r="1.6"/><circle cx="38" cy="46" r="1.6"/><circle cx="48" cy="43" r="1.6"/></g>`,
      "0 0 78 52",
    );
  }
  if (key.includes("lightning")) {
    return svg(`${cloud}${bolt}`, "0 0 78 66", "weather-storm");
  }
  if (key.includes("rain") || key.includes("pour")) {
    return svg(`${cloud}${rainDrops}`, "0 0 78 54", "weather-rain");
  }
  if (key === "sunny" || key === "clear" || key === "clear-night") {
    return svg(
      '<circle cx="32" cy="26" r="10" fill="#fff"/><g stroke="#fff" stroke-width="2" stroke-linecap="round"><path d="M32 8v6M32 38v6M14 26h6M44 26h6M19 13l4 4M41 35l4 4M19 39l4-4M41 17l4-4"/></g>',
      "0 0 64 52",
    );
  }
  if (key.includes("partly")) {
    return svg(
      '<circle cx="24" cy="20" r="8" fill="#fff"/>' + cloud,
      "0 0 78 48",
    );
  }
  if (key.includes("fog")) {
    return svg(
      '<g fill="#fff"><rect x="12" y="16" width="40" height="3" rx="1.5"/><rect x="18" y="24" width="36" height="3" rx="1.5"/><rect x="12" y="32" width="40" height="3" rx="1.5"/></g>',
      "0 0 64 48",
    );
  }
  if (key.includes("wind")) {
    const gusts =
      '<g fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"><path class="gust" d="M8 46h16"/><path class="gust" d="M14 52h20"/><path class="gust" d="M6 58h12"/></g>';
    return svg(`<g class="cloud">${cloud}</g>${gusts}`, "0 0 78 64", "weather-wind");
  }
  return svg(cloud, "0 0 78 44");
}

const MOON_PHASES = {
  "new moon": "new",
  new: "new",
  "waxing crescent": "waxing-crescent",
  "first quarter": "first-quarter",
  "waxing gibbous": "waxing-gibbous",
  "full moon": "full",
  full: "full",
  "waning gibbous": "waning-gibbous",
  "last quarter": "last-quarter",
  "third quarter": "last-quarter",
  "waning crescent": "waning-crescent",
};

const moonRing = '<circle cx="16" cy="16" r="11" fill="none" stroke="#fff" stroke-width="1.3" opacity="0.55"/>';

const moonShapes = {
  new: moonRing.replace('opacity="0.55"', 'opacity="1"'),
  "waxing-crescent": `${moonRing}<path fill="#fff" d="M16 5 A11 11 0 0 1 16 27 A9 11 0 0 0 16 5 Z"/>`,
  "first-quarter": `${moonRing}<path fill="#fff" d="M16 5 A11 11 0 0 1 16 27 Z"/>`,
  "waxing-gibbous": `${moonRing}<path fill="#fff" d="M16 5 A11 11 0 0 1 16 27 A7 11 0 0 1 16 5 Z"/>`,
  full: '<circle cx="16" cy="16" r="11" fill="#fff"/>',
  "waning-gibbous": `${moonRing}<path fill="#fff" d="M16 5 A11 11 0 0 0 16 27 A7 11 0 0 0 16 5 Z"/>`,
  "last-quarter": `${moonRing}<path fill="#fff" d="M16 5 A11 11 0 0 0 16 27 Z"/>`,
  "waning-crescent": `${moonRing}<path fill="#fff" d="M16 5 A11 11 0 0 0 16 27 A9 11 0 0 1 16 5 Z"/>`,
};

export function moonPhaseKey(phase) {
  const key = String(phase || "").toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  return MOON_PHASES[key] || "";
}

export function moonIcon(phase) {
  const shape = moonShapes[moonPhaseKey(phase)] || moonShapes.new;
  return svg(shape, "0 0 32 32");
}

export function climateIcon(kind) {
  if (kind === "cooling") {
    return svg(
      '<path fill="currentColor" d="M32 6v8M32 50v8M10 32h8M46 32h8M16 16l6 6M42 42l6 6M16 48l6-6M42 22l6-6"/><circle cx="32" cy="32" r="6" fill="currentColor"/>',
      "0 0 64 64",
    );
  }
  return svg(
    '<path fill="currentColor" d="M32 8c2 8-6 10-4 18 6-2 14 2 14 12a14 14 0 1 1-28 0c0-8 6-12 10-18 2-4 6-8 8-12z"/>',
    "0 0 64 64",
  );
}
