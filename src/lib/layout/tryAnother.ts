/*
  "Try another": keep dealing until what shows is different from what showed. A page with one piece may have only
  one way, so it gives up after `tries` and says so (changed: false) instead of looping.
*/
export function tryAnother<T>(opts: {next: () => T; looks: (t: T) => string; was: string; tries?: number}): {value: T | undefined; changed: boolean} {
  const tries = opts.tries ?? 12
  let value: T | undefined
  for (let i = 0; i < tries; i++) {
    value = opts.next()
    if (opts.looks(value) !== opts.was) return {value, changed: true}
  }
  return {value, changed: false}
}
