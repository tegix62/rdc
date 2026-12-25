/*
  Every word on the contact form and /contact is editable in Studio → Contact Form, and every one of those
  fields is optional. `copy()` is what makes both true at once: it takes the
  Studio value and the wording that is live today, and returns the fallback for
  anything blank.

  Blank, not just missing. `??` alone would leave a label rendering as an empty
  string the moment someone selected a box and hit delete - a form field with no
  visible name and no error anywhere, which is the sort of thing you only find
  out about from a visitor. Trimming to a fallback means a cleared box restores
  the original line rather than removing it.

  The document does not exist yet at the time of writing, so `form` is
  undefined and the form renders exactly as it did before.
*/
export const copy = (value: unknown, fallback: string) =>
  typeof value === 'string' && value.trim() ? value : fallback;

/** The top of /contact until it is changed in Pages. */
export const CONTACT_HEADING = "Let's Work Together";
export const CONTACT_INTRO = 'This 1-minute form is designed to help understand your business, and its compatibility for logo and brand design.';
