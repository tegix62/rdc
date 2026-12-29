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
