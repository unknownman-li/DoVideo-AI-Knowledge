import manifest from './models.json'
const key = (h) => 'model-data/1/' + h
const err = (status) => new Response(null, { status })
// Only immutable, content-addressed public model assets. No access to any user namespace.
export async function modelAsset(req, bucket) {
  const url = new URL(req.url)
  const name = url.pathname.slice('/api/ml/v1/'.length)
  if (!Object.hasOwn(manifest, name) || !bucket) return err(404)
  const { size, hashes } = manifest[name]
  if (!['GET', 'HEAD'].includes(req.method)) return err(405)
  const mime = name.endsWith('.js')
    ? 'text/javascript'
    : name.endsWith('.json')
      ? 'application/json'
      : name.endsWith('.wasm')
        ? 'application/wasm'
        : 'application/octet-stream'
  const headers = {
    'Content-Type': mime,
    'Content-Length': String(size),
    'Cache-Control': 'private, max-age=2592000, immutable',
    'X-Content-Type-Options': 'nosniff',
    'Cross-Origin-Resource-Policy': 'same-origin',
  }
  if (req.method === 'HEAD') return new Response(null, { headers })
  const first = await bucket.get(key(hashes[0]))
  if (!first) return err(503)
  if (hashes.length === 1) return new Response(first.body, { headers })
  const stream =
    typeof FixedLengthStream === 'function' ? new FixedLengthStream(size) : new TransformStream()
  async function send() {
    for (const [i, h] of hashes.entries()) {
      const asset = i === 0 ? first : await bucket.get(key(h))
      await asset.body.pipeTo(stream.writable, { preventClose: true })
    }
    await stream.writable.close()
  }
  send().catch(() => stream.writable.abort().catch(() => {}))
  return new Response(stream.readable, { headers })
}
