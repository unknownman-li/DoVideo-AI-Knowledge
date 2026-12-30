import { test } from 'node:test'
import assert from 'node:assert/strict'
import { TestBucket } from '../scripts/dev-bucket.js'
import { handle } from './api.js'
const srt = '1\n00:00:00,100 --> 00:00:03,200\n你好，工作台\n'
function setup() {
  const BUCKET = new TestBucket()
  const env = { BUCKET }
  const request = (url, method = 'GET', body, uid = 'a', headers = {}) =>
    handle(
      new Request('https://dv.example/api/' + url, {
        method,
        body: body?.constructor === Object ? JSON.stringify(body) : body,
        headers: {
          'x-dovideo': '1',
          ...(uid ? { 'oai-authenticated-user-id': uid } : {}),
          ...headers,
        },
      }),
      env,
    )
  async function init(size = 16) {
    const response = await request('videos', 'POST', { name: '课堂视频 1.mp4', size, duration: 5 })
    assert.equal(response.status, 201)
    const { id, uploadId } = await response.json()
    const headers = { 'x-upload-id': uploadId }
    const path = 'videos/' + id
    const upload = (part, b, user = 'a') =>
      request(path + '/upload?part=' + part, 'PUT', b, user, headers)
    const finish = (parts) => request(path + '/upload', 'POST', { parts }, 'a', headers)
    return { path, upload, finish, headers }
  }
  return { BUCKET, request, init, env }
}
const sample = new Uint8Array([0, 0, 0, 16, 102, 116, 121, 112, 105, 115, 111, 109, 0, 0, 0, 1])
test('Reject anonymous, foreign writes and unsupported uploads before creating storage objects', async () => {
  const { request, BUCKET } = setup()
  assert.equal((await request('videos', 'GET', undefined, '')).status, 401)
  assert.equal(
    (await request('videos', 'POST', {}, 'a', { 'sec-fetch-site': 'cross-site' })).status,
    403,
  )
  for (const payload of [
    { name: 'oops.html', size: 42 },
    { name: 'big.mp4', size: 2 ** 31 + 1 },
    { name: '../movie.mov', size: 40 },
  ])
    assert.equal((await request('videos', 'POST', payload)).status, 400)
  assert.equal(BUCKET.pending.size, 0)
  assert.equal((await request('ask', 'POST', { ids: [] })).status, 503)
})
test('Multipart upload, repeated completion, persisted listing, streaming, subtitle and owner-only deletion', async () => {
  const { init, request, BUCKET } = setup()
  const data = new Uint8Array(8 * 1024 * 1024)
  data.set(sample)
  const { path, upload, finish } = await init(data.length + 12)
  assert.equal((await upload(1, sample, 'b')).ok, false)
  const one = await (await upload(1, data)).json()
  const two = await (await upload(2, sample.slice(4))).json()
  assert.equal((await finish([one, two])).status, 201)
  assert.equal((await finish([one, two])).ok, true)
  const expected = (await (await request('videos')).json()).videos[0]
  assert.equal(expected.name, '课堂视频 1.mp4')
  assert.equal(expected.size, data.length + 12)
  const stream = await request(path, 'GET', undefined, 'a', { Range: 'bytes=4-7' })
  assert.equal(stream.status, 206)
  assert.equal(await stream.text(), 'ftyp')
  assert.equal(stream.headers.get('content-range'), 'bytes 4-7/' + expected.size)
  const suffix = await request(path, 'GET', undefined, 'a', { Range: 'bytes=-12' })
  assert.deepEqual(new Uint8Array(await suffix.arrayBuffer()), sample.slice(4))
  assert.equal(
    (await request(path, 'GET', undefined, 'a', { Range: 'bytes=' + expected.size + '-' })).status,
    416,
  )
  assert.equal((await request(path, 'HEAD')).headers.get('content-length'), String(expected.size))
  assert.equal((await request(path + '/captions', 'PUT', 'wrong')).status, 400)
  assert.equal((await request(path + '/captions', 'PUT', srt)).ok, true)
  assert.equal(await (await request(path + '/captions')).text(), srt)
  assert.ok((await (await request('videos')).json()).videos[0].sub)
  assert.deepEqual((await (await request('videos', 'GET', undefined, 'b')).json()).videos, [])
  for (const [route, method] of [
    [path, 'GET'],
    [path, 'HEAD'],
    [path + '/captions', 'GET'],
    [path + '/captions', 'PUT'],
    [path, 'DELETE'],
  ]) {
    assert.equal(
      (await request(route, method, method === 'PUT' ? srt : undefined, 'b')).status,
      404,
    )
  }
  assert.equal((await request(path, 'DELETE')).ok, true)
  assert.equal(BUCKET.store.size, 0)
  assert.equal(BUCKET.pending.size, 0)
})
test('Partial uploads can be abandoned and invalid file signatures cannot become visible', async () => {
  const { init, request, BUCKET } = setup()
  const { path, upload, headers } = await init()
  assert.equal((await upload(1, 'not a movie')).status, 415)
  assert.equal((await request(path + '/upload', 'DELETE', undefined, 'a', headers)).ok, true)
  assert.equal(BUCKET.pending.size, 0)
  const b = await init(90)
  assert.equal((await b.finish([await (await b.upload(1, sample)).json()])).status, 400)
  assert.equal(BUCKET.store.size, 0)
})
test('Only an explicit action can send the selected account’s subtitle text to a configured model', async (t) => {
  const { init, request, env } = setup()
  const { path, upload, finish } = await init()
  let calls = 0
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls++
    assert.equal(url, 'https://api.deepseek.com/chat/completions')
    assert.ok(options.body.includes('你好，工作台'))
    assert.ok(!options.body.includes('课堂视频'))
    return Response.json({ choices: [{ message: { content: '响应样例' } }] })
  })
  await finish([await (await upload(1, sample)).json()])
  await request(path + '/captions', 'PUT', srt)
  const payload = { ids: [path.split('/')[1]], question: '要点是什么？' }
  assert.equal((await request('ask', 'POST', payload)).status, 503)
  env.DEEPSEEK_API_KEY = 'test-fixture-only'
  assert.equal((await request('ask', 'POST', payload, 'b')).status, 404)
  assert.equal(calls, 0)
  assert.equal((await (await request('ask', 'POST', payload)).json()).answer, '响应样例')
  assert.equal(calls, 1)
})
test('Only a recognized DeepSeek credential enables the secrets alias, and errors are sanitized', async (t) => {
  const { init, request, env } = setup()
  env.secrets = 'unrelated'
  assert.equal((await (await request('videos')).json()).ai, false)
  const key = 'sk-' + 'x'.repeat(32)
  env.secrets = '  ' + key + '\n'
  assert.equal((await (await request('videos')).json()).ai, true)
  const { path, upload, finish } = await init()
  await finish([await (await upload(1, sample)).json()])
  await request(path + '/captions', 'PUT', srt)
  t.mock.method(globalThis, 'fetch', async (_, opt) => {
    assert.equal(opt.headers.Authorization, 'Bearer ' + key)
    return Response.json({ error: key }, { status: 402 })
  })
  const response = await request('ask', 'POST', { ids: [path.split('/')[1]], question: '请总结' })
  assert.equal(response.status, 502)
  assert.equal((await response.json()).error, 'DeepSeek 账户余额不足，请检查余额。')
})
