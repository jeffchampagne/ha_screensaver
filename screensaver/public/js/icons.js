function svg(inner, viewBox) {
  return `<svg viewBox="${viewBox}" aria-hidden="true">${inner}</svg>`;
}

const cloud =
  '<path fill="#fff" d="M22 38h30.5a12.5 12.5 0 0 0 1.4-24.9A16.5 16.5 0 0 0 20.2 16 11.2 11.2 0 0 0 22 38z"/>';

export function weatherIcon(condition) {
  const key = String(condition || "cloudy").toLowerCase();
  if (key.includes("snow")) {
    return svg(
      `${cloud}<g fill="#fff"><circle cx="28" cy="44" r="1.6"/><circle cx="38" cy="46" r="1.6"/><circle cx="48" cy="43" r="1.6"/></g>`,
      "0 0 78 52",
    );
  }
  if (key.includes("rain") || key.includes("pour") || key.includes("lightning")) {
    return svg(
      `${cloud}<g fill="#fff"><rect x="27" y="41" width="2.2" height="7" rx="1"/><rect x="37" y="42" width="2.2" height="8" rx="1"/><rect x="47" y="41" width="2.2" height="7" rx="1"/></g>`,
      "0 0 78 54",
    );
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
  return svg(cloud, "0 0 78 44");
}
