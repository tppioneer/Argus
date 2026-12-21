import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CornerDownRight,
  Eye,
  FileText,
  GitBranch,
  LockKeyhole,
  PencilLine,
  ShieldCheck,
  TriangleAlert,
} from 'lucide-react'
import { useState } from 'react'
import { robot, claude, projects } from './fixtures'
import { logo, pad, proj } from './marks'
import type { Task } from './queue'
type RoutingProps = {
  rows: Task[]
  proceed: (ids: number[], project: string) => void
  later: () => void
}
export function Routing({ rows, proceed, later }: RoutingProps) {
  const [target, choose] = useState(-1),
    [selected, select] = useState(rows.map((r) => r.n))
  const flip = (n: number) => select((a) => (a.includes(n) ? a.filter((k) => k !== n) : [...a, n]))
  return (
    <>
      <div className="decision-body">
        <div className="context-line">
          {logo(robot, 25)}小汐
          <ChevronRight size={13} />
          客户门户问题{pad}
          <span className="scope">
            <Eye size={13} />
            只读
          </span>
        </div>
        <h2>
          {rows.length > 1
            ? '这 ' + rows.length + ' 项都属于 Orbit Web 吗？'
            : '这项任务属于 Orbit Web 吗？'}
        </h2>
        <p>小汐仅处理 Orbit Web 的问题。请勾选属于本项目的任务。</p>
        <div className="targets">
          {rows.map((t) => (
            <button
              role="checkbox"
              aria-checked={selected.includes(t.n)}
              key={t.n}
              onClick={() => flip(t.n)}
            >
              <i>{selected.includes(t.n) && <Check size={13} />}</i>
              {t.title}
              {pad}
              <small>S-{t.n}</small>
            </button>
          ))}
        </div>
        <h4>分析范围</h4>
        <div className="pick" role="radiogroup">
          {projects.slice(0, 1).map((p, i) => (
            <button role="radio" aria-checked={target === i} key={p} onClick={() => choose(i)}>
              {proj(p)}
              {pad}
              <i />
            </button>
          ))}
        </div>
        <p className="guard">
          <ShieldCheck size={15} />
          只允许读取所选项目，修改需另行确认。
        </p>
      </div>
      <div className="decision-actions">
        <button data-decision="secondary" className="later" onClick={later}>
          稍后处理
        </button>
        {pad}
        <button
          className="primary assign"
          disabled={!selected.length || target < 0}
          onClick={() => proceed(selected, projects[target])}
        >
          开始 {selected.length} 项只读分析
          <ArrowRight size={15} />
        </button>
      </div>
    </>
  )
}
type PlanProps = {
  task: Task
  ver: number
  stale: boolean
  renew: () => void
  approve: (ver: number) => void
  later: () => void
  decline: () => void
  adjust: (note: string) => void
}
export function Plan({ task, ver, stale, renew, approve, later, decline, adjust }: PlanProps) {
  const [edit, editing] = useState(false),
    [note, type] = useState(''),
    [more, expand] = useState(false)
  return (
    <>
      <div className="decision-body">
        <div className="context-line">
          {logo(claude, 19)}Claude Code <i /> 原会话 S-1042 {pad}
          <span className="scope write">
            <LockKeyhole size={13} />
            写入
          </span>
        </div>
        <h2>{task.title}</h2>
        <div className="pl-meta">
          {proj('Orbit Web')}
          <i />
          方案 v{ver} <i /> 仅本次写入
        </div>
        {stale && (
          <div className="stale">
            <b>
              <TriangleAlert size={15} />
              方案已更新，旧版不能再批准
            </b>
            <p>新增了重试次数限制。请核对 v3，再决定是否允许修改。</p>
            <button className="fresh" onClick={renew}>
              核对新版方案
              <ChevronRight size={15} />
            </button>
          </div>
        )}
        <div className="explain">
          <h4>为什么改</h4>
          <p>首次请求超时后，重试生成了新的订单号，可能创建两笔订单。</p>
          <h4>准备怎么改</h4>
          <p>提交期间禁用按钮。重试时复用原订单号{ver === 3 ? '，且最多重试两次' : ''}。</p>
          <h4>如何验证</h4>
          <p>模拟首次超时和连续点击，检查只生成一笔订单。</p>
        </div>
        <button className="details" aria-expanded={more} onClick={() => expand(!more)}>
          <FileText size={16} />
          核对 2 个目标文件 {pad}
          {more ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </button>
        {more && (
          <div className="files">
            <code>src/checkout/submitOrder.ts</code>
            <code>tests/checkout/submitOrder.test.ts</code>
          </div>
        )}
        <div className="branch-a">
          <GitBranch size={15} />
          fix/order-retry <i /> 基线 2eab586
        </div>
        {edit ? (
          <div className="adjust-form">
            <textarea
              autoFocus
              rows={2}
              value={note}
              onChange={(e) => type(e.target.value)}
              placeholder="输入补充要求，子会话将重新分析…"
            />
            <div>
              <button data-decision="secondary" onClick={() => editing(false)}>
                取消
              </button>
              {pad}
              <button className="mini" disabled={!note.trim()} onClick={() => adjust(note)}>
                重新分析
              </button>
            </div>
          </div>
        ) : (
          <button data-decision="secondary" className="adjust" onClick={() => editing(true)}>
            <PencilLine size={15} />
            调整方案
          </button>
        )}
      </div>
      <div className="decision-actions">
        <button data-decision="secondary" className="later" onClick={later}>
          稍后
        </button>
        <button data-decision="decline" className="reject" onClick={decline}>
          拒绝
        </button>
        {pad}
        <button
          className="primary allow"
          disabled={stale || edit || !more}
          onClick={() => approve(ver)}
        >
          开始修复
          <CornerDownRight size={15} />
        </button>
      </div>
    </>
  )
}
