// Run after `vite build`: removes stale files from dist/assets. Keeps (1) files index.html uses, (2) lazy chunks the current
// main bundle imports.
const fs = require('fs'), path = require('path')
const dist = path.resolve(__dirname, '..', '..', 'dist'), assets = path.join(dist, 'assets')
const keep = new Set()
const cur = [...fs.readFileSync(path.join(dist, 'index.html'), 'utf8').matchAll(/assets\/([^"']+)/g)].map((m) => m[1])
// fonts are referenced only from the stylesheet, so the CSS is read too
const mains = cur.filter((f) => f.endsWith('.js') || f.endsWith('.css')).map((f) => fs.readFileSync(path.join(assets, f), 'utf8'))
for (const f of fs.readdirSync(assets)) if (!keep.has(f) && !cur.includes(f) && !mains.some((m) => m.includes(f))) fs.rmSync(path.join(assets, f))
