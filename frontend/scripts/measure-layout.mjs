// Executed in the browser immediately after each standard screenshot. Positions
// use the same origin even for the chat workbench embedded in an iframe.
export function inspectLayout() {
  const frame = document.querySelector('iframe[data-argus-app]')
  const doc = frame?.contentDocument ?? document
  const offset = frame?.getBoundingClientRect() ?? { x: 0, y: 0 }
  const q = (n) => Math.round(n * 100) / 100
  const labels = {
    winBar: '窗口标题栏',
    sidebar: '侧栏',
    chat: '对话区',
    row: '会话条目',
    win: '窗口',
    app: '窗口',
    'app-shell': '应用外壳',
    workbench: '工作台',
    pane: '面板',
    search: '搜索框',
    segments: '会话切换',
    workspace: '工作区',
    hero: '项目标题',
    changes: '文件变更',
    composer: '消息输入区',
    question: '当前会话确认',
    'pc-reply': '并行对比确认',
    'rl-approval': '方案确认',
    'rl-feedback': '补充要求',
    'ap-layout': '设置中心',
    'ap-side': '设置分类',
    'ap-main': '设置内容',
    'ap-actions': '设置操作区',
    'dr-session': '新建会话',
    'qa-panel': '快捷操作对话框',
    'qa-wheel': '扇形菜单',
    'qa-fab': '悬浮球',
    'sp-lines': '源码行',
    'qa-summary': '交接内容',
    'rl-compose': '任务输入区',
    'rl-board': '任务面板',
    'six-steps': '六单处理阶段',
    'six-panel': '批次明细',
    'six-question': '业务决策',
    'six-adjust': '调整拆分',
    'six-task': '执行任务',
    'six-result': '按原单交付',
    'bs-start': 'Bot 起始页',
    inspect: '变更侧栏',
    'team-publish': '团队主控提交',
    titlebar: '标题栏',
    drawer: '预览面板',
    list: '列表',
    nav: '导航',
    'chat-scroll': '消息列表',
    'rr-art': '回复内容',
    'qa-prompt-text': '提交提示词',
    'qa-publish': '提交配置',
    'dr-input': '会话输入区',
    'qa-change-head': '变更摘要',
    controls: '列表工具栏',
    'ag-prefs': '设置弹窗',
    'composer-wrap': '输入区',
  }
  const candidates = []
  const unique = new Set()
  const priority =
    'dialog,[role=dialog],[role=menu],[role=listbox],.qa-wheel,.qa-panel,.qa-summary,.qa-fab,.sp-lines,.rr-art,.qa-prompt-text,.rl-board,.drawer,.toast,.inspect,.team-publish,.composer,.question,.pc-reply,.rl-approval,.rl-feedback,.six-question,.dr-input,.qa-received,.rc-menu,.rc-cheer,.rl-question,.graph,[role=status]'
  const selectors =
    priority +
    ',header,footer,aside,main,nav,section,h1,h2,h3,button,select,input,textarea,pre,[role],[aria-label],div[class],form,table,img,figure'
  const active = doc.querySelector('dialog[open]')
  for (const el of doc.querySelectorAll(selectors)) {
    if (!(el instanceof doc.defaultView.HTMLElement)) continue
    const b = el.getBoundingClientRect()
    const x = b.left + offset.x,
      y = b.top + offset.y
    if (
      b.width < 8 ||
      b.height < 8 ||
      x < -0.1 ||
      y < -0.1 ||
      x + b.width > innerWidth + 0.1 ||
      y + b.height > innerHeight + 0.1
    )
      continue
    const style = doc.defaultView.getComputedStyle(el)
    if (style.visibility !== 'visible' || style.opacity === '0' || el.closest('[hidden]')) continue
    const tag = el.tagName.toLowerCase()
    const cls = [...el.classList]
    const key = cls.find((c) => labels[c])
    const role = el.getAttribute('role')
    const control = el.matches(
      'button,input,select,textarea,a,[role=button],[aria-pressed],[aria-selected],[aria-checked],h1,h2,h3',
    )
    if (!key && !control && !role && tag === 'div' && b.width < 104 && b.height < 58) continue
    const hit = doc.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)
    if (hit && !el.contains(hit) && !hit.contains(el) && !(active && !active.contains(el) && key))
      continue
    const compact = (t) => t?.replace(/\s+/g, ' ').trim().slice(0, 36)
    const tagLabel = {
      aside: '侧栏',
      header: '标题栏',
      nav: '导航',
      main: '主内容',
      footer: '底部操作',
      textarea: '消息输入',
      dialog: '弹窗',
    }
    const text = compact(
      el.getAttribute('aria-label') || el.getAttribute('title') || el.placeholder || el.alt,
    )
    const label =
      text || labels[key] || tagLabel[tag] || compact(el.innerText) || role || cls[0] || tag
    const selector =
      tag +
      cls
        .slice(0, 2)
        .map((c) => '.' + CSS.escape(c))
        .join('')
    const box = [x, y, b.width, b.height].map(q)
    const sig = box.join('/') + '|' + label
    if (unique.has(sig)) continue
    unique.add(sig)
    const state = {}
    if (el.matches(':disabled,[aria-disabled="true"]')) state.disabled = true
    if (el === doc.activeElement) state.focus = true
    for (const n of ['pressed', 'expanded', 'checked', 'selected', 'current', 'readonly', 'busy']) {
      if (el.hasAttribute('aria-' + n)) state[n] = el.getAttribute('aria-' + n)
    }
    if (el.readOnly) state.readOnly = true
    const score =
      (el.matches(priority) ? 12 : 0) +
      (active?.contains(el) ? 6 : 0) +
      (key ? 5 : 0) +
      (state.focus ? 4 : 0) +
      (control ? 2 : 0) +
      (el.matches('header,aside,main,nav,h1,h2') ? 3 : 0)
    const css = {
      font: style.fontFamily,
      size: style.fontSize,
      weight: style.fontWeight,
      line: style.lineHeight,
      color: style.color,
      background: style.backgroundColor,
      radius: style.borderRadius,
      padding: style.padding,
      gap: style.gap,
    }
    if (style.borderTopWidth !== '0px') css.border = style.borderTop
    if (style.boxShadow !== 'none') css.shadow = style.boxShadow
    if (style.backgroundImage.startsWith('linear-gradient(') && style.backgroundImage.length < 280)
      css.fill = style.backgroundImage
    candidates.push({
      score,
      label,
      selector,
      box,
      ...(role && { role }),
      ...(Object.keys(state).length && { state }),
      css,
    })
  }
  const elements = candidates
    .sort((a, b) => b.score - a.score)
    .slice(0, 110)
    .map(({ score, ...e }) => e)
  return {
    theme:
      doc.querySelector('dialog[open]')?.dataset.argusTheme ??
      doc.documentElement.dataset.theme ??
      'light',
    elements,
  }
}
