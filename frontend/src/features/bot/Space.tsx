import { enterToSend } from '../../components/chat/enterToSend'
import { useFocusMode } from '../../components/shell/preferences'
import {
  QuietContext,
  Quiet,
  Menu,
  BotSummary,
  Project,
  Result,
  Modal,
  logo,
  defaultBot,
  stats,
} from './Relay'
import { WinBar, link } from '../../components/shell/Windows'
import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  ChevronRight,
  History,
  MessageSquarePlus,
  Network,
  Paperclip,
} from 'lucide-react'
import { agent } from './taskTypeConfig'
import { BotSwitch, TaskChoices, firstSelection } from './BotFlow'
import { analyses } from './analysisFixtures'
import { projectName } from './relayLogic'
import { guardrailsEnabled } from '../guardrails/config'
import { mayContinue } from './guardedRoutes'
import { projects } from './hostPlan'
import type { Session, Analysis } from './dispatch'

import { HardDrive, Archive } from 'lucide-react'
import Reclaim, { initialState } from './Reclaim'

type ArchiveSample = Pick<Analysis, 'title' | 'projectId'> & Partial<Analysis>
const sample: ArchiveSample[] = [
  ...analyses.slice(0, 4),
  { ...analyses[4], projectId: 'nova' },
  { title: '导出 CSV 时列顺序错误', projectId: 'orbit', worker: 'Codex' },
  { title: '小屏幕下表头遮挡第一行', projectId: 'orbit', worker: 'Claude Code' },
  { title: '鉴权令牌刷新异常', projectId: 'nova', worker: 'OpenCode' },
]
const ids = ['S-1042', 'S-1046', 'S-1048', 'S-1050', 'S-1051', 'S-1052', 'S-1053', 'S-1054']
const records = sample.map((r, i) => {
  const worker = r.worker || 'OpenCode',
    name = r.model || ['GPT-5.4', 'Claude Sonnet 4.6'][i - 3] || 'GPT-5.4'
  const model = { name, icon: agent(worker)?.icon ?? '' }
  const id = ids[i],
    project = projectName(r.projectId) ?? ''
  const projectDir = r.projectId === 'orbit' ? 'orbit-web' : 'nova-api'
  const branch =
    'fix/' +
    [
      'order-retry',
      'logout',
      'tenant-cache',
      'order-filters',
      'upload-limit',
      'csv-columns',
      'table-header',
      'auth-refresh',
    ][i]
  return {
    ...r,
    projectId: r.projectId ?? '',
    id,
    sessionId: id,
    seq: i,
    model,
    childAgent: { name: worker },
    worker,
    project,
    projectDir,
    path: 'D:\\Argus\\worktrees\\' + projectDir + '\\' + id.toLowerCase(),
    branch,
    owner: 'argus',
    verified: true,
    locked: false,
    primary: false,
    status: i === 7 ? ('running' as const) : ('done' as const),
    phase: i === 7 ? ('fix' as const) : ('done' as const),
    merged: i <= 4,
    changes: i === 5 ? 2 : 0,
    ignored: 0,
    untracked: 0,
    sizeMB: [1600, 1400, 1300, 1100, 1000, 1500, 1200, 1100][i],
    archived: false,
    cleaned: false,
    info: {
      prompt: '按已确认的方案修复「' + r.title + '」，补充回归测试。',
      answer: r.result,
      hash: ['7b811c2', '90de719', '0a27c8f', 'dfac2be', '2ee8b7f'][i],
      source: r.files?.[0],
      test: r.files?.[1],
      n: r.tests,
      add: 21,
      del: 6,
      more: 17,
    },
    kind: i < 3 ? ('report' as const) : ('title' as const),
    history: [],
  }
})
type ArchiveRow = (typeof records)[number]
// Relay shows a model name, while the recovery view also needs its provider icon.
const summaryRows: Session[] = [records[3], records[6]].map((row) => ({
  ...row,
  worktree: { branch: row.branch, path: row.path },
  model: row.model.name,
  body: '',
  submitted: true,
  revision: 0,
}))
function canResume(row: ArchiveRow) {
  return !guardrailsEnabled || mayContinue({ ...row, model: row.model.name })
}

const story = {
  initialPaths: [],
  initialTitles: [sample[3], sample[6]].map((r) => r.title),
  note: '按标题分析以下问题，先给方案',
  skipped: [],
}
const groups: [string, number[]][] = [
  ['导出问题', [5]],
  ['订单筛选与表头问题', [3, 6]],
  ['订单与租户切换', [0, 2]],
]
function Demo() {
  const [state, set] = useState(() => initialState(records, 'batch-space'))
  const [page, go] = useState(location.hash === '#open' ? 'batch-space' : 'batch')
  const [dialog, show] = useState(location.hash === '#history')
  const quietState = useFocusMode()
  const [active, activate] = useState('')
  const [drafts, write] = useState<Record<string, string>>({})
  const [log, save] = useState<Record<string, string>>({})
  const current = state.rows.find((r) => r.id === active)
  const restricted = current && !canResume(current)
  const resume = (r: ArchiveRow) => {
    if (!r?.info?.hash) return
    activate(r.id)
    go('resume')
  }
  const send = () => {
    if (!current || current.archived || !canResume(current) || !drafts[active]?.trim()) return
    save({ ...log, [active]: drafts[active] })
    write({ ...drafts, [active]: '' })
  }
  const sessions = state.rows.filter((r) => !r.archived)
  const disk = state.rows.filter((r) => !r.cleaned)
  const size = (disk.reduce((n, r) => n + r.sizeMB, 0) / 1000).toFixed(1)
  return (
    <QuietContext.Provider value={quietState}>
      <div className="desk rl-desktop space-desktop">
        <div className="app">
          <WinBar
            group="我的 Bot"
            page={
              page === 'resume'
                ? '恢复会话'
                : page === 'batch'
                  ? '历史任务'
                  : page === 'batch-archive'
                    ? '已归档'
                    : '回收空间'
            }
          />
          <Menu
            view={page === 'resume' ? 'session' : 'bot'}
            focus={active}
            sessions={sessions}
            nav={(k) =>
              link(
                {
                  bot: 'bot.html',
                  new: 'modes.html#select',
                  search: 'thread.html#search',
                  inbox: 'thread.html#inbox',
                }[k],
              )
            }
            open={resume}
            newOne={() => link('modes.html#select')}
          />
          <div className="workspace">
            {page === 'batch' ? (
              <>
                <div className="topbar bs-top">
                  <BotSwitch
                    profiles={[defaultBot]}
                    current={defaultBot}
                    switchTo={() => {}}
                    create={() => {}}
                  />
                  <i />
                  <span className="qb-host">
                    宿主{logo('Codex', 16)}
                    <b>Codex</b>
                  </span>
                  <div className="push" />
                  <Quiet />
                  <i />
                  <button className="bs-history" onClick={() => show(true)}>
                    <History size={16} />
                    历史任务
                  </button>
                  <button className="bs-new">
                    <MessageSquarePlus size={16} />
                    新对话
                  </button>
                </div>
                <div className="bs-live">
                  <div className="bs-scroll rl-scroll">
                    <div className="bs-convo">
                      <BotSummary
                        thread={story}
                        rows={summaryRows}
                        botName="小汐"
                        open={() => {}}
                        preview={() => {}}
                        dispatch={() => {}}
                      />
                    </div>
                  </div>
                  <div className="bs-follow">
                    <div className="bs-composer rl-compose">
                      <textarea rows={2} placeholder="追加问题，或询问本次对话的进度…" />
                      <div className="bs-controls">
                        <button>
                          <Paperclip size={18} />
                        </button>
                        <i />
                        <TaskChoices
                          locked
                          value={{ ...firstSelection(), projectId: 'orbit' }}
                          change={() => {}}
                        />
                        <div className="push" />
                        <button className="bs-send" disabled>
                          <ArrowUp size={19} />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </>
            ) : page === 'resume' && current ? (
              <>
                <div className="topbar bs-top rl-session-head">
                  <button className="rl-back" onClick={() => go('batch-archive')}>
                    <ArrowLeft size={17} />
                    已归档会话
                  </button>
                  <i />
                  <Project id={current.projectId} />
                  <ChevronRight size={14} />
                  <strong>{current.title}</strong>
                  <div className="push" />
                  <Quiet />
                </div>
                <div className="bs-live">
                  <div className="bs-scroll rl-scroll">
                    <div className="bs-convo">
                      <div className="rl-session-line">
                        原会话 <code>{current.id}</code>
                        <i />
                        {current.branch}
                        <div className="push" />
                        <span>提交 {current.info.hash}</span>
                      </div>
                      <div className="bs-user">{current.info.prompt}</div>
                      <div className="rl-speaker">
                        {logo(current.worker, 22)}
                        <strong>{current.worker}</strong>
                        <span>{current.model.name}</span>
                      </div>
                      <Result row={current} />
                      {log[active] && (
                        <>
                          <div className="bs-user">{log[active]}</div>
                          <div className="rl-tip">
                            <CheckCircle2 size={15} />
                            已记录补充要求 · 离线演示
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="bs-follow">
                    {restricted ? (
                      <div className="rl-guard-block" role="status">
                        <span>原会话仅供查看。请在该项目新建内部会话，重新确认修改方案。</span>
                        <button
                          className="rl-soft rl-guard-resume"
                          onClick={() => {
                            const index = projects.findIndex((p) => p.id === current.projectId)
                            link('modes.html?project=' + index + '#select')
                          }}
                        >
                          新建内部会话
                        </button>
                      </div>
                    ) : (
                      <div className="rc-return-context">
                        <CheckCircle2 size={16} />
                        已定位到 {current.info.hash} 的验证结果，原会话和工作区已就绪。
                      </div>
                    )}
                    <div className="bs-composer rl-compose">
                      <textarea
                        onKeyDown={(event) => enterToSend(event, send)}
                        aria-label="在原会话中继续"
                        readOnly={restricted}
                        rows={2}
                        value={drafts[active] || ''}
                        onChange={(e) => write({ ...drafts, [active]: e.target.value })}
                        placeholder={restricted ? '原会话只读' : '在原会话中继续…'}
                      />
                      <div className="bs-controls">
                        {logo(current.worker)}
                        {current.worker}
                        <i />
                        {current.model.name}
                        <div className="push" />
                        <button
                          className="bs-send"
                          disabled={restricted || !drafts[active]?.trim()}
                          onClick={send}
                        >
                          <ArrowUp size={19} />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <Reclaim
                state={state}
                update={set}
                page={page}
                go={go}
                title="历史任务"
                preference={<Quiet />}
                resume={resume}
              />
            )}
          </div>
          {dialog && (
            <Modal title="历史任务" close={() => show(false)}>
              <div className="rl-modal-content">
                {groups.map(([title, idx]) => (
                  <button className="rl-history" key={title} onClick={() => show(false)}>
                    <Network size={17} />
                    <div>
                      <b>{title}</b>
                      <small>{stats(idx.map((i) => records[i]))}</small>
                    </div>
                    <ChevronRight size={15} />
                  </button>
                ))}
              </div>
              <footer>
                <HardDrive size={17} />
                <span>
                  {disk.length} 个工作区，共占用 {size} GB
                </span>
                <div className="push" />
                <button
                  className="rl-link"
                  onClick={() => {
                    show(false)
                    go('batch-archive')
                  }}
                >
                  <Archive size={15} />
                  已归档会话
                </button>
                <button
                  className="primary"
                  onClick={() => {
                    show(false)
                    go('batch-space')
                  }}
                >
                  回收空间
                  <ChevronRight size={14} />
                </button>
              </footer>
            </Modal>
          )}
        </div>
      </div>
    </QuietContext.Provider>
  )
}
createRoot(document.getElementById('root')!).render(<Demo />)
