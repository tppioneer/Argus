import { InstallAdvice } from './InstallAdvice.js'
import { ToolMarket } from './ToolMarket.js'
import { useState, useEffect } from 'react'
import { Plus, History, ArrowLeft } from 'lucide-react'
import {
  changes,
  agentNames,
  type ToolReceipt,
  type ToolPlan,
  type ToolTarget,
} from '../client/extensions.js'
import { Dropdown } from './Dropdown.js'
import { Dialog } from './Controls.js'

type Props = {
  targets: ToolTarget[]
  mock: boolean
  project: string
  agent: string
  kind: string
  reload: () => void
}
export function ToolInstall({ targets, mock, project, agent, kind, reload }: Props) {
  const [market, browse] = useState(false)
  const [visible, open] = useState(false)
  const [records, log] = useState<ToolReceipt[]>([])
  const [recent, list] = useState(false)
  const [id, choose] = useState('')
  const t = targets.find((a) => a.ID === id)
  const [name, label] = useState('')
  const [source, edit] = useState('')
  const [mode, select] = useState('https')
  const [plan, preview] = useState<ToolPlan>()
  const [busy, wait] = useState(false)
  const [note, report] = useState('')
  function start(history = false) {
    browse(false)
    list(history)
    choose(agent || (targets.length === 1 || mock ? targets[0]?.ID : '') || '')
    label('')
    edit('')
    select(kind === 'plugin' ? 'plugin' : kind === 'skill' ? 'folder' : 'https')
    preview(undefined)
    report('')
    open(true)
  }
  useEffect(() => {
    let active = true
    if (visible && recent && id && !mock) {
      log([])
      changes
        .history(id)
        .then((r) => {
          if (active) log(r)
        })
        .catch(() => {
          if (active) report('记录读取失败')
        })
    }
    return () => {
      active = false
    }
  }, [id, recent, visible, mock])
  async function run(work: () => Promise<void>) {
    if (busy) return
    wait(true)
    report('')
    try {
      await work()
    } catch {
      report('无法完成操作，请核对名称、来源、版本及原端状态并重新预览。')
    } finally {
      wait(false)
    }
  }
  function inspect() {
    if (!t) return
    void run(async () => {
      const req = {
        Project: project,
        Target: t.ID,
        Name: name.trim(),
        Source: source.trim(),
        Kind: kind,
        Mode: mode,
        Action: 'install',
      }
      preview(
        mock
          ? {
              ...req,
              ID: crypto.randomUUID(),
              Summary: req.Source,
              Destination: '模拟用户目录',
              Route: '模拟安装',
              Notice: '不访问外部服务',
              Revision: 'mock',
              Expires: Date.now() / 1000 + 600,
            }
          : await changes.preview(req),
      )
    })
  }
  function maintain(r: ToolReceipt, action: string) {
    void run(async () => {
      const p = await changes.preview({
        Name: r.Name,
        Target: r.Target,
        Project: project,
        Kind: r.Kind,
        Mode: 'folder',
        Source: source,
        Previous: r.ID,
        Action: action,
      })
      preview(p)
      list(false)
    })
  }
  function confirm() {
    if (!t || !plan) return
    void run(async () => {
      const receipt = mock
        ? { ...plan, Target: t.ID, Checked: Date.now() / 1000, Status: '模拟 · 已登记' }
        : await changes.confirm(plan)
      log((old) => [receipt, ...old])
      preview(undefined)
      list(true)
    })
  }
  const modes =
    kind === 'plugin'
      ? [
          { value: 'plugin', label: '插件 · 已有市场' },
          { value: 'marketplace', label: '添加本机市场' },
        ]
      : kind === 'skill'
        ? [
            { value: 'folder', label: '本机文件夹' },
            { value: 'zip', label: 'ZIP' },
            { value: 'github', label: 'GitHub · 公开仓库' },
          ]
        : [
            { value: 'json', label: '导入 JSON' },
            { value: 'command', label: '命令 · npx -y' },
            { value: 'https', label: '远程 · HTTPS' },
            { value: 'npx', label: '按需运行 · npx' },
            { value: 'npm', label: '软件包 · 预装' },
          ]
  return (
    <div className="tool-actions">
      <button
        onClick={() => {
          start()
          browse(true)
        }}
      >
        工具市场
      </button>
      <button onClick={() => start(true)}>
        <History size={15} />
        操作记录
      </button>
      {
        <button className="primary" onClick={() => start()}>
          <Plus size={16} />
          {kind === 'plugin' ? '添加插件' : kind === 'skill' ? '安装技能' : '添加服务'}
        </button>
      }
      {visible && (
        <Dialog
          title={
            market
              ? '工具市场'
              : recent
                ? '操作记录'
                : kind === 'plugin'
                  ? '添加插件'
                  : kind === 'skill'
                    ? '安装技能'
                    : '添加服务'
          }
          busy={busy}
          close={() => {
            open(false)
            reload()
          }}
        >
          <div className="install-form">
            {!t && (
              <small role="status">
                {targets.length
                  ? '请选择要操作的原生安装实例。'
                  : '尚未发现可用安装实例，请先核对 Agent 接入。'}
              </small>
            )}
            {!plan && (
              <Dropdown
                label="安装目标"
                triggerLabel={!t ? '选择安装实例' : undefined}
                heading="安装目标"
                value={id}
                options={targets.map((a) => ({
                  value: a.ID,
                  label: agentNames[a.Agent] + ' · ' + a.Source + ' · ' + a.ID.slice(0, 5),
                }))}
                busy={busy}
                select={choose}
              />
            )}
            {market ? (
              <ToolMarket
                key={id}
                id={id}
                project={project}
                mock={mock}
                kind={kind}
                pick={(r) => {
                  select(r.Mode)
                  edit(r.Source)
                  label(r.Name.split('/').pop() ?? '')
                  browse(false)
                }}
              />
            ) : !t ? null : recent ? (
              <>
                <button
                  onClick={() =>
                    void run(async () => {
                      if (!mock) await changes.clear()
                      report('市场缓存已清除，原端未改变')
                    })
                  }
                >
                  清除市场缓存
                </button>
                {!records.length && <p>此目标暂无记录</p>}
                {records
                  .filter((r) => r.Target === id)
                  .map((r) => (
                    <div key={r.ID}>
                      <b>{r.Name}</b> · {r.Status}
                      <button
                        disabled={busy}
                        onClick={() =>
                          void run(async () => {
                            const next = mock
                              ? { ...r, Status: '模拟 · 已复查' }
                              : await changes.check(r)
                            log((old) => old.map((a) => (a.ID === r.ID ? next : a)))
                          })
                        }
                      >
                        复查
                      </button>
                      {r.Owned &&
                        records.find((v) => v.Owned && v.Name === r.Name && v.Kind === r.Kind)
                          ?.ID === r.ID && (
                          <details>
                            <summary>维护</summary>
                            {r.Kind === 'skill' && r.Action !== 'remove' && (
                              <>
                                <input
                                  placeholder="新版技能目录的绝对路径"
                                  value={source}
                                  onChange={(e) => edit(e.target.value)}
                                />
                                <button
                                  disabled={!source || busy}
                                  onClick={() => maintain(r, 'update')}
                                >
                                  预览更新
                                </button>
                              </>
                            )}
                            {r.Kind === 'skill' && ['remove', 'update'].includes(r.Action) && (
                              <button disabled={busy} onClick={() => maintain(r, 'restore')}>
                                预览还原
                              </button>
                            )}
                            {r.Kind === 'mcp' && t.Agent === 'agy' && (
                              <>
                                <button disabled={busy} onClick={() => maintain(r, 'enable')}>
                                  启用
                                </button>
                                <button disabled={busy} onClick={() => maintain(r, 'disable')}>
                                  停用
                                </button>
                              </>
                            )}
                            {r.Action !== 'remove' && (
                              <button disabled={busy} onClick={() => maintain(r, 'remove')}>
                                预览移除
                              </button>
                            )}
                          </details>
                        )}
                    </div>
                  ))}
                <p>{t.Guide}</p>
              </>
            ) : plan ? (
              <>
                <b>
                  {agentNames[t.Agent]} · {plan.Name} · {plan.Route}
                </b>
                <p>
                  {plan.Mode} · {plan.Summary}
                </p>
                <p>
                  {project ? '当前项目' : '用户级 · 影响原生客户端及共享此配置的安装'}
                  <br />
                  {plan.Destination}
                </p>
                <p>{plan.Notice}</p>
                {plan.Action === 'install' && (
                  <InstallAdvice id={plan.ID} targets={targets} mock={mock} />
                )}
                <small>
                  确认前会重新核对原端状态。原端可见性与会话运行需分别复查。十分钟内有效。
                </small>
                <footer>
                  <button disabled={busy} onClick={() => preview(undefined)}>
                    <ArrowLeft size={14} />
                    返回
                  </button>
                  <button className="primary" disabled={busy} onClick={confirm}>
                    {plan.Route === '原端引导'
                      ? '登记并查看引导'
                      : plan.Action === 'install'
                        ? '确认安装'
                        : '确认变更'}
                  </button>
                </footer>
              </>
            ) : (
              <>
                <label>
                  名称
                  <input value={name} onChange={(e) => label(e.target.value)} placeholder="docs" />
                </label>
                <Dropdown
                  label="发行方式"
                  heading="发行方式"
                  value={mode}
                  options={modes}
                  busy={busy}
                  select={(v) => {
                    select(v)
                    edit('')
                  }}
                />
                <label>
                  {kind === 'skill'
                    ? mode === 'github'
                      ? '仓库和目录 · owner/repo#skills/name'
                      : '本机绝对路径'
                    : '来源'}
                  <input
                    value={source}
                    onChange={(e) => edit(e.target.value)}
                    placeholder={
                      kind === 'plugin'
                        ? mode === 'marketplace'
                          ? '本机市场根目录'
                          : '市场名称'
                        : kind === 'skill'
                          ? mode === 'github'
                            ? 'owner/repo#skills/name'
                            : '包含 SKILL.md 的目录或 ZIP'
                          : mode === 'json'
                            ? '单个服务定义'
                            : mode === 'command'
                              ? 'npx -y package@1.2.3'
                              : mode === 'https'
                                ? 'https://example.org/mcp'
                                : 'package@1.2.3'
                    }
                  />
                </label>
                <small>请勿输入令牌和密码。登录请在原端完成。</small>
                <footer>
                  <button
                    className="primary"
                    disabled={busy || !name.trim() || !source.trim()}
                    onClick={inspect}
                  >
                    预览影响
                  </button>
                </footer>
              </>
            )}
            {note && <p role="alert">{note}</p>}
          </div>
        </Dialog>
      )}
    </div>
  )
}
