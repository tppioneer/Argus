const el = (id) => document.getElementById(id)
const call = (method, ...args) =>
  window.wails.Call.ByName('argus.local/desktop/internal/acpdiag.Window.' + method, ...args)
const names = {
  program: '本机程序',
  initialize: 'ACP v1 握手',
  identity: '程序标识',
  version: '版本信息',
  resume: '恢复线程 · resume',
  load: '载入历史 · load',
  list: '会话列表 · list',
  image: '图片输入',
  mcp_http: 'HTTP MCP',
  mcp_sse: 'SSE MCP',
  new: '创建测试会话',
  models: '可见模型',
  default_model: '当前模型',
  effort: '推理选项',
  first: '第一轮回复',
  first_stream: '第一轮文本片段',
  restart: '重启并核对服务',
  restore: '恢复原线程',
  second: '第二轮回复',
  second_stream: '第二轮文本片段',
  memory: '随机短码回忆',
  usage: '用量数据',
  switch: '切换测试模型',
  reset: '复原初始模型',
  history: '列表找到测试线程',
}
const verdict = {
  passed: '通过',
  failed: '未通过',
  declared: '已声明',
  not_declared: '未声明',
  observed: '已观察',
  not_observed: '未观察到',
  single_chunk: '单段返回',
  acknowledged: '仅收到回执',
  unconfirmed: '待核对',
  completed: '检测完成',
  incomplete: '未完成',
  review: '需核对',
  cancelled: '已停止',
  timeout: '已超时',
}
const hints = {
  select_exe: '选择已安装的本机 EXE。',
  temp_directory: '检查临时目录权限。',
  launch_failed: '检查程序路径、启动参数及本机执行权限。',
  timeout: '检查登录、网络或启动耗时。',
  cancelled: '已停止，先前结果已保留。',
  authentication_required: '请先在原生客户端登录。',
  method_unavailable: '当前协议未开放此方法。',
  invalid_parameters: '原生程序未接受请求参数。',
  agent_error: 'Agent 报错，请在原客户端检查账号和配置。',
  protocol_error: '请核对是否为逐行 JSON 的 ACP 标准输出。',
  peer_closed: '进程退出或输出中断，请核对启动参数。',
  incompatible_version: '未协商到 ACP v1。',
  missing_thread: '未返回会话标识。',
  random_failed: '短码生成未完成。',
  no_restore: '未声明 resume 或 load，无法验证续聊。',
  identity_changed: '第二进程的服务标识发生变化。',
  thread_mismatch: '响应线程与请求不一致。',
  not_confirmed: '未能从配置回读确认模型。',
  not_in_page: '临时目录列表首页未看到测试线程。',
  choose_another: '目标需在可用列表中且不同于当前模型。',
  turn_incomplete: '未收到正常结束信号。',
  no_text: '未收到文本片段。',
  code_not_recalled: '模型没有复述短码，需进一步核对。',
  resume: '使用 session/resume',
  load: '使用 session/load',
}
const txt = (tag, text) => {
  const n = document.createElement(tag)
  n.textContent = text
  return n
}
function setStatus(text, cls = '') {
  el('status').textContent = text
  el('status').className = 'pill ' + cls
}
let busy = false
function controls() {
  const active = el('active').checked
  el('modelBox').hidden = !active
  el('target').hidden = !el('change').checked
  el('run').textContent = busy ? '停止检测' : active ? '开始主动验证' : '开始静态检测'
  el('run').className = busy ? '' : 'primary'
  el('settings').disabled = busy
  el('run').disabled = false
}
function render(data) {
  const local = data.local
  el('local').open = false
  el('local').hidden = !(local?.Name || local?.Version || local?.Models?.length)
  el('localInfo').textContent = local
    ? [
        local.Name,
        local.Version,
        local.Current ? '当前模型 · ' + local.Current : '',
        ...(local.Models || []),
      ]
        .filter(Boolean)
        .join('\n')
    : ''
  el('empty').hidden = true
  const rows = el('rows')
  rows.replaceChildren()
  setStatus(verdict[data.result], data.result)
  el('summary').textContent =
    (data.mode === 'active' ? '主动验证' : '静态检测') +
    ' · ' +
    (data.elapsedMs / 1000).toFixed(1) +
    ' 秒 · ' +
    data.prompts +
    ' 次消息请求'
  if (data.checks.some((c) => c.key === 'memory' && c.status === 'passed')) {
    el('summary').textContent += ' · 短码回忆通过'
  }
  for (const check of data.checks) {
    const { key, status, count, reason, elapsedMs } = check
    const header = {
      program: '本机与协议',
      identity: '协议声明 · 不代表已实测',
      new: '会话实测',
      restart: '跨进程续聊',
      switch: '可选模型验证',
      history: '历史发现',
    }[key]
    if (header) rows.append(txt('h3', header))
    const row = document.createElement('div')
    row.className = 'row'
    const title = txt('span', names[key] || key)
    let extra = hints[reason] || ''
    if (key.endsWith('_stream')) extra = count + ' 段 · 首段 ' + (elapsedMs || 0) + ' ms'
    else if (count != null) extra = count + ' 个（含当前模型）'
    else if (elapsedMs) extra += (extra ? ' · ' : '') + elapsedMs + ' ms'
    if (extra) title.append(txt('small', extra))
    const value = txt('b', verdict[status])
    value.className = status
    row.append(title, value)
    rows.append(row)
  }
  const firstProblem = rows.querySelector('.failed,.unconfirmed')
  if (firstProblem) firstProblem.scrollIntoView({ block: 'nearest' })
  else rows.parentElement.scrollTop = 0
  el('json').textContent = data.raw
  el('preview').disabled = el('save').disabled = false
  el('alert').textContent =
    data.mode === 'active'
      ? '已结束。请在原客户端核对新建的诊断会话。'
      : '握手完成，未验证登录、推理或工具授权。'
  if (data.result !== 'completed') el('alert').textContent = '已保留本次结果，可预览并导出。'
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
async function run() {
  busy = true
  controls()
  el('local').hidden = true
  el('localInfo').textContent = ''
  el('rows').replaceChildren()
  el('empty').hidden = false
  el('empty').className = 'busy'
  el('phase').textContent = '正在启动'
  el('detail').textContent = '正在使用临时工作目录'
  el('alert').textContent = ''
  el('summary').textContent = '等待 Agent 响应…'
  el('save').disabled = el('preview').disabled = true
  setStatus('检测中', 'declared')
  const active = el('active').checked
  const target = active && el('change').checked ? el('target').value.trim() : ''
  try {
    await call('Begin', el('path').value, el('args').value, active, target)
    for (;;) {
      const state = await call('Status')
      if (!state.Busy) {
        render({ ...JSON.parse(state.Preview), local: state.Local, raw: state.Preview })
        break
      }
      el('phase').textContent = names[state.Stage] || '正在启动'
      await sleep(250)
    }
  } catch {
    await call('Stop').catch(() => {})
    setStatus('无法开始', 'failed')
    el('phase').textContent = '请检查程序或启动参数'
    el('summary').textContent = '请选择本机 EXE 文件后重试'
    el('detail').textContent = '参数框只填写 Agent 所需的启动参数。'
  } finally {
    busy = false
    el('empty').className = ''
    controls()
  }
}
el('settings').onchange = controls
el('browse').onclick = async () => {
  try {
    const p = await call('Browse')
    if (p) el('path').value = p
  } catch {
    el('alert').textContent = '请粘贴本机 EXE 的完整路径。'
  }
}
el('run').onclick = async () => {
  if (busy) {
    el('run').disabled = true
    await call('Stop')
    return
  }
  if (!el('path').value.trim()) {
    el('alert').textContent = '请先选择 Agent 程序。'
    el('path').focus()
    return
  }
  if (!el('active').checked) {
    await run()
    return
  }
  if (el('change').checked && !el('target').value.trim()) {
    el('target').focus()
    el('alert').textContent = '请填写目标模型 ID。'
    return
  }
  el('changeNote').hidden = !el('change').checked
  el('consent').showModal()
}
el('back').onclick = () => el('consent').close()
el('confirm').onclick = () => {
  el('consent').close()
  void run()
}
el('preview').onclick = () => el('jsonDialog').showModal()
el('close').onclick = () => el('jsonDialog').close()
el('save').onclick = async () => {
  try {
    if (await call('Export')) el('alert').textContent = '脱敏报告已保存到所选位置。'
  } catch {
    el('alert').textContent = '导出未完成，请选择新的文件名和可写目录。'
  }
}
try {
  await import('/wails/runtime.js')
  if (!window.wails?.Call) throw Error()
  controls()
  el('alert').textContent = ''
} catch {
  el('alert').textContent = '未能加载桌面组件，请检查 WebView2 后重新启动。'
}
