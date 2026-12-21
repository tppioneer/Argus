import { useEffect, useState } from 'react'
import { Bot, Plus, ArrowUp, ArrowDown, FileText, ListChecks, Search } from 'lucide-react'
import type { LiveProject, LiveSession } from '../client/live.js'
import { host, newBot, emptyExample, type ProjectBot } from '../client/projectBots.js'
import { Dialog } from './Controls.js'
import { Dropdown } from './Dropdown.js'
import './project-bots.css'

type Props = {
  visible: boolean
  projects: LiveProject[]
  initial: string
  programs: string[]
  sessions: LiveSession[]
  pick: (p: string, s: string) => void
  folder: () => void
}
const icons = { 任务: ListChecks, 分析: Search, 资料: FileText }
export function ProjectBots(props: Props) {
  const { visible, projects, initial, programs, folder } = props
  const [all, list] = useState<ProjectBot[]>([])
  const [id, choose] = useState('')
  const [form, edit] = useState<ProjectBot>()
  const [role, tab] = useState<'Host' | 'Worker'>('Host')
  const [drafts, write] = useState<Record<string, string>>({})
  const [workers, worker] = useState<Record<string, string>>({})
  const [scope, show] = useState(false)
  const [busy, lock] = useState(false)
  const [error, report] = useState('')
  const bot = all.find((b) => b.ID === id) ?? all[0]
  const project = projects.find((p) => p.ID === bot?.ProjectID)
  useEffect(() => {
    if (visible)
      host<ProjectBot[]>('ProjectBots')
        .then(list)
        .catch((e) => report(String(e)))
  }, [visible])
  if (!visible) return null
  const options = programs.map((value, i) => ({
    value,
    label: 'Codex' + (programs.length > 1 ? ' ' + (i + 1) : ''),
    description: value,
  }))
  const create = () => {
    report('')
    tab('Host')
    edit(newBot(initial || projects.find((p) => p.Available)?.ID || '', programs[0] ?? ''))
  }
  async function save() {
    if (!form || busy) return
    lock(true)
    report('')
    try {
      const b = await host<ProjectBot>('SaveBot', form)
      list([b, ...all.filter((x) => x.ID !== b.ID)])
      choose(b.ID)
      edit(undefined)
    } catch (e) {
      report(String(e))
    } finally {
      lock(false)
    }
  }
  function example(i: number, delta: number) {
    if (!form) return
    const rows = [...form.Examples]
    const [item] = rows.splice(i, 1)
    if (item && delta) rows.splice(i + delta, 0, item)
    edit({ ...form, Examples: rows })
  }
  const key = bot?.ID ?? ''
  const draft = drafts[key] ?? ''
  const put = (value: string) => write({ ...drafts, [key]: value })
  return (
    <main className="project-bots">
      <div className="review-bar">
        <Bot size={20} />
        {bot ? (
          <Dropdown
            label="切换 Bot"
            heading="我的 Bot"
            value={key}
            options={all.map((b) => ({
              value: b.ID,
              label: b.Name,
              description: projects.find((p) => p.ID === b.ProjectID)?.Name,
            }))}
            busy={busy}
            select={choose}
          />
        ) : (
          <b>我的 Bot</b>
        )}
        <button onClick={create}>
          <Plus size={15} />
          创建 Bot
        </button>
      </div>
      {!form && error && <p role="alert">{error}</p>}
      {!bot ? (
        <div className="bot-welcome">
          <Bot size={42} />
          <h2>创建你的项目助手</h2>
          <p>每个 Bot 只处理一个项目。主控负责拆分任务和收集结果。</p>
          <button className="primary" onClick={create}>
            新建项目助手
          </button>
          <button onClick={folder}>打开本地项目</button>
        </div>
      ) : (
        <>
          <div className="bot-welcome">
            <Bot size={38} />
            <h2>{bot.Name} 可以帮你做什么？</h2>
            <p>{project?.Name} · 宿主 Codex</p>
            <div className="bot-cards">
              {bot.Examples.filter((x) => !x.Hidden).map((x, i) => {
                const Icon = icons[x.Icon as keyof typeof icons] ?? ListChecks
                return (
                  <button
                    key={i}
                    onClick={() =>
                      put(draft + (draft && !draft.endsWith('\n') ? '\n' : '') + x.Text)
                    }
                  >
                    <Icon size={19} />
                    <b>{x.Title}</b>
                    <small>{x.Text}</small>
                  </button>
                )
              })}
            </div>
            <button onClick={() => edit(bot)}>编辑示例</button>
          </div>
          <div className="review-input bot-input">
            <textarea
              aria-label="任务目标"
              placeholder="输入目标或点击示例填入草稿…"
              rows={3}
              value={draft}
              onChange={(e) => put(e.target.value)}
            />
            <div className="review-row">
              <button onClick={() => show(true)}>{project?.Name}</button>子 Agent
              <Dropdown
                label="子 Agent"
                heading="执行者"
                value={workers[key] ?? bot.Program}
                options={options}
                busy={false}
                select={(v) => worker({ ...workers, [key]: v })}
              />
            </div>
          </div>
        </>
      )}
      {scope && (
        <Dialog title="项目范围" close={() => show(false)}>
          <p>{project?.Directory}</p>只处理本项目。处理其他项目时，请切换或创建 Bot。
        </Dialog>
      )}
      {form && (
        <Dialog title={form.ID ? '编辑示例' : '创建 Bot'} close={() => edit(undefined)} busy={busy}>
          <div className="bot-form">
            {form.ID ? (
              <>
                {form.Examples.map((x, i) => {
                  const set = (patch: Partial<typeof x>) =>
                    edit({
                      ...form,
                      Examples: form.Examples.map((y, j) => (i === j ? { ...y, ...patch } : y)),
                    })
                  return (
                    <section key={i}>
                      <div className="review-row">
                        <Dropdown
                          label="示例图标"
                          heading="图标"
                          busy={false}
                          value={x.Icon}
                          options={Object.entries(icons).map(([value, Icon]) => ({
                            value,
                            label: value,
                            icon: <Icon size={15} />,
                          }))}
                          select={(Icon) => set({ Icon })}
                        />
                        <input
                          aria-label="示例标题"
                          value={x.Title}
                          onChange={(e) => set({ Title: e.target.value })}
                        />
                        <button aria-label="上移" disabled={!i} onClick={() => example(i, -1)}>
                          <ArrowUp size={16} />
                        </button>
                        <button
                          aria-label="下移"
                          disabled={i === form.Examples.length - 1}
                          onClick={() => example(i, 1)}
                        >
                          <ArrowDown size={16} />
                        </button>
                        <button onClick={() => set({ Hidden: !x.Hidden })}>
                          {x.Hidden ? '显示' : '隐藏'}
                        </button>
                        <button onClick={() => example(i, 0)}>删除</button>
                      </div>
                      <textarea
                        aria-label="示例内容"
                        value={x.Text}
                        onChange={(e) => set({ Text: e.target.value })}
                      />
                    </section>
                  )
                })}
                <button
                  onClick={() => edit({ ...form, Examples: [...form.Examples, emptyExample()] })}
                >
                  添加示例
                </button>
              </>
            ) : (
              <>
                <label>
                  名称
                  <input
                    aria-label="Bot 名称"
                    value={form.Name}
                    onChange={(e) => edit({ ...form, Name: e.target.value })}
                  />
                </label>
                <div className="review-row">
                  绑定项目
                  <Dropdown
                    label="绑定项目"
                    heading="已打开项目"
                    value={form.ProjectID}
                    options={projects
                      .filter((p) => p.Available)
                      .map((p) => ({ value: p.ID, label: p.Name, description: p.Directory }))}
                    busy={busy}
                    select={(ProjectID) => edit({ ...form, ProjectID })}
                  />
                </div>
                <div className="review-row">
                  宿主 Agent
                  <Dropdown
                    label="宿主 Agent"
                    heading="本机 Agent"
                    value={form.Program}
                    options={options}
                    busy={busy}
                    select={(Program) => edit({ ...form, Program })}
                  />
                </div>
                <details>
                  <summary>高级选项</summary>
                  <div className="review-row">
                    <button className={role === 'Host' ? 'active' : ''} onClick={() => tab('Host')}>
                      主控 Agent
                    </button>
                    <button
                      className={role === 'Worker' ? 'active' : ''}
                      onClick={() => tab('Worker')}
                    >
                      子 Agent
                    </button>
                  </div>
                  <label>
                    角色提示词
                    <textarea
                      value={form[role].Prompt}
                      onChange={(e) =>
                        edit({ ...form, [role]: { ...form[role], Prompt: e.target.value } })
                      }
                    />
                  </label>
                  <label>
                    外部 MCP 引用
                    <input
                      value={form[role].MCP}
                      placeholder="默认关闭 · 仅填服务名，不填密钥"
                      onChange={(e) =>
                        edit({ ...form, [role]: { ...form[role], MCP: e.target.value } })
                      }
                    />
                  </label>
                  <small>仅记录配置。当前连接不启用外部工具。</small>
                </details>
              </>
            )}
            {error && <p role="alert">{error}</p>}
            <div className="review-actions">
              <button disabled={busy} onClick={() => edit(undefined)}>
                取消
              </button>
              <button
                className="primary"
                disabled={busy || !form.Name.trim() || !form.Program}
                onClick={save}
              >
                保存
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </main>
  )
}
