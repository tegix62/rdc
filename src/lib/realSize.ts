/*
  A collage's real size. The scans are 600 DPI (see fullScan in the
  caseStudy schema), so pixels across / 600 is inches; Real Width in Studio
  overrides it. Rounded to the quarter inch, which is as close as a hand
  cuts a square.
*/
export const SCAN_DPI = 600;

export function realSize(scan: {w?: number; h?: number} | null | undefined, realWidth?: number) {
  if (!scan?.w || !scan?.h) return null;
  const w = realWidth && realWidth > 0 ? realWidth : scan.w / SCAN_DPI;
  const h = (w * scan.h) / scan.w;
  const q = (x: number) => Math.round(x * 4) / 4;
  return {w: q(w), h: q(h)};
}

const inches = (x: number) => {
  const whole = Math.floor(x);
  const frac = x - whole;
  const part = frac === 0.25 ? '¼' : frac === 0.5 ? '½' : frac === 0.75 ? '¾' : '';
  return `${whole || ''}${part}` || '0';
};

/** "13 × 13 in" */
export function sizeText(size: {w: number; h: number}): string {
  return `${inches(size.w)} × ${inches(size.h)} in`;
}
