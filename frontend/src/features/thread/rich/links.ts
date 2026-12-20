export type LocalLink = { kind: 'file' | 'web'; label: string; target: string }

// Consume Markdown destinations as a unit, even when the scheme is unsupported.
// Bare targets start at a word separator, never in another URI or domain.
const candidates =
  /\[([^\]\r\n]{1,512})\]\((<[^<>\r\n]+>|[^()\r\n]+)\)|(?:^|(?<=[\s，。；：！？、（【「『“‘《]))[(<"']*((?:[a-z]:[\\/]|https?:\/\/|localhost:|\d{1,3}\.)[^\s，。；：！？、（）【】「」『』“”‘’《》<>"]+)/gi
const domain = /^(?:[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?\.)+[a-z]{2,63}$/i

function identify(value: string, label = value): LocalLink | undefined {
  if (/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(value + label)) return
  // Drive-qualified Windows paths only. Never interpret a UNC, device or file: URI.
  if (/^[a-z]:[\\/][^\\/]/i.test(value)) {
    const parts = value.slice(3).split(/[\\/]/)
    if (parts.some((part) => !part || /[<>:"|?*]|[. ]$/.test(part))) return
    return { kind: 'file', label, target: value }
  }
  // A strict authority avoids URL parsers' shorthand IPs, octal, and credentials.
  const address = /^(https?:\/\/)?([a-z\d.-]+)(?::(\d{1,5}))?([/?#][^\s\\<>"]*)?$/i.exec(value)
  if (!address) return
  const [, scheme, host, port, suffix = ''] = address
  if (!scheme && !port) return
  if (port && (+port < 1 || +port > 65535)) return
  if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(host)) {
    if (host.split('.').some((n) => +n > 255 || /^0\d/.test(n))) return
  } else if (host.toLowerCase() !== 'localhost') {
    if (!scheme || host.length > 253 || !domain.test(host) || !URL.canParse(value)) return
    // Keep a local endpoint disguised as the path of a different host inert.
    if (/^\/(?:localhost|(?:\d{1,3}\.){3}\d{1,3}):\d+/i.test(suffix)) return
  }
  return { kind: 'web', label, target: scheme ? value : 'http://' + value }
}

export function splitLinks(text: string): (string | LocalLink)[] {
  const parts: (string | LocalLink)[] = []
  let cursor = 0
  for (const match of text.matchAll(candidates)) {
    const [whole, label, destination, bare] = match
    const raw = bare?.replace(/[.,;!?')\]]+$/, '')
    const target = raw ?? (destination.startsWith('<') ? destination.slice(1, -1) : destination)
    const ref = identify(target, label)
    if (!ref) continue
    const index = match.index + (bare ? whole.length - bare.length : 0)
    if (cursor < index) parts.push(text.slice(cursor, index))
    parts.push(ref)
    cursor = index + (bare ? target.length : whole.length)
  }
  if (cursor < text.length) parts.push(text.slice(cursor))
  return parts
}
