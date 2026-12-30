import test from 'node:test'
import assert from 'node:assert/strict'
import { toVtt, mergeRows } from './recognition.js'
import { readCaptions, searchLocal } from './knowledge.js'
const row = (source, snippet, startMs = 1200) => ({
  source,
  snippet,
  startMs,
  endMs: startMs + 1300,
})
test('Time-aligned speech and screen cues survive save, reload and filtering by source', () => {
  const inRows = [row('ASR', 'debugging 代码'), row('OCR', 'DEBUGGING'), row('SUB', '原字幕', 100)]
  const text = toVtt(inRows)
  const out = readCaptions(text, '课程.mp4', 'id')
  assert.deepEqual(
    out.map((x) => x.source),
    ['SUB', 'ASR', 'OCR'],
  )
  assert.equal(out[1].startMs, 1200)
  for (const source of ['ASR', 'OCR']) {
    const hits = searchLocal(out, ['debugging'], source)
    assert.equal(hits.total, 1)
    assert.equal(hits.hits[0].source, source)
  }
})
test('Repeating one recognizer preserves imported captions and the other channel', () => {
  const original = [row('SUB', '保留这条'), row('ASR', '保留语音'), row('OCR', '旧画面')]
  const fresh = [row('OCR', '新画面')]
  const next = mergeRows(original, fresh)
  assert.deepEqual(next, [original[0], original[1], fresh[0]])
  assert.deepEqual(mergeRows(next, fresh), next)
  assert.deepEqual(mergeRows(next, []), next)
})
test('Screen text cannot open a new cue or insert markup', () => {
  const text = toVtt([row('OCR', '<script>\n\n00:00:01.000 --> 00:00:02.000\nhello')])
  assert.ok(!text.includes('<script>'))
  assert.equal((text.match(/-->/g) || []).length, 1)
})
