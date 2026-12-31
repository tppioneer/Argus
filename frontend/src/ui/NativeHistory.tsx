import { useDirectory } from '../client/directory.js'
import { CodexSources, sourceName, type Origin } from './CodexSources.js'
import { useState } from 'react'
import { History } from 'lucide-react'
import { host } from '../client/projectBots.js'

type Row = {
  Origin?: Origin
  Token: string
  Project: string
  Title: string
  Updated: string
  Coverage: string
}
export function NativeHistory({
  agent,
  program,
  project,
  mock = false,
}: {
  agent: string
  program: string
  project: string
  mock?: boolean
}) {
  const [all, scope] = useState(false)
  const [rows, list] = useState<Row[]>([])
  const [source, selectSource] = useState('')
  const [picked, pick] = useState<string[]>([])
  const [busy, lock] = useState(false)
  const [note, tell] = useState('')
  const directory = useDirectory()
  const ready = mock || directory.supports(agent, 'history')
  async function run(link: boolean) {
    lock(true)
    tell('')
    let count = 0
    try {
      if (link) {
        selectSource('')
        for (const token of picked) {
          if (!mock) await host<string>('LinkNative', token)
          count++
          pick((prev) => prev.filter((k) => k !== token))
          list((prev) => prev.filter((r) => r.Token !== token))
        }
        tell((mock ? '模拟 · ' : '') + '已关联 ' + count + ' 个会话，可在项目历史中打开。')
      } else {
        pick([])
        list([])
        selectSource('')
        const found = mock
          ? [
              {
                Token: 'demo',
                Title: '分析构建记录',
                Project: '模拟项目',
                Updated: '',
                Coverage: 'full',
              },
            ]
          : await host<Row[]>('DiscoverNative', agent, program, all ? '' : project)
        list(found)
        if (!found.length) tell('未找到当前范围内可关联的会话。')
      }
    } catch (e) {
      tell((count ? '已关联 ' + count + ' 个。' : '') + String(e))
    } finally {
      lock(false)
    }
  }
  return (
    <section className="native-history">
      <h3>
        <History size={16} />
        原生历史会话
      </h3>
      <div className="pref-group">
        <div className="pref-row">
          <div className="scope-segment">
            {['当前项目', '所有已添加项目'].map((label, i) => (
              <button
                key={i}
                disabled={busy}
                aria-pressed={all === !!i}
                onClick={() => {
                  scope(!!i)
                  list([])
                  selectSource('')
                  pick([])
                  tell('')
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            className="guide"
            disabled={!ready || busy || (!mock && (!program || (!all && !project)))}
            onClick={() => void run(false)}
          >
            {busy ? '处理中…' : '查找会话'}
          </button>
        </div>
        {!!rows.length && (
          <>
            {agent === 'codex' && !mock && (
              <CodexSources
                origins={rows.map((r) => r.Origin)}
                busy={busy}
                value={source}
                select={(key) => {
                  selectSource(key)
                  pick([])
                }}
              />
            )}
            <div className="native-choices">
              {rows
                .filter((r) => !source || r.Origin?.Key === source)
                .map((r) => (
                  <label key={r.Token}>
                    <input
                      type="checkbox"
                      disabled={busy}
                      checked={picked.includes(r.Token)}
                      onChange={(e) =>
                        pick(
                          e.target.checked
                            ? [...picked, r.Token]
                            : picked.filter((k) => k !== r.Token),
                        )
                      }
                    />
                    <span>
                      {r.Title}
                      <small>
                        {[
                          r.Project,
                          sourceName(r.Origin),
                          r.Updated,
                          r.Coverage === 'full' ? '可回看与续聊' : '可续聊 · 较早消息未展示',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </small>
                    </span>
                  </label>
                ))}
            </div>
          </>
        )}
      </div>
      {!!rows.length && (
        <button
          className="product-action"
          disabled={busy || !picked.length}
          onClick={() => void run(true)}
        >
          关联所选会话（{picked.length}）
        </button>
      )}
      <small role="status">
        {note ||
          (!ready
            ? '此通道将在后续版本开放。'
            : mock
              ? '仅演示选择流程。'
              : agent === 'agy'
                ? '使用 agy 默认会话库和独立只读设置，查找时核对原生会话授权。'
                : '手动关联原会话。续聊前请先结束原端操作。')}
      </small>
    </section>
  )
}
