/*
  The one check() the tests share: a line per check, a count of what failed, and
  done() to say so and leave with the right exit code.
*/
export function checker() {
  let failures = 0
  const check = (name, ok, detail = '') => {
    if (!ok) failures++
    console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${detail ? ` - ${detail}` : ''}`)
  }
  const throws = async (fn) => { try { await fn(); return false } catch { return true } }
  const done = () => { console.log(failures ? `\n${failures} failed` : '\nall passed'); process.exit(failures ? 1 : 0) }
  return {check, throws, done}
}
