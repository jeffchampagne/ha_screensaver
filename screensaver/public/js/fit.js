// AM and PM are half the digit size. The digits stay at the full clock size.
export const PERIOD_SCALE = 0.5;

// Roboto Light draws from ascender 2146 to descender -555 on a 2048 em.
// A shorter line box cuts the tail of y, g, and p.
export const TEXT_LINE = 1.32;
export const ROBOTO_UNITS = 2048;
export const ROBOTO_ASCENDER = 2146;
export const ROBOTO_DESCENDER = 555;

// Distance from the top of the line box to the baseline.
// The font's own ascender and descender are centered in the line height.
export function baselineOffset(fontSize, lineHeight) {
  const size = Number(fontSize);
  const line = Number(lineHeight);
  if (!(size > 0) || !(line > 0)) return null;
  const natural = (ROBOTO_ASCENDER + ROBOTO_DESCENDER) / ROBOTO_UNITS * size;
  return ROBOTO_ASCENDER / ROBOTO_UNITS * size - (natural - line) / 2;
}

// Place the rendered ink inside the box. top/left are the ink's position
// inside an element that itself starts at the box's top-left corner.
export function alignInk(boxWidth, boxHeight, ink, alignX, alignY) {
  const boxW = Number(boxWidth);
  const boxH = Number(boxHeight);
  const width = Number(ink?.width);
  const height = Number(ink?.height);
  if (!(boxW > 0) || !(boxH > 0) || !(width > 0) || !(height > 0)) return { x: 0, y: 0 };
  const left = Number(ink.left) || 0;
  const top = Number(ink.top) || 0;
  let originX = 0;
  let originY = 0;
  if (alignX === "center") originX = (boxW - width) / 2;
  else if (alignX === "right") originX = boxW - width;
  if (alignY === "middle") originY = (boxH - height) / 2;
  else if (alignY === "bottom") originY = boxH - height;
  return {
    x: Math.round((originX - left) * 100) / 100,
    y: Math.round((originY - top) * 100) / 100,
  };
}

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

// The clock digits fill the box height. Width can be the smaller ratio and
// still leave a tall box mostly empty, which is the gap above the date.
export function fitClockSize(boxWidth, boxHeight, textWidth, textHeight, probe) {
  const boxH = Number(boxHeight);
  const textH = Number(textHeight);
  const base = Number(probe);
  if (!(Number(boxWidth) > 0) || !(boxH > 0) || !(Number(textWidth) > 0) || !(textH > 0) || !(base > 0)) return null;
  return Math.round(base * (boxH / textH) * 100) / 100;
}
