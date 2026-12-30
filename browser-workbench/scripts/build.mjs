import { build } from 'vite'
import { readFile, readdir } from 'node:fs/promises'
import { extname } from 'node:path'
import vue from '@vitejs/plugin-vue'
const outDir = '.site-client'
await build({
  configFile: false,
  plugins: [vue()],
  envDir: false,
  build: { outDir, emptyOutDir: true, modulePreload: false },
})
const assets = {}
const mime = {
  '.html': 'text/html',
  '.txt': 'text/plain',
  '.css': 'text/css',
  '.js': 'text/javascript',
}
for (const name of await readdir(outDir, { recursive: true })) {
  if (name === 'assets') continue
  const type = mime[extname(name)]
  if (!type) throw Error('Unknown static file ' + name)
  assets['/' + name] = [type, await readFile(outDir + '/' + name, 'utf8')]
}
assets['/mp4box-license.txt'] = [
  'text/plain',
  await readFile('node_modules/mp4box/LICENSE', 'utf8'),
]
await build({
  configFile: false,
  envDir: false,
  publicDir: false,
  plugins: [
    {
      name: 'dv-assets',
      resolveId(id) {
        if (id === 'virtual:dv-assets') return '\0dv-assets'
      },
      load(id) {
        if (id === '\0dv-assets') return 'export default ' + JSON.stringify(assets)
      },
    },
  ],
  build: {
    emptyOutDir: true,
    outDir: 'dist',
    target: 'es2022',
    minify: false,
    lib: { entry: 'worker/index.js', formats: ['es'], fileName: () => 'server/index.js' },
  },
})
