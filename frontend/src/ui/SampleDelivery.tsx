import { useState } from 'react'
import { Dialog } from './Controls.js'
import { Dropdown } from './Dropdown.js'

export const tickets = [
  [1050, '搜索条件丢失'],
  [1051, '文件上传失败'],
  [1052, '分页显示异常'],
  [1053, '订单取消规则'],
  [1054, '重复提交订单'],
  [1055, '返回后搜索被重置'],
] as const
export const branches = [
  {
    id: 1050,
    name: '保留列表搜索状态',
    check: '搜索和返回分别验收，共用筛选状态。',
    diff: '+32  −12',
  },
  {
    id: 1051,
    name: '兼容新版上传接口',
    check: '兼容新旧响应，失败后允许重新上传。',
    diff: '+86  −24',
  },
  { id: 1052, name: '修正末页页码', check: '删除末项后回到有效页。', diff: '+18  −6' },
  { id: 1053, name: '取消已支付订单', check: '确认退款方式后更新订单状态。', diff: '+52  −15' },
  { id: 1054, name: '防止重复提交', check: '依赖 #1053，状态确定后检查幂等性。', diff: '+38  −10' },
  { id: 1057, name: '修复导出中文乱码', check: '独立任务，检查导出文件编码。', diff: '+12  −4' },
]
export function refs(id: number, added: boolean, split: boolean) {
  if (id === 1050) return '#1050 · #1055'
  if (id === 1051 && added) return '#1051 · #1056'
  if (id === 1053 && !split) return '#1053 · #1054'
  return '#' + id
}
export const actions = ['仅提交', '提交并推送', '提交并创建 MR']
export const steps = ['提交', '推送', '创建 MR']
export const validTarget = (t: string) =>
  /^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/.test(t) &&
  !t.includes('..') &&
  !t.includes('//') &&
  !t.endsWith('/') &&
  !t.endsWith('.')
type Branch = (typeof branches)[number]
export function ReviewScope({
  added,
  split,
  items,
  target,
  level,
  done,
}: {
  added: boolean
  split: boolean
  items: Branch[]
  target: string
  level: number
  done: Record<number, number>
}) {
  return (
    <div className="sample-scope">
      <p>
        <b>Orbit Web</b>　orbit/orbit-web　·　origin → <b>{target}</b>
      </p>
      <p>
        仅授权以下 {items.length} 项 · 来源 fix/orbit-主单号 · 最高允许{steps[level - 1]}
      </p>
      <div className="review-card">
        {items.map((b) => (
          <div key={b.id} className="review-row">
            <b>
              {refs(b.id, added, split)} {b.id === 1053 && !split ? '订单取消与防重' : b.name}
            </b>
            <code>fix/orbit-{b.id}</code>
            <span>{steps.slice(done[b.id] ?? 0, level).join(' → ') || '已完成'}</span>
          </div>
        ))}
      </div>
      <small>
        仅推进通过验证的分支。已完成的步骤自动跳过。新增独立任务须另行授权。
        {level === 3 && 'MR 等待人工合并。'}
      </small>
    </div>
  )
}
export function SampleDelivery({
  items,
  target,
  setTarget,
  automatic,
  back,
}: {
  items: Branch[]
  target: string
  setTarget: (s: string) => void
  automatic: boolean
  back: () => void
}) {
  const [level, change] = useState(1)
  const [selected, select] = useState<number[]>([])
  const [done, record] = useState<Record<number, number>>(() =>
    Object.fromEntries(items.map((b) => [b.id, automatic && b.id !== 1057 ? 3 : 0])),
  )
  const [confirm, review] = useState(false)
  const [receipt, show] = useState(automatic)
  const [detail, inspect] = useState<Branch>()
  const chosen = items.filter((b) => selected.includes(b.id))
  const actionable = chosen.some((b) => (done[b.id] ?? 0) < level)
  const fixedTarget = items.some((b) => (done[b.id] ?? 0) > 1)
  const ready =
    actionable && validTarget(target) && !items.some((b) => 'fix/orbit-' + b.id === target)
  function execute() {
    const updated = { ...done }
    for (const b of chosen) updated[b.id] = Math.max(done[b.id] ?? 0, level)
    record(updated)
    review(false)
    show(true)
  }
  return (
    <>
      <div className="review-row">
        <h2>{receipt ? '分支交付回执' : '核对 Git 交付'}</h2>
        <button onClick={back}>返回任务</button>
      </div>
      <p>
        Orbit Web · {items.length} 条分支已验证　
        {receipt
          ? '仅展示模拟结果，未访问真实仓库。'
          : '仅交付勾选的分支。点击任务查看差异与测试。'}
      </p>
      <div className="review-card">
        <div className="review-row sample-caption">
          {receipt ? (
            <b>origin → {target}</b>
          ) : (
            <label>
              <input
                type="checkbox"
                checked={selected.length === items.length}
                onChange={(e) => select(e.target.checked ? items.map((b) => b.id) : [])}
              />
              全选可交付分支
            </label>
          )}
          <span>
            {receipt
              ? Object.values(done).includes(3)
                ? 'MR 待人工合并'
                : '未创建 MR'
              : '已选 ' + selected.length + ' 条'}
          </span>
        </div>
        {items.map((b, i) => {
          const n = done[b.id] ?? 0
          return (
            <div className="review-row branch-row" key={b.id}>
              {!receipt && (
                <input
                  type="checkbox"
                  aria-label={'fix/orbit-' + b.id}
                  checked={selected.includes(b.id)}
                  onChange={(e) =>
                    select(
                      e.target.checked ? [...selected, b.id] : selected.filter((id) => id !== b.id),
                    )
                  }
                />
              )}
              <button onClick={() => inspect(b)}>
                {b.name}
                <small>
                  {refs(
                    b.id,
                    items.some((x) => x.id === 1057),
                    items.some((x) => x.id === 1054),
                  )}
                </small>
              </button>
              <code>fix/orbit-{b.id}</code>
              <span>
                {n > 0 && <small>提交 {'c9a' + b.id}</small>}
                {n > 1 && '已推送 '}
                {n === 3
                  ? '!' + (1201 + i) + ' 待检视'
                  : n === 1
                    ? '仅提交'
                    : n === 0
                      ? receipt
                        ? '未交付'
                        : b.diff
                      : ''}
              </span>
            </div>
          )
        })}
      </div>
      {receipt ? (
        <div className="review-actions">
          <button className="primary" onClick={() => show(false)}>
            重新选择分支
          </button>
        </div>
      ) : (
        <div className="review-actions">
          <label>
            origin →{' '}
            <input
              aria-label="目标分支"
              placeholder="输入目标分支"
              value={target}
              disabled={fixedTarget}
              onChange={(e) => setTarget(e.target.value.trim())}
            />
          </label>
          <Dropdown
            busy={false}
            label="交付级别"
            heading="最高授权"
            value={String(level)}
            select={(v) => change(Number(v))}
            options={actions.map((label, i) => ({ label, value: String(i + 1) }))}
          />
          <button className="primary" disabled={!ready} onClick={() => review(true)}>
            {selected.length && !actionable ? '已完成所选步骤' : '核对交付'}
          </button>
        </div>
      )}
      {detail && (
        <Dialog title={detail.name} close={() => inspect(undefined)}>
          <div className="sample-scope">
            <p>
              fix/orbit-{detail.id}　{detail.diff}　模拟验证通过
            </p>
            <p>{detail.check}</p>
            {detail.id === 1051 && (
              <pre>− return response.url{'\n'}+ return response.data?.url ?? response.url</pre>
            )}
            <p>本次仅查看，不改变交付选择。</p>
          </div>
        </Dialog>
      )}
      {confirm && (
        <Dialog title={'确认' + actions[level - 1]} close={() => review(false)}>
          <ReviewScope
            added={items.some((x) => x.id === 1057)}
            split={items.some((x) => x.id === 1054)}
            items={chosen}
            target={target}
            level={level}
            done={done}
          />
          <div className="review-actions">
            <button onClick={() => review(false)}>取消</button>
            <button className="primary" onClick={execute}>
              确认交付
            </button>
          </div>
        </Dialog>
      )}
    </>
  )
}
