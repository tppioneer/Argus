import { useState } from 'react'
import { Pencil, Plus, Search } from 'lucide-react'
import { agentName, type Agent } from '../client/agents.js'
import { currentBot, profiles } from '../client/bots.js'
import type { Session, BotInstruction } from '../contracts/argus.js'
import { Dialog } from './Controls.js'
import { AgentIcon } from './Agent.js'
import { ArchivePreview } from './Library.js'
import { Dropdown } from './Dropdown.js'
import type { Navigation } from './useNavigation.js'
import './catalog.css'
type Props = { nav: Navigation }
export function SearchAll({ nav }: Props) {
  const [query, search] = useState('')
  const [preview, show] = useState<Session>()
  const project = (id: string) => nav.state.projects.find((p) => p.id === id)?.name ?? ''
  const term = query.trim().toLowerCase()
  const hits = nav.state.sessions.filter((s) =>
    [
      project(s.projectId),
      s.title,
      agentName(s.agentId),
      ...s.messages.map((m) => m.text),
      ...s.reports.map((r) => r.path),
    ].some((v) => v.toLowerCase().includes(term)),
  )
  if (preview) return <ArchivePreview nav={nav} session={preview} close={() => show(undefined)} />
  return (
    <Dialog title="搜索会话" close={nav.close}>
      <label className="catalog-query">
        <Search size={17} />
        <input
          type="search"
          autoFocus
          aria-label="跨项目搜索"
          placeholder="按项目、会话、消息或报告路径查找"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
      </label>
      <div className="catalog-results">
        {hits.map((s) => (
          <button
            key={s.id}
            disabled={nav.disabled}
            onClick={() => (s.history ? show(s) : nav.locate(s))}
          >
            <AgentIcon id={s.agentId} />
            <span>
              <strong>{s.title}</strong>
              <small>
                {project(s.projectId)} · {agentName(s.agentId)} · {s.id}{' '}
                {s.archived ? ' · 已归档' : s.history ? ' · 历史会话' : ''}
              </small>
            </span>
          </button>
        ))}
        {!hits.length && <p>没有找到匹配的会话。</p>}
      </div>
    </Dialog>
  )
}
export function ProjectName({ nav, edit = false }: Props & { edit?: boolean }) {
  const [name, set] = useState(edit ? (nav.project?.name ?? '') : '')
  return (
    <Dialog title={edit ? '项目显示名称' : '新建模拟项目'} close={nav.close} busy={nav.busy}>
      <form
        className="catalog-form"
        onSubmit={(e) => {
          e.preventDefault()
          if (name.trim()) nav.projectName(name, edit ? nav.project?.id : undefined)
        }}
      >
        <label>
          项目名称
          <input autoFocus value={name} maxLength={48} onChange={(e) => set(e.target.value)} />
        </label>
        <small>仅更新本地模拟项目，不创建或移动磁盘目录。</small>
        <footer>
          <button type="button" onClick={nav.close}>
            取消
          </button>
          <button className="primary" disabled={nav.disabled || !name.trim()}>
            {edit ? '保存名称' : '创建项目'}
          </button>
        </footer>
      </form>
    </Dialog>
  )
}
function CreateBot({ nav, close }: Props & { close: () => void }) {
  const [name, set] = useState('')
  const [host, pick] = useState<Agent>('codex')
  const [tab, select] = useState(0)
  const [instructions, change] = useState<BotInstruction[]>([
    { text: '', tools: [] },
    { text: '', tools: [] },
  ])
  const selected = instructions[tab]!
  const update = (next: BotInstruction) =>
    change(instructions.map((v, i) => (i === tab ? next : v)))
  const duplicate = profiles(nav.state).some((p) => p.name === name.trim())
  const agents: Agent[] = nav.state.openCode ? ['codex', 'opencode'] : ['codex']
  return (
    <Dialog title="创建 Bot" close={close} busy={nav.busy}>
      <div className="catalog-form">
        <label>
          Bot 名称
          <input
            autoFocus
            value={name}
            placeholder="例如 登录助手"
            maxLength={24}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        {duplicate && <small>这个名称已在使用。</small>}
        <b>宿主 Agent</b>
        <div className="bot-targets">
          {agents.map((id) => (
            <button key={id} aria-pressed={host === id} onClick={() => pick(id)}>
              <AgentIcon id={id} />
              {agentName(id)}
            </button>
          ))}
        </div>
        <details>
          <summary>高级选项 · MCP 与提示词</summary>
          <div className="bot-targets">
            {['宿主 Agent', '子 Agent'].map((label, i) => (
              <button key={i} aria-pressed={i === tab} onClick={() => select(i)}>
                {label}
              </button>
            ))}
          </div>
          <div className="bot-mcp">
            {['DTS', 'GitLab', 'GitHub', 'Jira'].map((name) => (
              <label key={name}>
                <input
                  type="checkbox"
                  checked={selected.tools.includes(name)}
                  onChange={(e) =>
                    update({
                      ...selected,
                      tools: e.target.checked
                        ? [...selected.tools, name]
                        : selected.tools.filter((t) => t !== name),
                    })
                  }
                />
                {name}
              </label>
            ))}
          </div>
          <label>
            提示词
            <textarea
              value={selected.text}
              placeholder={tab ? '分析后提交方案，等待确认。' : '只负责分发任务和汇总结果。'}
              onChange={(e) => update({ ...selected, text: e.target.value })}
            />
          </label>
          <small>配置仅保存在本地。模拟模式不连接 MCP 或向模型发送信息。</small>
        </details>
        <footer>
          <button onClick={close}>取消</button>
          <button
            className="primary"
            disabled={nav.disabled || !name.trim() || duplicate}
            onClick={() => nav.botAction({ type: 'createBot', name, host, instructions }, close)}
          >
            创建并开始对话
          </button>
        </footer>
      </div>
    </Dialog>
  )
}
function EditExamples({ nav, close }: Props & { close: () => void }) {
  const bot = currentBot(nav.state)
  const [examples, set] = useState(bot.examples)
  const [index, focus] = useState(0)
  const item = examples[index]!
  function update(field: string, value: string) {
    set(examples.map((e, i) => (i === index ? { ...e, [field]: value } : e)))
  }
  return (
    <Dialog title="编辑首页示例" close={close} busy={nav.busy}>
      <div className="catalog-form">
        <div className="bot-targets">
          {examples.map((_, i) => (
            <button key={i} aria-pressed={i === index} onClick={() => focus(i)}>
              示例 {i + 1}
            </button>
          ))}
        </div>
        <label>
          标题
          <input
            maxLength={14}
            value={item.title}
            onChange={(e) => update('title', e.target.value)}
          />
        </label>
        <label>
          卡片文案
          <input
            maxLength={44}
            value={item.text}
            onChange={(e) => update('text', e.target.value)}
          />
        </label>
        <label>
          填入消息
          <textarea
            value={item.input}
            onChange={(e) => update('input', e.target.value)}
            placeholder="留空时打开会话报告列表"
          />
        </label>
        <footer>
          <button onClick={close}>取消</button>
          <button
            className="primary"
            disabled={nav.disabled || examples.some((v) => !v.text.trim() || !v.title.trim())}
            onClick={() => nav.botAction({ type: 'saveExamples', id: bot.id, examples }, close)}
          >
            保存示例
          </button>
        </footer>
      </div>
    </Dialog>
  )
}
export function BotSelector({ nav }: Props) {
  const [mode, set] = useState<'edit' | 'create' | null>(null)
  const bot = currentBot(nav.state)
  const close = () => set(null)
  return (
    <>
      <Dropdown
        label="切换 Bot"
        heading="我的 Bot"
        options={profiles(nav.state).map((b) => ({
          value: b.id,
          label: b.name,
          description: '宿主 ' + agentName(b.host),
        }))}
        value={bot.id}
        busy={nav.disabled}
        select={(id) => nav.botAction({ type: 'chooseBot', id })}
      />
      <span>宿主</span>
      <AgentIcon id={bot.host} />
      {agentName(bot.host)}
      <button onClick={() => set('create')} aria-label="创建 Bot">
        <Plus size={15} />
        创建 Bot
      </button>
      <button onClick={() => set('edit')} aria-label="编辑示例">
        <Pencil size={14} />
        编辑示例
      </button>
      {mode === 'edit' && <EditExamples nav={nav} close={close} />}
      {mode === 'create' && <CreateBot nav={nav} close={close} />}
    </>
  )
}
