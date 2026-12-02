/*
  What the field-usage count asks Sanity (Studio stage 4). Every question is
  a count: no asset, no URL, no document body comes back - only numbers. See
  scripts/audit-field-usage.mjs, which runs them, and
  scripts/test-field-usage.mjs, which holds that.
*/
export const RETIRED_BLOCKS = ['fullImageSection', 'mediaTextSection', 'videoSection', 'twoUpSection', 'threeUpSection', 'imageTextSection']
// Counted too: the old hand-placed Grid block (stage 5 replaces it) and the
// rarely used specialty blocks.
const OTHER_BLOCKS = ['gridSection', 'achievementsSection', 'videoHeroSection', 'statCalloutSection', 'aestheticRangeSection', 'textSection', 'mediaRowSection']
const BUILDERS = [
  ['caseStudy', 'sections'],
  ['page', 'sections'],
  ['blogPost', 'body'],
]

// "Holds something": defined, and not an empty string or empty array.
const filled = (f) => `defined(${f}) && ${f} != "" && !(${f} == [])`

/** @returns {{label: string, query: string}[]} */
export function buildChecks(types) {
  const checks = []
  for (const t of types.filter((x) => x.type === 'document')) {
    for (const f of t.fields ?? []) {
      if (!f?.name) continue
      checks.push({label: `${t.name}.${f.name}`, query: `count(*[_type == "${t.name}" && ${filled(f.name)}])`})
    }
    checks.push({label: `${t.name} (documents)`, query: `count(*[_type == "${t.name}"])`})
  }
  for (const [type, field] of BUILDERS) {
    for (const block of [...RETIRED_BLOCKS, ...OTHER_BLOCKS]) {
      checks.push({
        label: `block ${type}.${field} ${block}`,
        query: `{"documents": count(*[_type == "${type}" && count(${field}[_type == "${block}"]) > 0]), "uses": math::sum(*[_type == "${type}"]{"n": count(${field}[_type == "${block}"])}.n)}`,
      })
    }
  }
  checks.push({label: 'tags', query: 'count(*[_type == "tag"])'})
  checks.push({label: 'references to tags', query: 'count(*[_type != "tag" && references(*[_type == "tag"]._id)])'})
  return checks
}
