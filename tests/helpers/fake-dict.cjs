'use strict'
// Stands in for dictionaryapi.dev
const http = require('http')
const DATA = {
  happy: { phonetic: '/ˈhæpi/', pos: 'adjective', def: 'Feeling or showing pleasure or contentment.', syn: ['joyful', 'cheerful', 'content'], ex: ['She was happy with her exam results.', 'They look very happy together.', 'I am happy to help you with your essay.'] },
  responsibility: { phonetic: '/rɪˌspɒnsɪˈbɪlɪti/', pos: 'noun', def: 'The state of being accountable for something.', syn: ['duty', 'obligation'], ex: ['Taking care of the garden is my responsibility.'] },
  resilient: { phonetic: '/rɪˈzɪliənt/', pos: 'adjective', def: 'Able to recover quickly from difficulties.', syn: ['tough', 'flexible'], ex: [] },
}
function start() {
  const state = { calls: [] }
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x')
    if (url.pathname === '/__calls') { res.end(JSON.stringify(state.calls)); return }
    const w = decodeURIComponent(url.pathname.split('/').pop()).toLowerCase()
    state.calls.push(w)
    res.setHeader('Content-Type', 'application/json')
    const d = DATA[w]
    if (!d) { res.writeHead(404); return res.end('{"title":"No Definitions Found"}') }
    res.end(JSON.stringify([{ word: w, phonetic: d.phonetic, meanings: [{ partOfSpeech: d.pos, definitions: d.ex.length ? d.ex.map((e, i) => ({ definition: i === 0 ? d.def : d.def + ' (' + i + ')', example: e })) : [{ definition: d.def }], synonyms: d.syn }] }]))
  })
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port, state, close: () => server.close() })))
}
module.exports = { start }
