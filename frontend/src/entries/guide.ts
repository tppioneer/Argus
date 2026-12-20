type RecordRow = {
  no: string
  title: string
  group: string
  k: number
  note: string
  file: string
  route: string
  step: string
}
const node = (id: string) => document.getElementById(id)!
const rows: RecordRow[] = JSON.parse(node('records').textContent!)
const query = node('query') as HTMLInputElement
const list = node('list')
const link = (id: string) => node(id) as HTMLAnchorElement
const offline = document.documentElement.hasAttribute('data-offline')
if (offline) node('catalog').remove()
let current = 0
function filter() {
  list.replaceChildren()
  let last = -1
  const term = query.value.trim().toLowerCase()
  for (const [index, row] of rows.entries()) {
    if (
      term &&
      ![row.no, row.title, row.group, row.note, row.step].join(' ').toLowerCase().includes(term)
    )
      continue
    if (row.k !== last) {
      const group = document.createElement('h2')
      group.textContent = String(row.k + 1).padStart(2, '0') + '　' + row.group
      list.append(group)
      last = row.k
    }
    const a = document.createElement('a')
    const number = document.createElement('span')
    number.textContent = row.no
    a.append(number, row.title)
    a.href = '#' + row.no
    if (index === current) a.setAttribute('aria-current', 'page')
    list.append(a)
  }
  if (last < 0) list.textContent = '没有匹配的画面'
}
function show() {
  current = Math.max(
    0,
    rows.findIndex((r) => r.no === location.hash.slice(1).toUpperCase()),
  )
  const row = rows[current]
  node('trail').textContent = row.group + '　/　' + row.no
  node('name').textContent = row.title
  node('note').textContent = row.note
  node('route').textContent = row.route
  node('path').textContent = row.step
  node('count').textContent = current + 1 + ' / ' + rows.length
  node('test').textContent = 'npm run visual -- --id ' + row.no
  const image = node('screen') as HTMLImageElement
  image.src = (offline ? 'screenshots/' : './reference/') + row.file
  image.alt = row.no + ' ' + row.title
  link('original').href = image.src
  const launch = link('launch')
  if (offline) {
    // The original portable prototype predates the optional enterprise samples.
    const guardrails = row.route.startsWith('/argus-guardrails.html#')
    launch.href = guardrails ? '../docs/GUARDRAILS.md' : 'prototypes/Argus-Windows.html'
    launch.textContent = guardrails ? '查看护栏演练说明 ↗' : '打开交互原型'
  } else {
    launch.href = '.' + row.route
    launch.textContent = '进入演练 ↗'
  }
  node('back').toggleAttribute('disabled', current === 0)
  node('next').toggleAttribute('disabled', current === rows.length - 1)
  filter()
  list.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' })
}
function move(delta: number) {
  const row = rows[current + delta]
  if (row) {
    query.value = ''
    location.hash = row.no
  }
}
node('back').onclick = () => move(-1)
node('next').onclick = () => move(1)
node('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(node('test').textContent!)
    node('copy').textContent = '已复制'
  } catch {
    const range = document.createRange()
    range.selectNodeContents(node('test'))
    getSelection()?.removeAllRanges()
    getSelection()?.addRange(range)
    node('copy').textContent = '按 Ctrl+C'
  }
  setTimeout(() => (node('copy').textContent = '复制命令'), 1700)
}
query.oninput = filter
addEventListener('hashchange', show)
addEventListener('keydown', (e) => {
  if (e.target === query || e.ctrlKey || e.altKey || e.metaKey) return
  if (e.key === 'ArrowLeft') move(-1)
  if (e.key === 'ArrowRight') move(1)
})
show()
