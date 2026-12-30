import { readCaptions } from './knowledge.js'
import { extractText } from './embedded.js'
export const urlFor = (id) => '/api/videos/' + id
export async function call(
  url,
  { method = 'GET', body, signal, headers = {}, text = false, timeout = 90000 } = {},
) {
  const opts = {
    method,
    headers: { 'X-DoVideo': '1', ...headers },
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(timeout)])
      : AbortSignal.timeout(timeout),
    cache: 'no-store',
  }
  if (body !== undefined) {
    if (body instanceof Blob) opts.body = body
    else {
      opts.body = JSON.stringify(body)
      opts.headers['Content-Type'] = 'application/json'
    }
  }
  let res
  try {
    res = await fetch(url, opts)
  } catch (e) {
    if (signal?.aborted) throw e
    throw Error(
      e.name === 'TimeoutError' ? '连接超时，请重试。' : '网络连接失败，请检查网络后重试。',
    )
  }
  if (!res.ok) {
    const info = await res.json().catch(() => ({}))
    const err = Error(
      info.error || (res.status === 413 ? '上传内容超过服务限制。' : '请求失败，请刷新后重试。'),
    )
    err.status = res.status
    throw err
  }
  if (text) return res.text()
  if (!res.headers.get('content-type')?.includes('application/json'))
    throw Error('登录已失效，请刷新页面。')
  return res.json()
}
async function retry(fn, signal) {
  for (let i = 0; ; i++) {
    try {
      return await fn()
    } catch (e) {
      if (signal.aborted || i === 2 || e.status < 500) throw e
      await new Promise((resolve) => setTimeout(resolve, 400 * (i + 1)))
      signal.throwIfAborted()
    }
  }
}
function durationOf(file) {
  return new Promise((resolve) => {
    const v = document.createElement('video')
    const url = URL.createObjectURL(file)
    const timer = setTimeout(done, 3200)
    function done() {
      clearTimeout(timer)
      v.onloadedmetadata = v.onerror = null
      const duration = v.duration
      v.removeAttribute('src')
      v.load()
      URL.revokeObjectURL(url)
      resolve(Number.isFinite(duration) ? duration : 0)
    }
    v.preload = 'metadata'
    v.onloadedmetadata = done
    v.onerror = done
    v.src = url
  })
}
export async function sendVideo(file, signal, update) {
  if (file.size > 2 * 1024 ** 3) throw Error('视频超过单个文件 2 GB 的限制。')
  if (file.size < 12) throw Error('视频为空或不完整。')
  const duration = await durationOf(file)
  signal.throwIfAborted()
  const init = await call('/api/videos', {
    method: 'POST',
    body: { name: file.name, size: file.size, duration },
    signal,
  })
  const path = urlFor(init.id) + '/upload',
    headers = { 'X-Upload-Id': init.uploadId }
  const parts = []
  try {
    for (let start = 0; start < file.size; start += init.chunk) {
      signal.throwIfAborted()
      const end = Math.min(start + init.chunk, file.size)
      const blob = file.slice(start, end, 'application/octet-stream')
      const part = await retry(
        () =>
          call(path + '?part=' + (parts.length + 1), {
            method: 'PUT',
            body: blob,
            headers,
            signal,
          }),
        signal,
      )
      parts.push(part)
      update(Math.min(99, Math.floor((100 * end) / file.size)))
    }
    const result = await retry(
      () => call(path, { method: 'POST', body: { parts }, signal, headers }),
      signal,
    )
    update(100)
    return result
  } catch (e) {
    await call(path, { method: 'DELETE', headers, timeout: 5000 }).catch(() => {})
    throw e
  }
}
export async function saveCaptions(item, src, signal, protect = false) {
  const text = typeof src === 'string' ? src : await src.text()
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' })
  if (blob.size > 2 * 1024 * 1024) throw Error('字幕文件不得超过 2 MB。')
  const rows = readCaptions(text, item.name, item.id)
  if (!rows.length || rows.length > 15000)
    throw Error('未找到可用字幕。请使用含时间码的 UTF-8 字幕，最多 15000 条。')
  const saved = await call(urlFor(item.id) + '/captions', {
    method: 'PUT',
    body: blob,
    signal,
    headers: protect ? { 'X-Subtitle-Version': item.sub || 'new' } : {},
  })
  return { sub: saved.sub, rows }
}
export async function autoCaptions(item, file, sidecar, signal) {
  if (sidecar) return saveCaptions(item, sidecar, signal)
  const text = await extractText(file, signal)
  return text ? saveCaptions(item, text, signal) : null
}
export function trackURL(rows) {
  const stamp = (ms) => new Date(ms).toISOString().slice(11, 23)
  const text =
    'WEBVTT\n\n' +
    rows
      .map(
        (x) =>
          stamp(x.startMs) + ' --> ' + stamp(x.endMs) + '\n' + x.snippet.replaceAll('-->', '→'),
      )
      .join('\n\n')
  return URL.createObjectURL(new Blob([text], { type: 'text/vtt' }))
}
