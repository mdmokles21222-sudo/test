// One-off: pulls the planner content (20 weekly goals, 150-day plan, 83 lessons, word list, source links)
// out of the OLD minified build so nothing has to be retyped. Usage:
//   node scripts/extract-planner-data.cjs <beautified-old-bundle.js> <out-dir>
const fs = require('fs'), vm = require('vm'), path = require('path')
const [src, out] = process.argv.slice(2)
const lines = fs.readFileSync(src, 'utf8').split('\n')
const text = lines.join('\n')
// Take "var NAME = <literal>" by balancing brackets (string-aware), so chained declarations don't leak in.
function literal(startPat) {
  const i = text.indexOf('\n' + startPat) + 1
  if (i <= 0) throw new Error('not found ' + startPat)
  let k = text.indexOf('=', i) + 1
  while (!'[{'.includes(text[k])) k++
  let depth = 0, q = null
  for (let j = k; j < text.length; j++) {
    const c = text[j]
    if (q) { if (c === '\\') j++; else if (c === q) q = null; continue }
    if (c === '`' || c === "'" || c === '"') { q = c; continue }
    if ('[{('.includes(c)) depth++
    else if (']})'.includes(c)) { depth--; if (depth === 0) return text.slice(i, j + 1) + ';' }
  }
  throw new Error('unbalanced ' + startPat)
}
// Fi() needs xi, Oi, ki (helpers sit between xi and Ii)
const iXi = lines.findIndex((l) => l.startsWith('var xi = ['))
const iIi = lines.findIndex((l) => l.startsWith('var Ii = '))
const planCode = lines.slice(iXi, iIi).join('\n')
const code = [planCode, literal('var is = ['), literal('var cs = ['), literal('var Xa = {'), literal('  Za = ['), literal('  $a = ['), literal('var Es = [')].join('\n') +
  '\n;result = { weeks: xi, plan: Array.from({length:150},(_,i)=>Fi(i+1)), lessons: is, words: cs, sources: Xa, resources: Za, apps: $a, decisions: Es }'
const ctx = { result: null, Math, Date, String, Array, Object, Number }
vm.runInNewContext(code, ctx)
const r = ctx.result
fs.mkdirSync(out, { recursive: true })
for (const k of Object.keys(r)) fs.writeFileSync(path.join(out, k + '.json'), JSON.stringify(r[k]))
console.log(Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Array.isArray(v) ? v.length : Object.keys(v).length])))
