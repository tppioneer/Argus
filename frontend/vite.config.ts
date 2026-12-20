import { createReadStream, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig, type PreviewServer, type ViteDevServer } from 'vite'
const root = fileURLToPath(new URL('.', import.meta.url))
const shots = fileURLToPath(new URL('../design/screenshots/', import.meta.url))

/** Serve only approved PNGs to the local design index. Do not bundle them into WebView2. */
function references(server: ViteDevServer | PreviewServer) {
  const files = new Set(readdirSync(shots).filter((file) => file.endsWith('.png')))
  const specs = fileURLToPath(new URL('../design/specs/', import.meta.url))
  const allowed = new Set(readdirSync(specs).filter((file) => file.endsWith('.json')))
  server.middlewares.use('/specs/', (req, res) => {
    const file = (req.url || '').split('?')[0].replace(/^\//, '')
    if (!allowed.has(file)) {
      res.statusCode = 404
      res.end()
      return
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    createReadStream(specs + file)
      .on('error', () => res.destroy())
      .pipe(res)
  })
  server.middlewares.use('/reference/', (req, res) => {
    const id = (req.url || '').split('?')[0].replace(/^\//, '')
    if (!files.has(id)) {
      res.statusCode = 404
      res.end()
      return
    }
    res.setHeader('Content-Type', 'image/png')
    createReadStream(shots + id)
      .on('error', () => res.destroy())
      .pipe(res)
  })
}
export default defineConfig({
  root,
  base: './',
  plugins: [
    {
      name: 'argus-design-reference',
      configureServer: references,
      configurePreviewServer: references,
    },
  ],
  build: {
    target: 'es2022',
    rollupOptions: {
      input: readdirSync(root)
        .filter((name) => name.endsWith('.html'))
        .map((name) => root + name),
    },
    assetsInlineLimit: 0,
    reportCompressedSize: false,
  },
  server: { fs: { strict: true } },
})
