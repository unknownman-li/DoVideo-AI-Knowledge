import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { Readable } from 'node:stream'
import { readFile } from 'node:fs/promises'
import { modelAsset } from './worker/models.js'
import { handle } from './worker/api.js'
import { TestBucket } from './scripts/dev-bucket.js'
export default defineConfig({
  plugins: [
    vue(),
    {
      name: 'dv-local-preview',
      apply: 'serve',
      configureServer(server) {
        const BUCKET = new TestBucket()
        server.middlewares.use(async (req, res, next) => {
          if (!req.url.startsWith('/api/')) return next()
          try {
            const headers = new Headers(req.headers)
            headers.set('oai-authenticated-user-id', 'local-preview')
            const method = req.method
            const body = ['GET', 'HEAD'].includes(method) ? undefined : req
            const request = new Request('http://localhost' + req.url, {
              method,
              headers,
              body,
              duplex: 'half',
            })
            const response = req.url.startsWith('/api/ml/v1/')
              ? await modelAsset(request, {
                  async get(key) {
                    try {
                      const bytes = await readFile(new URL('./' + key, import.meta.url))
                      return { body: new Blob([bytes]).stream() }
                    } catch (error) {
                      if (error.code !== 'ENOENT') throw error
                      console.error(
                        'Missing recognition model. Run npm run models in browser-workbench.',
                      )
                      return null
                    }
                  },
                })
              : await handle(request, { BUCKET, DEEPSEEK_API_KEY: process.env.DEEPSEEK_API_KEY })
            res.writeHead(response.status, Object.fromEntries(response.headers))
            if (response.body) Readable.fromWeb(response.body).pipe(res)
            else res.end()
          } catch (err) {
            next(err)
          }
        })
      },
    },
  ],
})
