import type { Message, OpenWith } from '../contracts/argus.js'

type Part =
  | { kind: 'text'; label: string }
  | { kind: 'strong'; label: string }
  | {
      kind: 'web' | 'md' | 'source'
      label: string
      target: string
      source?: number
    }

// Only emitted text and attachments are eligible. Never resolve a name against the host.
const token =
  /\[([^\]\n]+)\]\(<([^<>\n]+)>\)|https?:\/\/[^\s<>"，。！？；、）]+|\b(?:\d{1,3}\.){3}\d{1,3}:\d{1,5}\b|\*\*([^*\n]+)\*\*/giu
export function replyParts(message: Pick<Message, 'text' | 'sources' | 'site'>) {
  const parts: Part[] = []
  let offset = 0
  for (const m of message.text.matchAll(token)) {
    const index = m.index!
    if (index > offset) parts.push({ kind: 'text', label: message.text.slice(offset, index) })
    const [raw, label, path, strong] = m
    if (strong) parts.push({ kind: 'strong', label: strong })
    else if (!path || /^https?:\/\//i.test(path)) {
      const url = path ?? raw
      parts.push({
        kind: 'web',
        label: label ?? raw,
        target: /^https?:\/\//i.test(url) ? url : 'http://' + url,
      })
    } else if (/\.md$/i.test(path)) parts.push({ kind: 'md', label: label!, target: path })
    else {
      const source = message.sources?.findIndex((file) => file.path === path) ?? -1
      if (source >= 0 || message.site?.stopped)
        parts.push({ kind: 'source', label: label!, target: path, source })
      else parts.push({ kind: 'text', label: raw })
    }
    offset = index + raw.length
  }
  if (offset < message.text.length) parts.push({ kind: 'text', label: message.text.slice(offset) })
  return parts
}

export function previewNotice(apps: OpenWith, kind: 'web' | 'md', target: string) {
  return '模拟打开 · ' + apps[kind] + ' · ' + target + '。未启动外部应用。'
}
