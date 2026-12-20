import type { InspectorView } from './Inspector.js'
import { useState } from 'react'
import { Files, FileCode2 } from 'lucide-react'
import type { Repair } from '../client/results.js'
import { verificationText } from '../client/results.js'
import { Dropdown } from './Dropdown.js'
import './results.css'

export function ResultSummary({
  history,
  open,
  active,
}: {
  history: Repair[]
  open: (v: InspectorView) => void
  active?: string
}) {
  const [selected, select] = useState('')
  const result = history.find((item) => item.turnId === (active ?? selected)) ?? history[0]
  if (!result) return null
  const { verification, report, turnId, changes, status } = result
  return (
    <section className="repair-summary" aria-label="修改结果">
      <div className="repair-heading">
        <Files size={17} />
        <strong>修改结果</strong>
        {history.length > 1 ? (
          <Dropdown
            label="修复记录"
            heading="本会话的修复"
            value={turnId}
            options={history.map((item) => ({
              value: item.turnId,
              label: '报告 v' + item.report.version + ' · ' + item.turnId,
              description: verificationText[item.verification.status],
            }))}
            busy={false}
            select={(id) => {
              select(id)
              if (active)
                open({
                  turnId: id,
                  tab: 'diff',
                  path: history.find((item) => item.turnId === id)?.changes[0]?.path ?? '',
                })
            }}
          />
        ) : (
          <span>
            报告 v{report.version} · {turnId}
          </span>
        )}
        <span className={'test-state ' + verification.status}>
          {verificationText[verification.status]}
        </span>
      </div>
      <div className="repair-origin">
        基线 {report.baseRevision} ·{' '}
        {status === 'waiting'
          ? '等待命令授权'
          : status === 'stopped'
            ? '修复已停止'
            : status === 'failed'
              ? '修复失败'
              : '模拟修复已完成'}{' '}
        · {changes.length} 个文件
      </div>
      {changes.length ? (
        <div className="repair-files">
          {changes.map((change) => (
            <button
              key={change.path}
              onClick={() => open({ turnId, path: change.path, tab: 'code' })}
            >
              <FileCode2 size={14} />
              {change.path}
            </button>
          ))}
        </div>
      ) : (
        <p>暂无变更</p>
      )}
      <div className="repair-actions">
        <button onClick={() => open({ turnId, path: changes[0]?.path ?? '', tab: 'diff' })}>
          查看差异
        </button>
        <button onClick={() => open({ turnId, path: changes[0]?.path ?? '', tab: 'verification' })}>
          查看验证输出
        </button>
      </div>
      {verification.output && <p className="repair-output">{verification.output}</p>}
    </section>
  )
}
