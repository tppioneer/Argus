type RecordRow = {
  no: string
  title: string
  group: string
  k: number
  note: string
  file: string
  route: string
  step: string
  staticOnly: boolean
  marks: [string, [number, number, number, number]][]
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
const measure = node('measure')
const element = node('element') as HTMLSelectElement
const screenImage = node('screen') as HTMLImageElement
const mark = node('mark')
function highlight() {
  const row = rows[current]
  const on = measure.getAttribute('aria-pressed') === 'true'
  mark.hidden = node('dimensions').hidden = !on
  measure.textContent = on ? '隐藏标注' : '查看标注'
  if (!on) return
  const [, [x, y, w, h]] = row.marks[element.selectedIndex]
  const scale = Math.min(screenImage.clientWidth / 1416, screenImage.clientHeight / 900)
  mark.style.left = (screenImage.clientWidth - 1416 * scale) / 2 + x * scale + 'px'
  mark.style.top = (screenImage.clientHeight - 900 * scale) / 2 + y * scale + 'px'
  mark.style.width = w * scale + 'px'
  mark.style.height = h * scale + 'px'
  node('bounds').textContent =
    (row.staticOnly ? '静态估算' : '实测') +
    ' · X ' +
    x +
    '   Y ' +
    y +
    '   ' +
    w +
    ' × ' +
    h +
    ' CSS px'
}
measure.onclick = () => {
  measure.setAttribute('aria-pressed', String(measure.getAttribute('aria-pressed') !== 'true'))
  highlight()
}
element.onchange = highlight
new ResizeObserver(highlight).observe(screenImage)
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
  element.replaceChildren(...row.marks.map(([name]) => new Option(name)))
  link('spec').href = (offline ? 'specs/' : './specs/') + row.no + '.json'
  element.selectedIndex = 0
  highlight()
  node('copy').hidden = row.staticOnly
  node('test').textContent = row.staticOnly
    ? '保留的静态参考图'
    : 'npm run visual -- --id ' + row.no
  const image = node('screen') as HTMLImageElement
  image.src = (offline ? 'screenshots/' : './reference/') + row.file
  image.alt = row.no + ' ' + row.title
  link('original').href = image.src
  const launch = link('launch')
  if (offline) {
    launch.href = 'prototypes/Argus-Windows.html#' + row.route
    launch.textContent = '打开交互原型'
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
  if (e.target === query || e.target === element || e.ctrlKey || e.altKey || e.metaKey) return
  if (e.key === 'ArrowLeft') move(-1)
  if (e.key === 'ArrowRight') move(1)
})
show()
