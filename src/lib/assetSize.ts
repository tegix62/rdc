/*
  A picture's pixel size, read from its asset's name (Sanity writes it there: image-<id>-1200x800-jpg). One copy, with
  nothing imported, so the site and the Studio can both use it.
*/
export function refSize(ref: unknown): {width: number; height: number} | null {
  const m = typeof ref === 'string' ? /-(\d+)x(\d+)-[a-z0-9]+$/i.exec(ref) : null;
  const width = Number(m?.[1]);
  const height = Number(m?.[2]);
  return width && height ? {width, height} : null;
}

/** Width over height, or null. */
export const refShape = (ref: unknown): number | null => {
  const s = refSize(ref);
  return s ? s.width / s.height : null;
};

/** The same from an image field, or its asset. */
export const imageDimensions = (source: any) => refSize(source?.asset?._ref ?? source?._ref);

/* Whether an image field holds a file: a saved-but-empty one is still an object. */
export const hasAsset = (source: any): boolean => typeof (source?.asset?._ref ?? source?._ref) === 'string';

/*
  The Studio hotspot as a CSS position string, e.g. "62.40% 18.75%".

  Sanity stores the hotspot as x/y in the range 0-1; both object-position and
  background-position take percentages, so the conversion is the same for either
  and the same value works in both.

  This lived inline in Img.astro. It moved here when the hero background needed
  it too - and a second copy of the arithmetic is exactly how one path ends up
  honouring the hotspot while the other quietly stops.

  Returns undefined when no hotspot is set, so callers can fall back to `center`
  rather than printing "50.00% 50.00%" and implying somebody chose it.
*/
export function hotspotPosition(source: any): string | undefined {
  const hotspot = source?.hotspot;
  if (typeof hotspot?.x !== 'number' || typeof hotspot?.y !== 'number') return undefined;
  return `${(hotspot.x * 100).toFixed(2)}% ${(hotspot.y * 100).toFixed(2)}%`;
}
