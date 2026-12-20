export type SourceFile = { path: string; content: string }
type SourcePart = string | { label: string; target: string }
export type SourceIndex = {
  resolve(target: string): SourceFile | undefined
  split(text: string): SourcePart[]
}

const normalize = (value: string) => value.replaceAll('\\', '/').toLowerCase()

// Match whole references, including unsupported Markdown destinations. A path
// at the end of a URL or inside another directory is never a bare filename.
const candidates =
  /\[([^\]\r\n]{1,512})\]\((<[^<>\r\n]+>|[^()\r\n]+)\)|(?:^|(?<=[\s，。；：！？、（【「『“‘《]))[(<"']*((?:\[[^\]\s]+\](?=[./\\])|[^\s，。；：！？、（）【】「」『』“”‘’《》<>"\[])+)/g

export function indexSources(files: readonly SourceFile[], projectRoot: string): SourceIndex {
  const root = normalize(projectRoot).replace(/\/+$/, '') + '/'
  const paths = new Map<string, SourceFile>()
  const names = new Map<string, SourceFile | undefined>()

  function key(path: string) {
    const absolute = /^[a-z]:\//.test(path)
    const relative = absolute ? path.slice(3) : path.replace(/^\.\//, '')
    if (
      /[<>:"|?*\p{Cc}\p{Bidi_Control}]/u.test(relative) ||
      relative.split('/').some((part) => !part || /[ .]$/.test(part))
    )
      return ''
    return absolute ? path : root + relative
  }

  // Index only supplied snapshots. Newer versions supersede an earlier
  // snapshot of the same path, but two directories can share a filename.
  for (const file of files) {
    const path = key(normalize(file.path))
    if (path) paths.set(path, file)
  }
  for (const [path, file] of paths) {
    const name = path.slice(path.lastIndexOf('/') + 1)
    names.set(name, names.has(name) ? undefined : file)
  }
  function resolve(target: string) {
    const path = normalize(target)
    return path.includes('/') ? paths.get(key(path)) : names.get(path)
  }

  function split(text: string) {
    const parts: SourcePart[] = []
    let start = 0
    for (const match of text.matchAll(candidates)) {
      const [whole, label, destination, bare] = match
      const target = bare
        ? bare.replace(/[.,;!?')\]]+$/, '')
        : destination.startsWith('<')
          ? destination.slice(1, -1)
          : destination
      if (!resolve(target)) continue
      const index = match.index + (bare ? whole.length - bare.length : 0)
      if (index > start) parts.push(text.slice(start, index))
      parts.push({ label: label ?? target, target })
      start = index + (bare ? target.length : whole.length)
    }
    if (start < text.length) parts.push(text.slice(start))
    return parts
  }

  return { resolve, split }
}
