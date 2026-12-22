import { renderMermaidSVG } from 'beautiful-mermaid'
// ELK must use its in-process dispatcher here, not claim this worker’s message channel.
Object.defineProperty(globalThis, 'self', { value: globalThis, writable: true })
Object.defineProperty(globalThis, 'document', { value: {} })
self.onmessage = ({ data }: { data: string }) => {
  try {
    const svg = renderMermaidSVG(data)
    self.postMessage('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg))
  } catch {
    self.postMessage('')
  }
}
