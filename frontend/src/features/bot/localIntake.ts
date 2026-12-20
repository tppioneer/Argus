// Work only with the text that was pasted. Keep path spelling, case and separator
// style intact so the caller can look up the exact local session that produced it.
const remote = /(?:[a-z][\w+.-]*:\/\/|^\/\/|^\\\\|^www\.)/i
const md = /\.(?:md|markdown)$/i
const tokens = /"[^"]+"|'[^']+'|`[^`]+`|“[^”]+”|「[^」]+」|[^\s"'“”「」`，。；、,;！!（）()<>]+/g
const bullet = /^(?:[-*+•]\s+|\d{1,3}[.、)）]\s*|[（(]\d+[）)]\s*)/
function stripPaths(line: string, paths: Set<string>) {
  const standalone = line.replace(bullet, '')
  if (
    /^(?:[a-z]:[\\/]|~?\/|\.\.?[\\/])/i.test(standalone) &&
    md.test(standalone) &&
    !remote.test(standalone) &&
    !/[?#]/.test(standalone) &&
    standalone.match(/\.(?:md|markdown)\b/gi)?.length === 1
  ) {
    paths.add(standalone)
    return ''
  }
  let removed = false
  const kept = line.replace(tokens, (token) => {
    const quoted = /^["'“「`]/.test(token)
    const value = quoted ? token.slice(1, -1) : token.replace(/\.$/, '')
    if (!md.test(value) || remote.test(value)) return token
    // Separate an attached Chinese label or command from an absolute path.
    const path = quoted
      ? value
      : value
          .split('：')
          .at(-1)!
          .replace(/^[^\\/]*?(?=[a-z]:[\\/]|~\/|\.\.?[\\/])/i, '')
          .replace(/^(?:请|把|看|查看|分析|阅读|参考|文件|读取|追加|和|及|与|路径)+:?(?=\/)/, '')
    if (!path || remote.test(path) || /[?#]/.test(path) || /^\.(?:md|markdown)$/i.test(path))
      return token
    paths.add(path)
    removed = true
    return quoted ? '' : value.slice(0, -path.length)
  })
  if (!removed) return line
  const note = kept.replace(bullet, '').replace(/\s+/g, ' ').trim()
  if (!note || /^(?:[\s、，,；;:：。\[\]（）()]|和|及|与|以及)+$/.test(note)) return ''
  return note.replace(/[、，,；;:：]+$/, '').trim()
}

const titleLabel =
  /^(?:(?:请|帮我|先|请先)\s*)?(?:按(?:问题单?)?标题(?:分别|逐条)?(?:分析|排查)?(?:以下问题)?|(?:追加|分析|排查|新增)?(?:问题单?)?标题|(?:分析|排查)(?:以下|这些)?问题单?)[：:]\s*(.*)$/
const intro =
  /^(?:(?:帮我|请|先|请先)\s*)?(?:(?:按(?:问题单?)?标题(?:分别|逐条)?|分别|逐条)(?:分析|派发|排查)|(?:分析|排查)(?:以下|这\S{0,3}个|下列|这些)问题|(?:问题单?)?标题(?:如下)?$)/
const command =
  /^(?:(?:请先|请|帮我)\s*)?(?:追加(?:任务|单号|问题单|\s*DTS|\s*\d)|(?:查看|查询|汇总|报告|更新|当前|现在|执行|任务)?进度|汇总|暂停|恢复|取消|确认(?!按钮|弹窗|支付|框|页)|同意|批准|通过方案|开始修改|继续|请勿|不要|不改|别改|先别|先给|只分析|仅分析|先分析|按方案|按原方案|处理 DTS|DTS\s*\d|\d+$)|(?:进度如何|完成了吗|到哪了|[?？]$)/i

export function parseInput(text: string) {
  const paths = new Set<string>(),
    titles = new Set<string>(),
    note = []
  const lines = String(text ?? '')
    .split(/\r\n?|\n/)
    .map((s) => stripPaths(s.trim(), paths))
    .filter(Boolean)
  const explicit = lines.some(
    (line) => titleLabel.test(line.replace(bullet, '')) || intro.test(line.replace(bullet, '')),
  )
  const candidates = []
  for (const line of lines) {
    const clean = line.replace(bullet, '').trim()
    const label = clean.match(titleLabel)
    if (label) {
      const title = label[1].replace(bullet, '').trim()
      if (title && !command.test(title) && !remote.test(title)) titles.add(title)
      else if (title) note.push(line)
    } else if (intro.test(clean) || command.test(clean) || remote.test(clean) || !clean) {
      note.push(line)
    } else if (explicit) titles.add(clean)
    else candidates.push(clean)
  }
  // Bare single-line messages remain chat. Never infer an extra title list
  // from surrounding prose when the user has pasted file paths.
  if (!paths.size && candidates.length >= 2) {
    for (const clean of candidates) titles.add(clean)
  } else if (!explicit) return { paths: [...paths], titles: [], note: lines.join('\n') }
  return { paths: [...paths], titles: [...titles], note: note.join('\n') }
}

const sections = {
  title: ['标题', '问题标题', '问题单标题', '问题名称'],
  cause: ['根因', '问题根因', '根因分析', '原因分析', '问题原因', '原因'],
  plan: ['修改方案', '解决方案', '修复方案', '修改建议', '修复建议', '建议', '方案'],
  check: [
    '回归验证',
    '回归测试',
    '验证建议',
    '验证方法',
    '验证方案',
    '测试建议',
    '验证',
    '验证计划',
  ],
}
type Field = keyof typeof sections
const sectionMap = new Map<string, Field>()
for (const key of Object.keys(sections) as Field[]) {
  for (const name of sections[key]) sectionMap.set(name, key)
}
export function parseMarkdown(text: string) {
  const out = { title: '', cause: '', plan: '', check: '' }
  let current: Field | null = null,
    first = true
  for (const raw of String(text ?? '').split(/\r\n?|\n/)) {
    const line = raw.trim()
    if (!line) continue
    const heading = line.match(/^(#{1,6})\s*/)
    const clean = line
      .replace(/^#{1,6}\s*/, '')
      .replace(/\s+#+$/, '')
      .replace(/\*\*/g, '')
      .trim()
    const label = clean.replace(bullet, '').replace(/^[一二三四五六七八九十]+[、.]\s*/, '')
    const [, name, body] = label.match(/^([^:：]+?)(?:\s*[:：]\s*(.*))?$/) || []
    const section = sectionMap.get(name)
    if (section) {
      current = section === 'title' && body ? null : section
      if (body) out[section] += (out[section] ? '\n' : '') + body
    } else if (heading) {
      if (!out.title && (first || heading[1] === '#')) out.title = clean
      current = null
    } else if (current) {
      out[current] += (out[current] ? '\n' : '') + line
      if (current === 'title') current = null
    } else if (
      first &&
      !/^(?:项目|来源|会话|单号|作者|时间|状态|日期|工作区|分支)\s*[:：]/.test(clean)
    )
      out.title = clean
    first = false
  }
  return out
}
