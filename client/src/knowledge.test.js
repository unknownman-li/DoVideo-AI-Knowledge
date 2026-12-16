import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  highlight,
  tokenize,
  readCaptions,
  clock,
  searchLocal,
  samples,
  citation,
} from './knowledge.js'

test('First search round diversifies videos and subsequently finds the next evidence', () => {
  const { hits, videoCount, total } = searchLocal(samples, ['栈'])
  assert.equal(videoCount, 4)
  assert.equal(new Set(hits.slice(0, 4).map((h) => h.mediaId)).size, 4)
  assert.equal(hits[0].startMs, 96000)
  assert.equal(total, hits.length)
  assert.ok(searchLocal(samples, ['栈'], 'OCR').hits.every((h) => h.source === 'OCR'))
  assert.equal(searchLocal(samples, ['栈', '复杂度']).videoCount, 3)
  assert.deepEqual(searchLocal(samples, ['不存在']).hits, [])
})
test('Search input is bounded and highlighting stays literal', () => {
  assert.deepEqual(tokenize(' JAVA　栈　java '), ['java', '栈'])
  assert.throws(() => tokenize(' '))
  assert.throws(() => tokenize('a b c d e f g'))
  const h = highlight('Java 与 .* <img>', ['java', '.*'])
  assert.deepEqual(
    h.filter((x) => x.mark).map((x) => x.text),
    ['Java', '.*'],
  )
  assert.equal(h.map((x) => x.text).join(''), 'Java 与 .* <img>')
})
test('Read SRT without ever treating the caption as HTML', () => {
  const a = readCaptions(
    '\ufeff1\r\n01:03:04,567 --> 01:03:06,200\r\n<b>JVM</b>\r\n测试\r\n\r\n2\n00:13:00,000 --> 00:12:59,999\n跳过',
    '甲.srt',
    11,
  )
  assert.equal(a.length, 1)
  assert.equal(a[0].startMs, 3784567)
  assert.equal(a[0].snippet, 'JVM 测试')
  assert.equal(clock(a[0].startMs), '01:03:04')
  assert.ok(citation(a[0]).includes('甲.srt'))
})
test('Read cue IDs and timestamps with VTT settings across files', () => {
  const vtt = 'WEBVTT\n\nNOTE skip\n\np1\n01:00.001 --> 01:02.222 align:start\n编程语言 Java'
  const a = readCaptions(vtt, '乙.vtt', 12)
  assert.equal(a[0].startMs, 60001)
  assert.equal(a[0].endMs, 62222)
  assert.equal(
    searchLocal([...a, ...readCaptions(vtt, '丙.vtt', 13)], ['java'], 'SUB').videoCount,
    2,
  )
})
test('Local page respects the server limit', () => {
  const many = Array.from({ length: 32 }, (_, i) => ({ ...samples[0], startMs: i * 1000 }))
  assert.equal(searchLocal(many, ['栈']).hits.length, 24)
  assert.equal(searchLocal(many, ['栈'], 'ALL', 24).hits[0].startMs, 24000)
})
