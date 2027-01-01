import { useState } from 'react'
import type { LiveSession } from '../client/live.js'
import type { ProjectBot } from '../client/projectBots.js'
import { Dialog } from './Controls.js'
import { useBotPort } from './BotPort.js'
import './BotGroups.css'

export function GroupPreference({
  enabled,
  busy,
  change,
}: {
  enabled: boolean
  busy: boolean
  change: (on: boolean) => void
}) {
  return (
    <div className="bot-group-setting">
      <label>
        <input
          type="checkbox"
          checked={enabled}
          disabled={busy}
          onChange={(e) => change(e.target.checked)}
        />
        在支持的 Agent 中同步收纳子会话
      </label>
      <small>
        首次派发时创建 Codex 项目或 OpenCode 1.19.6 同仓父会话。关闭后新任务仅在 Argus
        收纳，已有归属不变。
      </small>
    </div>
  )
}

const labels: Record<string, string> = {
  codex: 'Codex',
  dsh: 'DSH',
  agy: 'Antigravity',
  zcode: 'ZCode',
  opencode: 'OpenCode',
  'opencode-acp': 'OpenCode ACP',
}
const states: Record<string, string> = {
  project: '原生项目',
  parent: '父会话',
  manual: '原端已调整',
  private: '桌面专库',
  pending: '待核对',
}
type Preview = { Token: string; Name: string; Thread: string }
export function BotGroups({
  bot,
  sessions,
  close,
  visit,
  saved,
}: {
  bot: ProjectBot
  sessions: LiveSession[]
  close: () => void
  visit: (p: string, id: string) => void
  saved: (b: ProjectBot) => void
}) {
  const host = useBotPort()
  const [busy, wait] = useState(false)
  const [notice, report] = useState('')
  const [preview, show] = useState<Preview & { id: string }>()
  const [moved, mark] = useState<string[]>([])
  const rows = sessions.filter((s) => s.BotOwner === bot.ID && !s.Archived)
  async function run(action: () => Promise<void>) {
    wait(true)
    report('')
    show(undefined)
    try {
      await action()
    } catch (e) {
      report(String(e))
    } finally {
      wait(false)
    }
  }
  return (
    <Dialog title={bot.Name + ' · 子会话收纳'} close={close} busy={busy}>
      <GroupPreference
        enabled={!!bot.NativeGroup}
        busy={busy}
        change={(enabled) =>
          void run(async () =>
            saved(await host<ProjectBot>('SetBotGrouping', bot.ID, bot.Revision, enabled)),
          )
        }
      />
      <p>{rows.length} 段未归档子会话 · 保留原执行目录和线程。原生最近列表仍可能显示子项。</p>
      {notice && <p role="status">{notice}</p>}
      {preview && (
        <div className="bot-group-setting">
          <strong>
            将原线程 {preview.Thread} 移入 {preview.Name}？
          </strong>
          <small>仅调整这段 Codex 会话的原生项目。必要时将创建项目。</small>
          <div className="review-row">
            <button onClick={() => show(undefined)}>取消</button>
            <button
              className="primary"
              onClick={() =>
                void run(async () => {
                  await host('ApplyBotGrouping', bot.ID, bot.Revision, preview.id, preview.Token)
                  mark([...moved, preview.id])
                  report('已核对原线程归属')
                })
              }
            >
              确认整理
            </button>
          </div>
        </div>
      )}
      <div className="bot-group-rows">
        {rows.map((s) => {
          const agent = s.Installation?.Agent || 'codex'
          const state = moved.includes(s.ID) ? 'project' : s.GroupState || 'local'
          return (
            <div key={s.ID} className="review-row">
              <button
                className="guide"
                title={s.Title}
                disabled={busy}
                onClick={() => {
                  close()
                  visit(s.ProjectID, s.ID)
                }}
              >
                {s.Title || '子任务'}
              </button>
              <small>
                {labels[agent] || agent} · {states[state] || '仅 Argus'}
              </small>
              {bot.NativeGroup && agent === 'codex' && state === 'local' && s.Thread && (
                <button
                  disabled={busy}
                  onClick={() =>
                    void run(async () =>
                      show({
                        ...(await host<Preview>('PreviewBotGrouping', bot.ID, bot.Revision, s.ID)),
                        id: s.ID,
                      }),
                    )
                  }
                >
                  预览整理
                </button>
              )}
            </div>
          )
        })}
      </div>
    </Dialog>
  )
}
