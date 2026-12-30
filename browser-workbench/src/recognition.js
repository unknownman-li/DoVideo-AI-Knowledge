import forms from './simplified.json' with { type: 'json' }
const simplified = (text) => [...text].map((c) => forms[c] || c).join('')
const base = '/api/ml/v1/'
const clean = (text) =>
  text
    .replaceAll('-->', '→')
    .replace(/[<>]/g, (c) => (c === '<' ? '＜' : '＞'))
    .replace(/\s+/g, ' ')
    .trim()
const stamp = (ms) => new Date(ms).toISOString().slice(11, 23)
export function toVtt(rows) {
  return (
    'WEBVTT\n\n' +
    [...rows]
      .sort((a, b) => a.startMs - b.startMs)
      .map(
        (r) =>
          stamp(r.startMs) +
          ' --> ' +
          stamp(r.endMs) +
          '\n' +
          (r.source === 'SUB' ? '' : '【' + r.source + '】') +
          clean(r.snippet),
      )
      .join('\n\n')
  )
}
function event(el, name, signal) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted()
    const done = (e) => {
      clearTimeout(timer)
      for (const [target, type] of listeners) target.removeEventListener(type, done)
      if (e?.type === name) resolve()
      else
        reject(
          signal.reason || Error('视频读取超时或当前浏览器无法解码，请尝试 H.264 / AAC 的 MP4。'),
        )
    }
    const listeners = [
      [el, name],
      [el, 'error'],
      [signal, 'abort'],
    ]
    const timer = setTimeout(done, 45000)
    for (const [target, type] of listeners) target.addEventListener(type, done)
  })
}
async function resample(parts, begin, end) {
  const mix = new OfflineAudioContext(1, Math.ceil((end - begin) * 16000), 16000)
  for (const { buffer, timestamp } of parts) {
    const node = mix.createBufferSource()
    node.buffer = buffer
    node.connect(mix.destination)
    node.start(Math.max(0, timestamp - begin), Math.max(0, begin - timestamp))
  }
  return (await mix.startRendering()).getChannelData(0).slice()
}
// Decode progressively so long classes do not require a full uncompressed audio buffer.
async function* audioBlocks(url, signal, duration) {
  const { Input, UrlSource, ALL_FORMATS, AudioBufferSink } = await import('mediabunny')
  const block = Math.max(1, duration / Math.ceil(Math.max(1, Math.floor(duration)) / 24))
  const input = new Input({
    source: new UrlSource(url, {
      maxCacheSize: 12 * 1024 ** 2,
      getRetryDelay: (i) => (i < 2 ? 1 : null),
    }),
    formats: ALL_FORMATS,
  })
  const close = () => input.dispose()
  signal.addEventListener('abort', close, { once: true })
  try {
    const track = await input.getPrimaryAudioTrack()
    if (!track) throw Error('没有音轨')
    if (!(await track.canDecode())) {
      if (duration > 900)
        throw Error('当前浏览器不支持此音频的分段解码，请使用新版桌面 Chrome 或 Edge。')
      const res = await fetch(url, { signal })
      if (!res.ok || Number(res.headers.get('content-length')) > 160 * 1024 ** 2)
        throw Error('音轨无法解码，请改用新版 Chrome 或 Edge。')
      const mix = new OfflineAudioContext(1, 1, 16000)
      const audio = await mix.decodeAudioData(await res.arrayBuffer())
      const data = audio.getChannelData(0)
      for (let pos = 0; pos < data.length; pos += block * 16000)
        yield [pos / 16000, data.slice(pos, pos + block * 16000)]
      return
    }
    const sink = new AudioBufferSink(track)
    let begin = 0,
      parts = [],
      end = 0
    for await (const part of sink.buffers()) {
      signal.throwIfAborted()
      if (!parts.length && part.timestamp > begin + 1) begin = part.timestamp
      if (parts.length && part.timestamp >= begin + block) {
        yield [begin, await resample(parts, begin, end)]
        parts = []
        begin = part.timestamp
      }
      parts.push(part)
      end = part.timestamp + part.duration
    }
    if (parts.length && end > begin) yield [begin, await resample(parts, begin, end)]
  } finally {
    signal.removeEventListener('abort', close)
    close()
  }
}
async function speech(url, duration, language, signal, notify) {
  const worker = new Worker('/speech-worker.js', { type: 'module' })
  const rows = []
  const abort = () => worker.terminate()
  signal.addEventListener('abort', abort, { once: true })
  try {
    for await (const [start, samples] of audioBlocks(url, signal, duration)) {
      signal.throwIfAborted()
      let energy = 0
      for (const v of samples) energy += v * v
      if (samples.length < 4000 || energy / samples.length < 0.000002) continue
      notify('Whisper · 语音识别', start / duration)
      const len = samples.length / 16000
      const results = await new Promise((resolve, reject) => {
        const fail = () =>
          reject(signal.reason || Error('语音识别失败，请检查模型加载与浏览器内存。'))
        signal.addEventListener('abort', fail, { once: true })
        worker.onerror = fail
        worker.onmessage = ({ data }) => {
          signal.removeEventListener('abort', fail)
          if (data.error) {
            console.warn(data.error)
            fail()
          } else resolve(data.chunks)
        }
        worker.postMessage({ samples, language }, [samples.buffer])
      })
      for (const item of results) {
        const [a, b] = item.timestamp || []
        const snippet = clean(language === 'zh' ? simplified(item.text) : item.text)
        const startMs = Math.round((start + Math.max(0, a || 0)) * 1000)
        const endMs = Math.round(Math.min(duration, start + Math.min(len, b ?? len)) * 1000)
        if (snippet && endMs > startMs) {
          const recent = rows.slice(-3).filter((x) => x.snippet === snippet)
          if (snippet.length >= 12 && recent.length && startMs - recent.at(-1).endMs < 4200)
            continue
          rows.push({ source: 'ASR', snippet, startMs, endMs })
        }
      }
    }
    return rows
  } finally {
    abort()
    signal.removeEventListener('abort', abort)
  }
}
function imageData(video, ctx, canvas) {
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const pixels = data.data
  let sum = 0
  const signature = []
  for (let i = 0; i < pixels.length; i += 4) {
    const gray = Math.round(0.3 * pixels[i] + 0.59 * pixels[i + 1] + 0.11 * pixels[i + 2])
    sum += gray
    pixels[i] = pixels[i + 1] = pixels[i + 2] = gray
    if (i % 508 === 0) signature.push(gray)
  }
  const dark = (sum * 4) / pixels.length < 109
  for (let i = 0; i < pixels.length; i += 4) {
    const c = dark ? 255 - pixels[i] : pixels[i]
    pixels[i] = pixels[i + 1] = pixels[i + 2] = (c - 128) * 1.45 + 128
  }
  ctx.putImageData(data, 0, 0)
  return signature
}
async function screen(video, language, interval, signal, notify) {
  const root = location.origin + base
  await import(/* @vite-ignore */ root + 'tesseract.min.js')
  const { createWorker } = globalThis.Tesseract
  const rows = []
  let engine
  const abort = () => engine?.terminate()
  signal.addEventListener('abort', abort, { once: true })
  try {
    engine = await createWorker(language === 'en' ? 'eng' : 'chi_sim+eng', 1, {
      workerPath: root + 'worker.min.js',
      workerBlobURL: false,
      corePath: root + 'tesseract-core-simd-lstm.wasm.js',
      langPath: root.slice(0, -1),
      cacheMethod: 'none',
      gzip: false,
      errorHandler: (e) => console.warn(String(e).slice(0, 90)),
    })
    signal.throwIfAborted()
    await engine.setParameters({ tessedit_pageseg_mode: '11', user_defined_dpi: '160' })
    const canvas = document.createElement('canvas')
    const scale = Math.min(3, 1700 / Math.max(video.videoWidth, video.videoHeight))
    canvas.width = Math.round(video.videoWidth * scale)
    canvas.height = Math.round(video.videoHeight * scale)
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    let last, previous
    for (let t = 0; t < video.duration; t += interval) {
      signal.throwIfAborted()
      notify('Tesseract · 画面识别', t / video.duration)
      const ready = event(video, 'seeked', signal)
      video.currentTime = Math.max(0, Math.min(t + 0.15, video.duration - 0.03))
      await ready
      const signature = imageData(video, ctx, canvas)
      const endMs = Math.round(Math.min(video.duration, t + interval) * 1000)
      if (
        last &&
        signature.reduce((s, n, i) => s + Math.abs(n - last[i]), 0) / signature.length < 1.6
      ) {
        if (previous) previous.endMs = endMs
        continue
      }
      last = signature
      const { data } = await engine.recognize(canvas)
      const lines = data.lines
        .filter(
          (l) =>
            l.confidence >= 48 && /[a-zA-Z0-9\u3400-\u9fff]{2}/.test(l.text.replaceAll(' ', '')),
        )
        .map((l) => clean(l.text).replace(/([\u3400-\u9fff])\s+(?=[\u3400-\u9fff])/g, '$1'))
      const snippet = [...new Set(lines)].join(' · ').slice(0, 1200)
      if (!snippet) {
        previous = null
        continue
      }
      if (previous?.snippet === snippet) {
        previous.endMs = endMs
        continue
      }
      previous = { source: 'OCR', snippet, startMs: Math.round(t * 1000), endMs }
      rows.push(previous)
    }
    return rows
  } finally {
    abort()
    signal.removeEventListener('abort', abort)
  }
}
export async function recognize(path, options, signal, notify) {
  const video = document.createElement('video')
  const url = new URL(path, location.origin).href
  video.muted = true
  video.playsInline = true
  video.preload = 'auto'
  const rows = [],
    warnings = []
  const modes = [options.asr && '语音', options.ocr && '画面'].filter(Boolean)
  try {
    const ready = event(video, 'loadedmetadata', signal)
    video.src = url
    await ready
    if (!Number.isFinite(video.duration) || video.duration <= 0) throw Error('视频时长无效')
    for (const [i, mode] of modes.entries()) {
      signal.throwIfAborted()
      const update = (text, n) =>
        notify(text, Math.min(99, Math.floor((100 * (i + n)) / modes.length)))
      update('加载' + mode + '识别模型', 0)
      try {
        const result = await (mode === '语音'
          ? speech(url, video.duration, options.language, signal, update)
          : screen(video, options.language, options.interval, signal, update))
        if (!result.length) warnings.push(mode + '未识别到有效内容')
        rows.push(...result)
      } catch (e) {
        signal.throwIfAborted()
        warnings.push(mode + '：' + e.message.slice(0, 140))
      }
    }
    signal.throwIfAborted()
    return { rows: rows.sort((a, b) => a.startMs - b.startMs), warnings }
  } finally {
    video.removeAttribute('src')
    video.load()
  }
}
export function mergeRows(original, rows) {
  const replaced = new Set(rows.map((r) => r.source))
  return original
    .filter((r) => !replaced.has(r.source))
    .concat(rows)
    .sort((a, b) => a.startMs - b.startMs)
}
