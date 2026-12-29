'use strict'
// A fake Gemini server for tests: REST generateContent + a minimal WebSocket server for the Live API.
// No dependencies. Controlled with POST /__mode {mode}. Inspect with GET /__calls and GET /__setups.
const http = require('http')
const crypto = require('crypto')

function sineB64(seconds, rate = 24000, wavHeader = false) {
  const n = Math.max(1, Math.round(seconds * rate))
  const pcm = Buffer.alloc(n * 2)
  for (let i = 0; i < n; i++) pcm.writeInt16LE(Math.round(Math.sin((i / rate) * 2 * Math.PI * 440) * 8000), i * 2)
  if (!wavHeader) return pcm.toString('base64')
  const h = Buffer.alloc(44)
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVE', 8); h.write('fmt ', 12)
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24)
  h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40)
  return Buffer.concat([h, pcm]).toString('base64')
}

const SENT = 'Many people enjoy learning new things because it keeps the mind active and helps them meet friends. '
function passage(words) {
  const base = SENT.trim().split(/\s+/).length
  return Array.from({ length: Math.ceil(words / base) }, () => SENT.trim()).join(' ').split(/\s+/).slice(0, words).join(' ')
}

function textOf(contents) {
  if (typeof contents === 'string') return contents
  const out = []
  for (const c of Array.isArray(contents) ? contents : [contents]) for (const p of (c && c.parts) || []) if (p && typeof p.text === 'string') out.push(p.text)
  return out.join('\n')
}

function start() {
  const state = { mode: 'ok', calls: [], setups: [], liveMessages: [] }

  function respondText(res, obj, raw) {
    const text = raw !== undefined ? raw : JSON.stringify(obj)
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text }] }, finishReason: 'STOP' }] }))
  }

  // number of already-used titles the prompt asks to avoid, so repeated builds get different titles
  const used = (prompt, marker) => { const i = prompt.indexOf(marker); if (i < 0) return 0; return (prompt.slice(i).split('\n')[0].match(/"[^"]*"/g) || []).length }
  const sfx = (n) => (n ? ` ${n + 1}` : '')
  function fakeVisual(kind, bad) {
    const L = ['2000', '2010', '2020'], rows = (a) => a.map(([name, values, style]) => ({ name, values, style }))
    const by = {
      bar: { kind: 'bar', title: 'Students in two countries', unit: 'thousand students', labels: L, series: rows([['Japan', [20, 30, 45]], ['Chile', [10, 11, 12]]]) },
      line: { kind: 'line', title: 'Visitors to three museums', unit: 'thousand', labels: ['2000', '2005', '2010', '2015', '2020'], series: rows([['Art', [20, 25, 30, 28, 35]], ['History', [15, 18, 22, 25, 24]]]) },
      pie: { kind: 'pie', title: 'Household spending', unit: '%', labels: ['Housing', 'Food', 'Transport'], series: rows([['Share', bad ? [50, 30, 5] : [50, 30, 20]]]) },
      table: { kind: 'table', title: 'Average rainfall', unit: 'mm', labels: ['Spring', 'Summer', 'Autumn'], series: rows([['Oslo', [50, 70, 80]], ['Rome', [60, 20, 90]], ['Cairo', [5, 0, 3]]]) },
      mixed: { kind: 'mixed', title: 'Sales and profit', unit: 'US$ million', labels: ['2018', '2019', '2020', '2021'], series: rows([['Sales', [40, 45, 38, 50], 'bar'], ['Profit', [5, 7, 4, 9], 'line']]) },
      process: { kind: 'process', title: 'How glass is recycled', labels: ['Collect bottles', 'Sort by colour', 'Crush into pieces', 'Melt in a furnace', 'Mould new bottles'] },
      map: { kind: 'map', title: 'Maple Town centre', labels: ['1995', '2020'], places: [{ name: 'Park', row: 0, col: 0, before: true, after: true }, { name: 'Factory', row: 2, col: 3, before: true, after: false }, { name: 'Mall', row: 2, col: 3, before: false, after: true }, { name: 'School', row: 4, col: 1, before: true, after: true }] },
    }
    const v = by[kind] || by.bar
    if (bad && kind === 'bar') return { ...v, series: [{ name: 'Japan', values: [1, 2] }] }
    return v
  }
  function build(prompt) {
    if (/Task 1 question already exists/.test(prompt)) return { visual: fakeVisual(/pie chart/i.test(prompt) ? 'pie' : /table/i.test(prompt) ? 'table' : 'line', state.mode === 'badvisual') }
    if (/Writing Task [12] question/.test(prompt)) {
      const t1 = /Writing Task 1 question/.test(prompt)
      const kw = /<<<(.+?)>>>/.exec(prompt)
      return {
        task: t1 ? 1 : 2, category: 'Education',
        title: t1 ? 'The chart below shows the number of students in three countries from 2000 to 2020. Summarise the information.' + sfx(used(prompt, 'Do not repeat or closely resemble'))
          : `Some people think universities should teach practical skills${kw ? ' about ' + kw[1] : ''}${sfx(used(prompt, 'Do not repeat or closely resemble'))}. To what extent do you agree or disagree?`,
        visual: t1 ? fakeVisual((/visual\.kind "(\w+)"/.exec(prompt) || [])[1], state.mode === 'badvisual') : undefined,
        dataDescription: t1 ? 'A line graph with three lines for Japan, Chile and Spain between 2000 and 2020. Japan rises from 20 to 45 thousand, Chile from 10 to 12, Spain falls from 30 to 22.' : '',
      }
    }
    if (/Evaluate the student's Task/.test(prompt)) {
      const m = /STUDENT ANSWER[^\n]*\n"""([\s\S]*?)"""/.exec(prompt)
      const ans = m ? m[1] : ''
      const w = ans.trim().split(/\s+/)
      const first = w.slice(0, 3).join(' ')
      return {
        scores: { task: 8, coherence: 8, lexical: 8, grammar: 8 },
        criteriaNotes: { task: 'ok', coherence: 'ok', lexical: 'ok', grammar: 'ok' },
        errors: [
          { original: first, corrected: first + ' (fixed)', type: 'tense', explanation: 'Test error one.', severity: 'mistake' },
          { original: w.slice(5, 8).join(' ').toUpperCase(), corrected: w.slice(5, 8).join(' ') + ' indeed', type: 'spelling', explanation: 'Case-insensitive match test.', severity: 'less_natural' },
          { original: 'a phrase the student never wrote', corrected: 'something else', type: 'vocabulary', explanation: 'Unmatched item.', severity: 'mistake' },
          { original: 'same', corrected: 'same', type: 'tense', explanation: 'identical, must be dropped', severity: 'mistake' },
          { original: first, corrected: 'dup', type: 'tense', explanation: 'duplicate, must be dropped', severity: 'mistake' },
        ],
        strengths: ['Clear position'], weaknesses: ['Some tense slips'], improvements: ['Use more linking words'],
        sentenceUpgrades: [{ original: first, better: 'A better start', why: 'More natural', usefulPhrases: ['in my view'] }],
        improvedVersion: passage(Math.max(70, w.length)),
      }
    }
    if (/English-Bangla dictionary for IELTS students/.test(prompt)) {
      const typed = /The student typed: "([^"]*)"/.exec(prompt)[1]
      const bn = /[\u0980-\u09FF]/.test(typed)
      return {
        english: bn ? 'happy' : typed, bangla: bn ? typed : 'সুখী', partOfSpeech: 'adjective', phonetic: '/ˈhæpi/', meaning: 'Feeling pleasure or contentment.',
        synonyms: ['glad', 'cheerful', 'joyful'],
        examples: ['She felt happy after the exam.', 'We are happy to help you.', 'He looks happy today.'],
      }
    }
    if (/full-length IELTS-style Listening test/.test(prompt)) {
      const one = /Speakers: exactly 1 /.test(prompt)
      const lines = []
      for (let i = 0; i < 24; i++) lines.push({ speaker: one ? 'Guide' : i % 2 ? 'Ben' : 'Anna', text: passage(26) + ` Item ${i}.` })
      const q = (n) => ({ question: `Mock listening question ${n}?`, options: [`correct ${n}`, `other a${n}`, `other b${n}`, `other c${n}`], answerIndex: 0, explanation: `Said in line ${n}.` })
      return {
        title: 'Mock listening ' + Math.floor(Math.random() * 1e6),
        speakers: one ? [{ name: 'Guide', gender: 'female' }] : [{ name: 'Anna', gender: 'female' }, { name: 'Ben', gender: 'male' }],
        lines, questions: Array.from({ length: 10 }, (_, i) => q(i + 1)),
      }
    }
    if (/full-length IELTS Academic-style Reading test/.test(prompt)) {
      const n = Number(/exactly (\d+) multiple-choice/.exec(prompt)[1])
      const q = (k) => ({ question: `Mock reading question ${k}?`, options: [`right ${k}`, `wrong a${k}`, `wrong b${k}`, `wrong c${k}`], answerIndex: 0, explanation: `Paragraph ${k}.` })
      return { title: 'Mock passage ' + Math.floor(Math.random() * 1e6), passage: passage(700), questions: Array.from({ length: n }, (_, i) => q(i + 1)) }
    }
    if (/content of ONE IELTS Speaking test/.test(prompt)) {
      return {
        part1: [{ topic: 'Hometown', questions: ['Where is your hometown?', 'What do you like about it?', 'Has it changed much recently?'] }, { topic: 'Free time', questions: ['What do you do in your free time?', 'Do you prefer being indoors or outdoors?', 'Who do you spend your free time with?'] }],
        cue: { prompt: 'Describe a teacher who helped you learn something important.', points: ['Who the teacher was', 'What you learned', 'How they taught you', 'Explain why this teacher was important to you'] },
        part3: ['Why do people become teachers?', 'How has education changed in your country?', 'Do you think online learning is better?', 'What makes a good teacher?', 'Should schools teach life skills?'],
      }
    }
    if (/experienced IELTS Speaking examiner/.test(prompt)) {
      return {
        scores: { fluency: 8, lexical: 8, grammar: 8 },
        notes: { fluency: 'Fluent enough.', lexical: 'Good range.', grammar: 'Mostly accurate.' },
        strengths: ['Clear answers'], improvements: ['Extend Part 1 answers'],
        upgrades: [{ original: 'very good', better: 'excellent', why: 'More precise' }],
      }
    }
    if (/reading practice passage/.test(prompt)) {
      const q = (n) => ({ question: `Question ${n}?`, options: [`right ${n}`, `wrong a${n}`, `wrong b${n}`, `wrong c${n}`], answerIndex: 0, explanation: `Because ${n}.` })
      return { title: 'A Test Passage' + sfx(used(prompt, 'Do NOT reuse these recent titles')), topic: 'science', passage: passage(400), questions: [q(1), q(2), q(3), q(4)], glossary: [{ word: 'active', meaning: 'busy and moving' }] }
    }
    if (/listening practice script/.test(prompt)) {
      const one = /Number of speakers: 1/.test(prompt)
      const lines = []
      for (let i = 0; i < 12; i++) lines.push({ speaker: one ? 'Lecturer' : i % 2 ? 'Ben' : 'Anna', text: passage(18) + ` Number ${i}.` })
      const q = (n) => ({ question: `Listening question ${n}?`, options: [`correct ${n}`, `other a${n}`, `other b${n}`], answerIndex: 0, explanation: `The speaker said so in line ${n}.`, evidenceLine: n })
      return {
        title: 'A Test Conversation' + sfx(used(prompt, 'Avoid these recent titles')),
        speakers: one ? [{ name: 'Lecturer', gender: 'male' }] : [{ name: 'Anna', gender: 'female' }, { name: 'Ben', gender: 'male' }],
        lines, questions: [q(1), q(2), q(3), q(4), q(5)],
      }
    }
    return { ok: true }
  }

  const server = http.createServer((req, res) => {
    let body = ''
    req.on('data', (c) => (body += c))
    req.on('end', () => {
      const url = new URL(req.url, 'http://x')
      if (url.pathname === '/__mode') { state.mode = JSON.parse(body || '{}').mode || 'ok'; state.calls.length = 0; return res.end('{}') }
      if (url.pathname === '/__calls') return res.end(JSON.stringify(state.calls))
      if (url.pathname === '/__setups') return res.end(JSON.stringify(state.setups))
      if (url.pathname === '/__live') return res.end(JSON.stringify({ messages: state.liveMessages.length, texts: state.liveMessages.filter((m) => m.realtimeInput && m.realtimeInput.text).map((m) => m.realtimeInput.text) }))
      if (url.pathname === '/__reset') { state.calls.length = 0; state.setups.length = 0; return res.end('{}') }
      const m = /models\/([^/:]+):(\w+)/.exec(url.pathname)
      if (!m) { res.writeHead(404); return res.end('{}') }
      const model = m[1]
      let j = {}
      try { j = JSON.parse(body) } catch { /* ignore */ }
      const prompt = textOf(j.contents)
      const cfg = j.generationConfig || {}
      const isTts = /tts/.test(model)
      const multi = !!(cfg.speechConfig && cfg.speechConfig.multiSpeakerVoiceConfig)
      state.calls.push({ model, tts: isTts, multi, voice: cfg.speechConfig && cfg.speechConfig.voiceConfig && cfg.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, schema: !!cfg.responseSchema, promptStart: prompt.slice(0, 60), prompt: prompt.slice(0, 2500), len: prompt.length })

      if (state.mode === 'fail500') { res.writeHead(500, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ error: { code: 500, message: 'boom', status: 'INTERNAL' } })) }
      if (state.mode === 'quota429') { res.writeHead(429, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ error: { code: 429, message: 'quota exceeded', status: 'RESOURCE_EXHAUSTED' } })) }
      if (state.mode === 'first_model_fails' && model === 'gemini-3.6-flash') { res.writeHead(500, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ error: { code: 500, message: 'model down', status: 'INTERNAL' } })) }

      if (isTts) {
        if (state.mode === 'multispeaker_fails' && multi) { res.writeHead(400, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ error: { code: 400, message: 'multi speaker unsupported', status: 'INVALID_ARGUMENT' } })) }
        if (state.mode === 'tts_fails') { res.writeHead(500, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ error: { code: 500, message: 'tts down', status: 'INTERNAL' } })) }
        const seconds = Math.max(0.3, prompt.length / 60)
        const asWav = state.mode === 'wav'
        res.writeHead(200, { 'Content-Type': 'application/json' })
        return res.end(JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ inlineData: { mimeType: asWav ? 'audio/wav' : 'audio/L16;codec=pcm;rate=24000', data: sineB64(seconds, 24000, asWav) } }] } }] }))
      }
      if (state.mode === 'badjson') return respondText(res, null, 'this is not json at all')
      const obj = build(prompt)
      if (state.mode === 'fenced') return respondText(res, null, '```json\n' + JSON.stringify(obj) + '\n```')
      if (state.mode === 'trailing_comma') return respondText(res, null, JSON.stringify(obj).replace(/\}$/, ',}'))
      if (state.mode === 'short_passage' && obj.passage) obj.passage = passage(60)
      return respondText(res, obj)
    })
  })

  // ---- minimal WebSocket (RFC 6455) for the Live API
  server.on('upgrade', (req, socket) => {
    const key = req.headers['sec-websocket-key']
    socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' +
      crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64') + '\r\n\r\n')
    const send = (obj) => {
      const p = Buffer.from(JSON.stringify(obj))
      let h
      if (p.length < 126) h = Buffer.from([0x81, p.length])
      else if (p.length < 65536) { h = Buffer.alloc(4); h[0] = 0x81; h[1] = 126; h.writeUInt16BE(p.length, 2) }
      else { h = Buffer.alloc(10); h[0] = 0x81; h[1] = 127; h.writeBigUInt64BE(BigInt(p.length), 2) }
      socket.write(Buffer.concat([h, p]))
    }
    let buf = Buffer.alloc(0)
    socket.on('data', (d) => {
      buf = Buffer.concat([buf, d])
      while (buf.length >= 2) {
        const op = buf[0] & 0x0f
        let len = buf[1] & 0x7f, off = 2
        if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4 }
        else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10 }
        const masked = !!(buf[1] & 0x80)
        if (buf.length < off + (masked ? 4 : 0) + len) return
        const mask = masked ? buf.subarray(off, off + 4) : null
        off += masked ? 4 : 0
        const payload = Buffer.from(buf.subarray(off, off + len))
        if (mask) for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i % 4]
        buf = buf.subarray(off + len)
        if (op === 8) { socket.end(); return }
        if (op !== 1 && op !== 2) continue
        let msg
        try { msg = JSON.parse(payload.toString()) } catch { continue }
        if (msg.setup) { state.setups.push(msg.setup); send({ setupComplete: {} }) }
        else {
          state.liveMessages.push(msg)
          if (msg.realtimeInput && (msg.realtimeInput.audio || msg.realtimeInput.mediaChunks)) {
            send({ serverContent: { modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: sineB64(0.1) } }] } } })
            send({ serverContent: { inputTranscription: { text: 'I usually spend my free time reading books and walking with my friends in the park near my home.' } } })
            send({ serverContent: { turnComplete: true } })
          }
        }
      }
    })
    socket.on('error', () => {})
  })

  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port, state, build, close: () => server.close() })))
}

module.exports = { start, passage }
