// AM and PM are half the digit size. The digits stay at the full clock size.
export const PERIOD_SCALE = 0.5;

// Roboto Light draws from ascender 2146 to descender -555 on a 2048 em.
// A shorter line box cuts the tail of y, g, and p.
export const TEXT_LINE = 1.32;

// The clock font is chosen so the time block fills the box from the editor.
// A fixed stage-width size leaves the time small inside a wide landscape box.

export function fitFontSize(boxWidth, boxHeight, textWidth, textHeight, probe) {
  const boxW = Number(boxWidth);
  const boxH = Number(boxHeight);
  const textW = Number(textWidth);
  const textH = Number(textHeight);
  const base = Number(probe);
  if (!(boxW > 0) || !(boxH > 0) || !(textW > 0) || !(textH > 0) || !(base > 0)) return null;
  const scale = Math.min(boxW / textW, boxH / textH);
  return Math.round(base * scale * 100) / 100;
}
