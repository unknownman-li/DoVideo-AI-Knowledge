import { modelAsset } from './models.js'
import { handle } from './api.js'
import assets from 'virtual:dv-assets'

export default {
  async fetch(req, env) {
    const { pathname } = new URL(req.url)
    if (pathname.startsWith('/api/ml/v1/')) return modelAsset(req, env.BUCKET)
    if (pathname.startsWith('/api/')) return handle(req, env)
    const item = Object.hasOwn(assets, pathname === '/' ? '/index.html' : pathname)
      ? assets[pathname === '/' ? '/index.html' : pathname]
      : null
    if (!item || !['GET', 'HEAD'].includes(req.method))
      return new Response('Not found', { status: 404 })
    return new Response(req.method === 'HEAD' ? null : item[1], {
      headers: {
        'Content-Type': item[0] + '; charset=utf-8',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, no-cache',
        'Referrer-Policy': 'no-referrer',
      },
    })
  },
}
