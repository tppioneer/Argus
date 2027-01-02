import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, AlertCircle, LoaderCircle } from 'lucide-react'
import { host } from '../client/projectBots.js'
import { usable, type Installation } from '../client/capabilities.js'
import { supportsYolo } from '../client/access.js'
import { Dialog } from './Controls.js'
import { useDirectory } from '../client/directory.js'

export type SetupLog = ReturnType<typeof operation>
function operation(Flow: number, Operation: number) {
  const start = performance.now()
  return (Stage: string, Result: string, Agent = '', Count = 0, code = 0, since = start) => {
    const Millis = Math.round(performance.now() - since)
    if (window.wails)
      void host('SetupTrace', {
        Flow,
        Operation,
        Millis,
        Stage,
        Result,
        Agent,
        Count,
        Code: code,
      }).catch(() => {})
  }
}

type Row = { id: string; done?: boolean; info?: Installation }
export function useSetupProgress() {
  const [flow] = useState(() => crypto.getRandomValues(new Uint32Array(1))[0]!)
  const serial = useRef(0)
  const log = useRef(operation(flow, 0))
  const [rows, update] = useState<Row[]>([])
  const { labels } = useDirectory()
  function begin(stage: string, count: number) {
    const trace = operation(flow, ++serial.current)
    log.current = trace
    trace(stage, 'start', '', count)
    return trace
  }
  async function measure<T>(trace: SetupLog, stage: string, agent: string, work: () => Promise<T>) {
    const since = performance.now()
    trace(stage, 'start', agent)
    const waiting = window.setInterval(() => {
      trace(stage, 'waiting', agent, 0, 0, since)
      if (stage === 'scan') {
        trace('model', 'waiting', agent, 0, 0, since)
        trace('permission', 'waiting', agent, 0, 0, since)
      }
    }, 8000)
    try {
      const value = await work()
      trace(stage, 'ok', agent, Array.isArray(value) ? value.length : 0, 0, since)
      return value
    } catch (error) {
      const code = (error as { code?: unknown } | null)?.code
      trace(
        stage,
        'error',
        agent,
        0,
        typeof code === 'number' && Number.isSafeInteger(code) ? code : -1,
        since,
      )
      throw error
    } finally {
      window.clearInterval(waiting)
    }
  }
  async function scan(
    stage: string,
    ids: string[],
    inspect: (id: string) => Promise<Installation | undefined>,
  ) {
    const trace = begin(stage, ids.length)
    update(ids.map((id) => ({ id })))
    return Promise.all(
      ids.map(async (id) => {
        // ScanAgent is one native request covering discovery, model lookup
        // and supported access. Measure the shared wait only once.
        const since = performance.now()
        trace('model', 'start', id)
        trace('permission', 'start', id)
        const info = await measure(trace, 'scan', id, () => inspect(id)).catch(() => undefined)
        const active = !!info && usable(info)
        trace(
          'validate',
          active
            ? 'ok'
            : info?.MissingModel
              ? 'skipped'
              : info?.LoginAction
                ? 'login'
                : info?.ModelIssue
                  ? 'unavailable'
                  : !info?.Version
                    ? 'missing'
                    : 'blocked',
          id,
        )
        trace(
          'model',
          info?.MissingModel
            ? 'not_configured'
            : info?.ModelIssue
              ? 'unavailable'
              : info?.DefaultModel || info?.Models?.length
                ? 'configured'
                : active
                  ? 'local'
                  : info
                    ? 'empty'
                    : 'error',
          id,
          info?.Models?.length ?? 0,
          0,
          since,
        )
        trace(
          'permission',
          active
            ? supportsYolo(info, info.Agent)
              ? 'supported'
              : 'unsupported'
            : info
              ? 'unknown'
              : 'error',
          id,
          0,
          0,
          since,
        )
        update((old) => old.map((row) => (row.id === id ? { id, done: true, info } : row)))
        return info
      }),
    )
  }
  const complete = rows.filter((row) => row.done).length
  const progress = rows.length
    ? createPortal(
        <Dialog custom title="正在检测 Agent" busy close={() => {}}>
          <section className="setup-progress">
            <header>
              <LoaderCircle className="setup-spin" size={18} />
              <b>正在检测 Agent</b>
              <span role="status">
                {complete} / {rows.length}
              </span>
            </header>
            <progress max={rows.length} value={complete} aria-label="检测进度" />
            <ul>
              {rows.map(({ id, done, info }) => {
                const active = info && usable(info)
                const Icon = !done ? LoaderCircle : active ? Check : AlertCircle
                return (
                  <li key={id}>
                    <Icon
                      className={!done ? 'setup-spin' : active ? 'setup-ready' : ''}
                      size={16}
                    />
                    <b>{labels[id] || id}</b>
                    <span>
                      {!done
                        ? '正在检查模型和权限…'
                        : info?.MissingModel
                          ? '尚未配置模型'
                          : !active
                            ? '暂不可用'
                            : info.ModelIssue
                              ? '模型列表暂不可用'
                              : info.Models?.length
                                ? info.Models.length + ' 个模型'
                                : '沿用本机默认'}
                    </span>
                    <small>
                      {active
                        ? supportsYolo(info, info.Agent)
                          ? '支持完全访问'
                          : '不支持完全访问'
                        : '权限待核对'}
                    </small>
                  </li>
                )
              })}
            </ul>
            <footer>{complete === rows.length ? '正在核对结果…' : '检测不会自动更改权限。'}</footer>
          </section>
        </Dialog>,
        document.querySelector('.window') ?? document.body,
      )
    : null
  return { begin, log, measure, scan, progress, clear: () => update([]) }
}

export function SetupDestination({ trace, skipped }: { trace?: SetupLog; skipped?: string }) {
  useEffect(() => {
    trace?.('projects', 'shown')
  }, [trace])
  return skipped ? (
    <div className="sc-skip-note" role="status">
      已跳过 {skipped}，尚未配置模型。稍后可前往「设置 → Agent 与模型」配置。
    </div>
  ) : null
}
