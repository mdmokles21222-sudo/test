'use strict'
// Guards the "all English" rule: no Bangla written in Latin letters (Banglish) in anything a student or admin reads.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')

const STRONG = new Set(`tumi apni amra tomra tomar amar apnar tomader amader ekta ekti duto korbe korben korte korechi hobe hobo hoy hoye hoyeche hoyni holo jabe gelo geche achhe
kono konta keno kothay kemon kibhabe kivabe kisu kichu shob sobar shobar bhalo valo bhal khub onek beshi ektu aro abar ekhon ekhono tokhon jokhon shuru shesh sesh shudhu sudhu jonno jonne theke
diyechi dibo nite niye ashbe asbe bolbe bolo bolun bolte dekho dekhun dekhbe dekhte dekhay likhun likho likhte poro porun porte porbe chaile lagbe lagche dorkar proyojon bondho khulbe khulun
karon jemon temon tahole tarpor tarpore ebong kintu bhul thik thikmoto shothik sothik shundor sundor kaj kothar kotha shikha shikhun porikkha shomoy somoy shokal bikel shoptah shathe shoho sombhob
bujhi bujhte jante janben khuje khujun paben parbe parben notun purono ager ekhane okhane seta eta ota gulo nijer nijey porichoy uccharon sudhrao dekhao shuno shunun uttor kharap shuddho lekho
dhoro dhorte moja shokh ghor ghum roj prottek proti dhire bhitti jora dewa nao nibe diye dao deo likhi korechho korechi rakhlam peyechi shikhi kori pari bolte bhulle bhule`.split(/\s+/))
const AMBIG = new Set(['ar', 'ba', 'na', 'ei', 'oi', 'ase', 'ashe', 'ami', 'tai', 'sob', 'kore', 'ache', 'nai', 'nei', 'noy', 'age', 'pore', 'din', 'kon', 'ta'])
const word = /[A-Za-z][A-Za-z'-]*/g
function banglish(s) {
  const ws = (s.match(word) || []).map((w) => w.toLowerCase().replace(/^['-]+|['-]+$/g, ''))
  return ws.some((w) => STRONG.has(w)) || ws.filter((w) => AMBIG.has(w)).length >= 2
}
function strings(x, out = []) {
  if (typeof x === 'string') out.push(x)
  else if (Array.isArray(x)) x.forEach((v) => strings(v, out))
  else if (x && typeof x === 'object') Object.values(x).forEach((v) => strings(v, out))
  return out
}
const root = path.join(__dirname, '..')
function walk(dir, exts, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules') continue
    const f = path.join(dir, e.name)
    if (e.isDirectory()) walk(f, exts, out); else if (exts.some((x) => e.name.endsWith(x))) out.push(f)
  }
  return out
}

test('planner data (plan, weeks, lessons, resources, apps, decisions, sources, words) has no Banglish', () => {
  const bad = []
  for (const f of walk(path.join(root, 'frontend', 'src', 'data'), ['.json'])) for (const s of strings(JSON.parse(fs.readFileSync(f, 'utf8')))) if (banglish(s)) bad.push(path.basename(f) + ': ' + s.slice(0, 100))
  assert.deepEqual(bad.slice(0, 10), [])
})

test('screens, components and libraries have no Banglish text', () => {
  const bad = []
  const lit = /'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`|>([^<>{}\n]{4,})</g
  for (const f of walk(path.join(root, 'frontend', 'src'), ['.ts', '.tsx'])) {
    const t = fs.readFileSync(f, 'utf8'); let m
    while ((m = lit.exec(t))) { const s = m[1] || m[2] || m[3] || m[4]; if (s && /[A-Za-z]{3}/.test(s) && banglish(s)) bad.push(path.relative(root, f) + ': ' + s.slice(0, 100)) }
  }
  assert.deepEqual(bad.slice(0, 10), [])
})

test('server messages, prompts and the hosting guide have no Banglish', () => {
  const bad = []
  for (const f of [...walk(path.join(root, 'ext'), ['.cjs']), path.join(root, 'HOSTING-GUIDE.md'), path.join(root, 'apps-script', 'Code.gs')]) {
    for (const l of fs.readFileSync(f, 'utf8').split('\n')) if (banglish(l)) bad.push(path.relative(root, f) + ': ' + l.trim().slice(0, 100))
  }
  assert.deepEqual(bad.slice(0, 10), [])
})
