/*
  The one check() the tests share: a line per check, a count of what failed, and
  done() to say so and leave with the right exit code.

  detailOnOk: false prints the detail only beside a failure.
  A test with its own closing words reads failures() and failed (the failed
  lines), and leaves as it likes; miss() counts a failure that prints its own line.
*/
export function checker({detailOnOk = true} = {}) {
  let failures = 0
  const failed = []
  const miss = () => { failures++ }
  const check = (name, ok, detail = '') => {
    const line = `${name}${detail && (detailOnOk || !ok) ? ` - ${detail}` : ''}`
    if (!ok) { miss(); failed.push(line) }
    console.log(`${ok ? 'ok  ' : 'FAIL'}  ${line}`)
  }
  /** check() that two values read the same as JSON, showing both when they do not. */
  const eq = (name, got, want) => {
    const ok = JSON.stringify(got) === JSON.stringify(want)
    check(name, ok, ok ? '' : `got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`)
  }
  const throws = async (fn) => { try { await fn(); return false } catch { return true } }
  const done = () => { console.log(failures ? `\n${failures} failed` : '\nall passed'); process.exit(failures ? 1 : 0) }
  return {check, eq, throws, done, miss, failed, failures: () => failures}
}
