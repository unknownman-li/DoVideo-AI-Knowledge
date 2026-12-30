// Test double for isolated component tests and the local Vite preview only.
export class TestBucket {
  store = new Map()
  pending = new Map()
  async put(key, input, options = {}) {
    const body = new Blob([input])
    const o = { key, size: body.size, uploaded: new Date(), etag: crypto.randomUUID(), ...options }
    this.store.set(key, { o, body })
    return o
  }
  async get(key, { range } = {}) {
    const rec = this.store.get(key)
    if (!rec) return null
    const b = range ? rec.body.slice(range.offset, range.offset + range.length) : rec.body
    return { ...rec.o, body: b.stream(), text: () => b.text() }
  }
  async head(key) {
    return this.store.get(key)?.o || null
  }
  async list({ prefix }) {
    return {
      truncated: false,
      objects: [...this.store.values()].map((r) => r.o).filter((o) => o.key.startsWith(prefix)),
    }
  }
  async delete(keys) {
    for (const k of [keys].flat()) this.store.delete(k)
  }
  async createMultipartUpload(key, options) {
    const uploadId = crypto.randomUUID()
    this.pending.set(key + uploadId, { parts: new Map(), options })
    return { key, uploadId }
  }
  resumeMultipartUpload(key, uploadId) {
    const p = this.pending.get(key + uploadId)
    const abort = async () => {
      this.pending.delete(key + uploadId)
    }
    return {
      abort,
      uploadPart: async (partNumber, buf) => {
        const etag = crypto.randomUUID()
        p.parts.set(partNumber, { buf, etag })
        return { partNumber, etag }
      },
      complete: async (parts) => {
        const blob = new Blob(
          parts.map(({ partNumber, etag }) => {
            const part = p.parts.get(partNumber)
            if (part.etag !== etag) throw Error('Bad etag')
            return part.buf
          }),
        )
        const file = await this.put(key, blob, p.options)
        await abort()
        return file
      },
    }
  }
}
