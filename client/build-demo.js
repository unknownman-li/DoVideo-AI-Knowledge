import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { build } from 'vite'
import vue from '@vitejs/plugin-vue'

// Bundle the same component used in the app, with no dev server, CDN, or .env values.
const result = await build({
  configFile: false,
  envDir: false,
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  plugins: [vue()],
  build: {
    write: false,
    lib: { entry: 'offline.js', name: 'DoVideoOffline', formats: ['iife'] },
    cssCodeSplit: false,
    cssMinify: false,
  },
})
const files = [result].flat().flatMap((bundle) => bundle.output)
const js = files.find((item) => item.type === 'chunk')?.code
const css = files.find((item) => item.fileName.endsWith('.css'))?.source
if (!js || !css || files.length !== 2) throw Error('Expected one script and one stylesheet')
const licenses = await Promise.all(
  ['../LICENSE', 'node_modules/vue/LICENSE'].map((path) => readFile(path, 'utf8')),
)
const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; media-src blob:; connect-src 'none'; form-action 'none'; base-uri 'none'">
<title>DoVideo · 跨视频知识库 · 离线演示</title>
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{background:#0b0c10;color:#f1f3f6;font-family:system-ui,sans-serif}
header.brand{display:flex;align-items:center;gap:10px;padding:18px max(5%, calc(50% - 584px));border-bottom:1px solid #2c3139}
.brand strong{color:#c5f946;font-size:21px;letter-spacing:-.7px}
.brand span{margin-left:auto;color:#acb2bf;font-size:13px}
${css}
</style>
</head>
<body>
<header class="brand"><strong>DoVideo</strong><span>离线演示 · 文件仅在本机处理</span></header>
<div id="app"></div>
<noscript>请在浏览器中允许本地 JavaScript 以打开演示。</noscript>
<script>${js.replace(/<\/script/gi, '<\\/script')}</script>
<!--
${licenses.join('\n')}
-->
</body></html>`
await mkdir('dist', { recursive: true })
await writeFile('dist/DoVideo-Demo.html', html)
