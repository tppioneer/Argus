import { SetupDestination, type SetupLog } from './SetupProgress.js'
import { useDirectory } from '../client/directory.js'
import { useEffect, useState } from 'react'
import {
  Check,
  Minus,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CornerDownRight,
  FolderSync,
  Info,
  RefreshCw,
  Search,
  X,
} from 'lucide-react'
import {
  type Picker,
  type Preview,
  type SyncProject,
  type SyncSource,
  names,
  ids,
  relative,
  showSourceGroups,
  unassignedCodexLabel,
  unassignedCodexHint,
} from '../client/subscriptions.js'
import { host } from '../client/projectBots.js'
import { livePort } from '../client/live.js'
import { nativeAgents } from '../client/capabilities.js'
import { AgentIcon } from './Agent.js'
import { Dialog } from './Controls.js'
import { Dropdown } from './Dropdown.js'
import './subscriptions.css'
const count = (arr: SyncSource[]) => arr.reduce((n, x) => n + x.Count, 0)
export function SyncPicker({
  trace,
  skipped,
  request,
  close,
  done,
  back,
}: {
  trace?: SetupLog
  skipped?: string
  request: Picker
  close: () => void
  done: (id: string) => Promise<void>
  back?: () => void
}) {
  const {product: owner, history} = useDirectory()
  const [data, set] = useState<Preview>(),
    [loading, load] = useState(true),
    [busy, lock] = useState(false),
    [err, fail] = useState('')
  const [checked, select] = useState<string[]>([]),
    [expanded, expand] = useState<string[]>([]),
    [auto, enable] = useState(true),
    [query, search] = useState(''),
    [agent, filter] = useState(''),
    [retry, again] = useState(0)
  const { project, folder, agents } = request,
    detail = !!(project || folder)
  const projects = data?.Projects ?? [],
    all = projects.flatMap((p) => p.Sources ?? []),
    picked = (list: SyncSource[]) => list.filter((x) => checked.includes(x.Token))
  useEffect(() => {
    let live = true
    load(true)
    fail('')
    async function query() {
      const list = agents ?? (await nativeAgents.discover()).map((i) => i.Agent)
      if (back && !list.length) {
        if (live) set({ Scan: '', Projects: [], Issues: [] })
        return
      }
      const prefs = await host<{ Products?: Record<string, { Disconnected?: boolean }> }>(
        'Preferences',
      )
      const selected = [
        ...new Set(
          list
            .filter((a) => !prefs.Products?.[owner(a)]?.Disconnected)
            .map(history).filter((id):id is string=>!!id),
        ),
      ]
      if (!live) return
      const res = await host<Preview>('DiscoverSync', {
        Agents: selected,
        Project: project || '',
        Folder: folder?.Token || '',
      })
      if (!live) return
      set(res)
      const first = res.Projects?.[0]
      if (detail && first) {
        enable(first.Auto)
        const list = first.Sources ?? []
        const codexParts = list.filter((s) => s.Agent === 'codex')
        expand(showSourceGroups('codex', codexParts) ? [first.Directory + 'codex'] : [])
        const initial: string[] = []
        for (const a of ids(list)) {
          const parts = list.filter((s) => s.Agent === a)
          if (!showSourceGroups(a, parts)) {
            if (!first.ID || !project || parts.some((x) => x.Selected))
              initial.push(...parts.map((s) => s.Token))
          } else {
            initial.push(
              ...parts.filter((x) => x.Selected || !first.ID || !project).map((s) => s.Token),
            )
          }
        }
        select(initial)
      }
    }
    void query()
      .catch((e) => live && fail(String(e)))
      .finally(() => live && load(false))
    return () => {
      live = false
    }
  }, [request, retry, agents, detail, folder, project])
  function toggle(k: string) {
    expand((v) => (v.includes(k) ? v.filter((x) => x !== k) : [...v, k]))
  }
  function box(list: SyncSource[], label: string) {
    const full = picked(list).length === list.length,
      some = !!picked(list).length
    return (
      <button
        className="sc-box"
        aria-label={label}
        role="checkbox"
        aria-checked={full ? true : some ? 'mixed' : false}
        onClick={() =>
          select((v) =>
            full
              ? v.filter((k) => !list.some((s) => s.Token === k))
              : [...new Set([...v, ...list.map((s) => s.Token)])],
          )
        }
      >
        {full ? <Check /> : some ? <Minus /> : null}
      </button>
    )
  }
  function sources(p: SyncProject) {
    const list = p.Sources ?? []
    return ids(list).map((a) => {
      const parts = list.filter((s) => s.Agent === a),
        key = p.Directory + a,
        grouped = showSourceGroups(a, parts),
        opened = grouped && expanded.includes(key),
        n = picked(parts).length
      return (
        <div className="sc-source" key={key}>
          <div className="sc-line">
            {box(parts, names[a] || a)}
            <b>
              <AgentIcon id={a} />
              {names[a]}
            </b>
            {grouped ? (
              <button className="sc-link" onClick={() => toggle(key)}>
                {parts.length} 个原生分组 {opened ? <ChevronUp /> : <ChevronDown />}
              </button>
            ) : a !== 'codex' ? (
              <small>
                {parts[0]?.Kind === 'native' ? '原生项目 · ' : ''}
                {parts[0]?.Label}
              </small>
            ) : null}
            <small className="sc-right">
              {grouped && n && n !== parts.length ? count(picked(parts)) + ' / ' : ''}
              {count(parts)} 条
            </small>
          </div>
          {opened &&
            parts.map((s) => {
              const unassigned = s.Kind === 'unassigned'
              const label = unassigned ? unassignedCodexLabel : s.Label
              return (
                <div className="sc-group-wrap" key={s.Token}>
                  <div className="sc-group" title={unassigned ? unassignedCodexHint : undefined}>
                    <CornerDownRight />
                    {box([s], label)}
                    <span>{label}</span>
                    <small className="sc-right">{s.Count} 条</small>
                  </div>
                  {unassigned && <p className="sc-group-hint">{unassignedCodexHint}</p>}
                </div>
              )
            })}
        </div>
      )
    })
  }
  async function apply(local = false) {
    lock(true)
    fail('')
    try {
      const existing = projects[0]?.ID
      const id =
        local && folder
          ? existing ||
            (await livePort.createProject(
              folder.Token,
              folder.Directory.split(/[\\/]/).pop() || '项目',
              'orbit',
            ))
          : await host<string>('ApplySync', {
              Scan: data?.Scan,
              Tokens: checked,
              Project: project || '',
              Folder: folder?.Token || '',
              Auto: auto,
            })
      await done(id)
    } catch (e) {
      fail(String(e))
      lock(false)
    }
  }
  const title = folder
    ? '同步这个目录的会话？'
    : project
      ? '管理同步来源'
      : back
        ? '选择要同步的项目'
        : '从 Agent 同步项目'
  if (back && agents?.length === 0)
    return (
      <Dialog custom title={title} busy={false} close={close}>
        <section className="sync-form narrow sc-first">
          <div className="sc-top">
            <div>
              <small>初次设置　 2 / 2</small>
              <h2>{title}</h2>
              <p>暂时没有可同步的 Agent，可先进入工作区。</p>
            </div>
            <button aria-label="关闭" className="sc-right" onClick={close}><X /></button>
          </div>
          <SetupDestination trace={trace} skipped={skipped} />
          <div className="sc-foot">
            <span className="sc-right" />
            <button className="sc-btn" onClick={back}>上一步</button>
            <button className="primary" onClick={close}>暂时跳过</button>
          </div>
        </section>
      </Dialog>
    )
  const visible = projects.filter(
    (p) =>
      (!agent || p.Sources?.some((s) => s.Agent === agent)) &&
      [p.Directory, p.Name, ...(p.Sources ?? []).map((s) => s.Label)]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  )
  return (
    <Dialog custom title={title} busy={busy} close={close}>
      <section className={'sync-form ' + (detail ? 'narrow' : '') + (back ? ' sc-first' : '')}>
        <div className="sc-top">
          {detail && (
            <div className="sc-symbol">
              <FolderSync />
            </div>
          )}
          <div>
            {back && <small>初次设置　 2 / 2</small>}
            <h2>{title}</h2>
            <p>
              {detail
                ? folder?.Directory || projects[0]?.Directory
                : '相同目录只显示一次。展开项目可以选择 Agent 和原生分组。'}
            </p>
          </div>
          <button aria-label="关闭" className="sc-right" disabled={busy} onClick={close}>
            <X />
          </button>
        </div>
        <SetupDestination trace={trace} skipped={skipped} />
        {!detail && (
          <>
            <div className="sc-filters">
              <label>
                <Search />
                <input
                  value={query}
                  placeholder="搜索项目、目录或分组"
                  onChange={(e) => search(e.target.value)}
                />
              </label>
              <Dropdown
                label="筛选项目来源"
                heading="来源"
                options={['', ...ids(all)].map((a) => ({
                  value: a || 'all',
                  label: names[a] || '全部 Agent',
                }))}
                value={agent || 'all'}
                busy={busy}
                select={(v) => filter(v === 'all' ? '' : v)}
              />
              <small className="sc-right">已发现 {projects.length} 个项目</small>
            </div>
            <div className="sc-grid sc-head">
              <span>项目</span>
              <span>关联 Agent</span>
              <span>会话</span>
              <span>最近活跃</span>
            </div>
          </>
        )}
        {detail && (
          <div className="sc-line sc-head">
            <b>{folder ? '找到 ' + ids(all).length + ' 个匹配来源' : '同步来源'}</b>
            <small className="sc-right">同步范围 · {count(picked(all))} 条会话</small>
          </div>
        )}
        <div className="sc-scroll">
          {loading ? (
            <p role="status">正在查找本机项目和会话…</p>
          ) : !visible.length ? (
            <p>未找到匹配的来源。请核对已接入的 Agent 和目录。</p>
          ) : (
            visible.map((p) => {
              const list = p.Sources ?? [],
                open = expanded.includes(p.Directory),
                selected = picked(list)
              return (
                <div key={p.Directory}>
                  {!detail && (
                    <div className={'sc-grid sc-project ' + (open ? 'expanded' : '')}>
                      <div>
                        {box(list, p.Name)}
                        <button aria-expanded={open} onClick={() => toggle(p.Directory)}>
                          {open ? <ChevronDown /> : <ChevronRight />}
                          <span>
                            <b>
                              {p.Name} {p.ID && <small>已添加</small>}
                            </b>
                            <small title={p.Directory}>{p.Directory}</small>
                          </span>
                        </button>
                      </div>
                      <div>
                        {ids(list).map((a) => (
                          <i title={names[a]} key={a}>
                            <AgentIcon id={a} />
                          </i>
                        ))}
                      </div>
                      <span className={selected.length ? 'sc-blue' : ''}>
                        {selected.length && selected.length !== list.length
                          ? count(selected) + ' / '
                          : ''}
                        {count(list)}
                      </span>
                      <small>{relative(p.Updated)}</small>
                    </div>
                  )}
                  {(detail || open) && sources(p)}
                </div>
              )
            })
          )}
          {detail && (
            <p className="sc-note">
              <Info />
              {folder
                ? '只匹配当前目录。也可以仅打开文件夹，稍后再同步。'
                : '取消勾选后停止更新该来源，已同步的会话会保留。'}
            </p>
          )}
        </div>
        {err || data?.Issues?.length || (!loading && !all.length) ? (
          <div role="status" className="sc-warn">
            {err || data?.Issues?.join('　')}{' '}
            <button
              className="sc-link"
              disabled={loading || busy}
              onClick={() => {
                select([])
                again(retry + 1)
              }}
            >
              重新查找
            </button>
          </div>
        ) : null}
        <div className="sc-auto">
          <div className="sc-symbol">
            <RefreshCw />
          </div>
          <div>
            <b>自动同步</b>
            <small>
              {auto ? '所选来源有新会话时，自动更新项目列表。' : '只同步本次选择，之后可手动刷新。'}
            </small>
          </div>
          <button
            role="switch"
            aria-label="自动同步"
            aria-checked={auto}
            className="sc-switch sc-right"
            onClick={() => enable(!auto)}
          >
            <i />
          </button>
        </div>
        <div className="sc-foot">
          {folder ? (
            <button className="sc-link" disabled={busy} onClick={() => void apply(true)}>
              仅打开目录
            </button>
          ) : (
            <small>
              {project ? (
                '已选 ' + ids(picked(all)).length + ' 个来源'
              ) : (
                <>
                  已选 <b>{projects.filter((p) => picked(p.Sources ?? []).length).length}</b>{' '}
                  个项目，<b>{count(picked(all))}</b> 条会话
                </>
              )}
            </small>
          )}
          <span className="sc-right" />
          {!folder && (
            <button className="sc-btn" disabled={busy} onClick={back || close}>
              {back ? '上一步' : '取消'}
            </button>
          )}
          <button
            className="primary"
            disabled={
              busy ||
              (!back && !project && !checked.length) ||
              (!back && loading) ||
              (!back && !data)
            }
            onClick={() => (back && !checked.length ? close() : void apply())}
          >
            {busy
              ? '正在保存…'
              : folder
                ? '添加并同步'
                : project
                  ? '保存更改'
                  : back && !checked.length
                    ? '暂时跳过'
                    : '同步项目'}
          </button>
        </div>
      </section>
    </Dialog>
  )
}
