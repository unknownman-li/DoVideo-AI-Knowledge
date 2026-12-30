// Turn verified model downloads into the same content-addressed chunks used by the Worker.
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import manifest from '../worker/models.json' with { type: 'json' }

const dir = new URL('../model-data/1/', import.meta.url)
const sha = (data) => createHash('sha256').update(data).digest('hex')
const chunkSize = 5 * 1024 * 1024
const packages = {
  'transformers.min.js': '@xenova/transformers@2.17.2/dist/',
  'ort-wasm-simd.wasm': 'onnxruntime-web@1.14.0/dist/',
  'tesseract.min.js': 'tesseract.js@5.1.1/dist/',
  'worker.min.js': 'tesseract.js@5.1.1/dist/',
  'tesseract-core-simd-lstm.wasm.js': 'tesseract.js-core@5.1.1/',
}
function source(name) {
  if (packages[name]) return 'https://cdn.jsdelivr.net/npm/' + packages[name] + name
  if (name.endsWith('.traineddata'))
    return 'https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/main/' + name
  const size = name.startsWith('base/') ? 'base' : 'tiny'
  return (
    'https://huggingface.co/Xenova/whisper-' + size + '/resolve/main/' + name.replace(/^base\//, '')
  )
}
async function cached(hashes) {
  for (const hash of hashes) {
    try {
      if (sha(await readFile(new URL(hash, dir))) !== hash) return false
    } catch (e) {
      if (e.code !== 'ENOENT') throw e
      return false
    }
  }
  return true
}
async function prepare(name, { size, hashes }) {
  if (await cached(hashes)) return
  console.log('Preparing', name)
  const response = await fetch(source(name), { signal: AbortSignal.timeout(240000) })
  if (!response.ok) throw Error(name + ' HTTP ' + response.status)
  const bytes = Buffer.from(await response.arrayBuffer())
  if (bytes.length !== size) throw Error('Unexpected size for ' + name)
  for (const [i, hash] of hashes.entries()) {
    const block = bytes.subarray(i * chunkSize, (i + 1) * chunkSize)
    if (sha(block) !== hash) throw Error('Unexpected SHA-256 for ' + name)
    await writeFile(new URL(hash, dir), block)
  }
}
await mkdir(dir, { recursive: true })
for (const [name, file] of Object.entries(manifest)) await prepare(name, file)
console.log('Verified all ' + Object.keys(manifest).length + ' recognition assets.')
