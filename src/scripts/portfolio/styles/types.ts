/*
  WHAT A GATHER STYLE IS.

  Chris: the gather "has kind of become the flagship" of the site, and each
  view should have "its own special rule". What every view shares is the
  principle the Merch view found: a piece's place follows its relationship
  to the opened piece - its own shots nearest and biggest, the rest of the
  project further out. Those are the rings.

  A style is how one view shows the rings. It gets plain numbers - the
  side it may fill, the pieces' shapes and rings - and says where each piece
  goes. No DOM, no measuring, no Isotope: the same input always gives the
  same answer, so a style can be tested in plain Node and two loads of the
  page can't disagree. See docs/superpowers/specs/2026-12-02-gather-styles-design.md.
*/
export type Kind = 'merch' | 'mark' | 'other';

/** ring 1: the opened piece's own shots. ring 2: the rest of its project. */
export type Piece = {
  id: string;
  aspect: number;
  kind: Kind;
  ring: 1 | 2;
  /** A transparent mockup: its box may take air around it. */
  clear?: boolean;
  /** Where the phone's zones put it; derived from kind and ring when absent. */
  zone?: 'lead' | 'work' | 'marks';
  /** Its sub-brand (Studio's "Sub-brand", else a guess from its title): marks of one group sit together. */
  group?: string;
};

/** The side beside the opened piece: from the block's bottom (y) to the piece's foot. */
export type Space = {x: number; y: number; w: number; foot: number};

export type StyleInput = {
  space: Space;
  /** One underlying grid column, px. */
  colW: number;
  /** A tile's padding, px - part of its box, as in the rows planners. */
  pad: number;
  /** The lowest y the set may reach and still sit in the window. */
  viewportFoot: number;
  /** The tallest a row may grow. */
  ceiling: number;
  /** In gather order. */
  pieces: Piece[];
  /** The project's slug, so a style using noise is repeatable. */
  seed: string;
};

/** fit: 'cover' crops the picture to its box, 'contain' leaves air around it; absent, the box is the picture's own shape. */
export type Placement = {id: string; x: number; y: number; w: number; h: number; fit?: 'cover' | 'contain'};

/** hidden: the pieces held back (counted on the block's button as "+N"). */
export type StyleOutput = {placements: Placement[]; hidden: string[]};

export type Style = (input: StyleInput) => StyleOutput;
