// Read the first timed-text track. File slices avoid loading the video into RAM.
const stamp = (ms) => {
  const n = Math.round(Math.max(0, ms))
  return (
    [Math.floor(n / 3600000), Math.floor(n / 60000) % 60, Math.floor(n / 1000) % 60]
      .map((x) => String(x).padStart(2, '0'))
      .join(':') +
    '.' +
    String(n % 1000).padStart(3, '0')
  )
}
export async function extractText(file, signal) {
  if (!/\.(mp4|m4v|mov)$/i.test(file.name)) return ''
  const { createFile } = await import('mp4box')
  const parser = createFile(false)
  let info,
    offset = 0
  parser.onReady = (v) => {
    info = v
  }
  parser.onError = () => {
    throw Error('不支持的媒体容器')
  }
  for (let i = 0; i < 24 && !info && offset < file.size; i++) {
    signal?.throwIfAborted()
    const chunk = await file.slice(offset, offset + 1024 * 1024).arrayBuffer()
    chunk.fileStart = offset
    const next = parser.appendBuffer(chunk)
    if (!Number.isSafeInteger(next) || next <= offset) break
    offset = next
  }
  const tracks = info?.tracks.filter((t) => t.codec === 'tx3g')
  if (!tracks?.length) return ''
  const track = tracks.find((t) => /^(chi|zho|zh)/.test(t.language)) || tracks[0]
  const entries = parser.getTrackSamplesInfo(track.id).filter((s) => s.size > 2 && s.duration > 0)
  if (!entries.length || entries.length > 15000) return ''
  const blocks = ['WEBVTT']
  let bytes = 0
  const utf8 = new TextDecoder()
  for (const s of entries) {
    signal?.throwIfAborted()
    bytes += s.size
    if (bytes > 3 * 1024 * 1024 || s.offset < 0 || s.offset + s.size > file.size || !s.timescale)
      return ''
    const buf = new Uint8Array(await file.slice(s.offset, s.offset + s.size).arrayBuffer())
    const length = buf[0] * 256 + buf[1]
    if (!length || length > buf.length - 2) continue
    const raw = buf.subarray(2, length + 2)
    const dec =
      raw[0] === 254 && raw[1] === 255
        ? new TextDecoder('utf-16be')
        : raw[0] === 255 && raw[1] === 254
          ? new TextDecoder('utf-16le')
          : utf8
    const txt = dec
      .decode(raw)
      .replace(/[\r\n]+/g, ' ')
      .trim()
    if (txt)
      blocks.push(
        stamp((s.cts * 1000) / s.timescale) +
          ' --> ' +
          stamp(((s.cts + s.duration) * 1000) / s.timescale) +
          '\n' +
          txt,
      )
  }
  return blocks.length > 1 ? blocks.join('\n\n') + '\n' : ''
}
