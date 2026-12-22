/*
  A page holds the contact form once: its ids, its script and Turnstile all take that for granted. Of two Contact form
  blocks in a page's sections, the first is drawn.
*/
export function oneContactForm<T>(sections: T[]): T[] {
  let seen = false;
  return (Array.isArray(sections) ? sections : []).filter((s) => {
    if ((s as {_type?: unknown} | null)?._type !== 'contactFormSection') return true;
    if (seen) return false;
    seen = true;
    return true;
  });
}
