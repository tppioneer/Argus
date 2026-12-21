import { useEffect, useRef, useState } from 'react'
import { ArrowUp, Bot, RotateCcw } from 'lucide-react'
import { AgentIcon } from './Agent.js'
import { Dialog } from './Controls.js'
import { Dropdown } from './Dropdown.js'
import { ProjectIcon } from './Workspace.js'
import { enterToSend } from './enterToSend.js'
import {
  branches,
  refs,
  tickets,
  validTarget,
  ReviewScope,
  SampleDelivery,
} from './SampleDelivery.js'

type Props = { inboxVisit: number; notify: (count: number) => void }
export function TaskSample(props: Props) {
  const [key, reset] = useState(0)
  return (
    <>
      <div className="review-bar">
        <Bot size={22} />
        <b>小汐</b>
        <small>宿主</small>
        <AgentIcon id="codex" size={15} />
        Codex
        <button onClick={() => reset(key + 1)}>
          <RotateCcw size={14} />
          重新体验
        </button>
      </div>
      <Sample key={key} {...props} />
    </>
  )
}
const phases = ['提出目标', '核对上下文', '确认拆分', '并行执行', 'Git 交付']
function Sample({ notify, inboxVisit }: Props) {
  const [step, move] = useState(0)
  const [goal, write] = useState('帮我处理这 6 张问题单。上传功能要兼容新旧版本。')
  const [automatic, auto] = useState(false)
  const [target, setTarget] = useState('')
  const [split, separate] = useState(false)
  const [added, append] = useState(false)
  const [advanced, advance] = useState(false)
  const [business, agree] = useState(false)
  const [permission, allow] = useState(false)
  const [paused, pause] = useState(false)
  const [fold, hide] = useState(false)
  const [dialog, open] = useState<'plan' | 'decide' | ''>('')
  const [draft, edit] = useState('')
  const [note, reply] = useState('')
  const [verified, complete] = useState(false)
  const tasks = branches.filter((b) => (b.id !== 1054 || split) && (b.id !== 1057 || added))
  const permits = tasks.filter((b) => b.id !== 1057)
  const pending = step === 4 && !verified ? Number(!business) * 2 + Number(added && !permission) : 0
  const visit = useRef(inboxVisit)
  const scroll = useRef<HTMLDivElement>(null)
  useEffect(() => {
    notify(pending)
  }, [notify, pending])
  useEffect(() => {
    if (visit.current !== inboxVisit) {
      visit.current = inboxVisit
      if (pending) open('decide')
    }
  }, [inboxVisit, pending])
  useEffect(() => {
    scroll.current?.scrollTo({ top: 0 })
    reply('')
    edit('')
  }, [step])
  function add() {
    append(true)
    reply(
      '#1056 引用了 #1051，补入上传任务。#1057 单独排队，仅允许只读分析，不继承原批次的交付授权。',
    )
  }
  function adjust() {
    separate(true)
    reply('已拆开订单两单。#1054 依赖 #1053，搜索两单仍联合修复。')
  }
  function post() {
    if (!draft.trim()) return
    if (step === 3 && draft.includes('1053') && draft.includes('1054') && draft.includes('分开'))
      adjust()
    else if (
      step === 4 &&
      !verified &&
      !paused &&
      !added &&
      draft.includes('1056') &&
      draft.includes('1057')
    )
      add()
    else if (step === 3) reply('示例支持将 #1053 和 #1054 分开处理，其他任务保持原分组。')
    else
      reply(
        (added ? 8 : 6) +
          ' 张问题单 · ' +
          tasks.length +
          ' 个任务 · ' +
          (verified
            ? '全部验证通过，交付状态请查看清单。'
            : paused
              ? '已暂停。'
              : pending + ' 项待处理。') +
          (added ? ' #1056 已关联上传，#1057 的交付需独立确认。' : ''),
      )
    edit('')
  }
  const canStart =
    !automatic || (validTarget(target) && !permits.some((b) => 'fix/orbit-' + b.id === target))
  return (
    <>
      {step > 0 && (
        <div className="sample-steps">
          <ProjectIcon id="orbit" />
          Orbit Web
          {phases.map((name, i) => (
            <span key={name} className={step === i + 1 ? 'current' : ''}>
              {step > i + 1 ? '✓' : i + 1} {name}
            </span>
          ))}
          <small>模拟演练</small>
        </div>
      )}
      <div ref={scroll} className="sample-reader">
        <div className="sample-center">
          {step === 0 && (
            <section className="sample-home">
              <Bot size={44} />
              <h2>想交给小汐什么任务？</h2>
              <p>在 Orbit Web 中体验任务拆解、追加和分支交付。</p>
              <button className="review-card" onClick={() => move(1)}>
                <b>拆解 6 张问题单</b>
                <small>搜索、上传、分页和订单　→</small>
              </button>
            </section>
          )}
          {step === 1 && (
            <>
              <h2>这 6 张问题单，想怎么处理？</h2>
              <p>常规修复按职责自主处理，业务规则由你决定。</p>
              <div className="review-card">
                <div className="sample-caption review-row">
                  <b>已选问题单　6</b>
                  <span>Orbit Web · 示例数据</span>
                </div>
                <div className="ticket-grid">
                  {tickets.map(([id, t]) => (
                    <div key={id}>
                      <b>#{id}</b>　{t}
                    </div>
                  ))}
                </div>
                <textarea
                  aria-label="任务目标"
                  rows={3}
                  value={goal}
                  onChange={(e) => write(e.target.value)}
                  onKeyDown={(e) =>
                    enterToSend(e, () => {
                      if (goal.trim()) move(2)
                    })
                  }
                />
                <div className="review-actions">
                  交付权限
                  <Dropdown
                    label="交付权限"
                    heading="交付权限"
                    busy={false}
                    value={automatic ? 'auto' : 'verify'}
                    select={(v) => auto(v === 'auto')}
                    options={[
                      { label: '修改与测试', value: 'verify' },
                      { label: '自动创建 MR', value: 'auto' },
                    ]}
                  />
                  <button className="primary" disabled={!goal.trim()} onClick={() => move(2)}>
                    发送目标
                    <ArrowUp size={15} />
                  </button>
                </div>
              </div>
              <p>当前仅核对上下文。确认最新方案后才开始模拟执行。</p>
            </>
          )}
          {step === 2 && (
            <>
              <div className="sample-user">{goal}</div>
              <h2>已核对 6 张原单与复现路径</h2>
              <p>只读分析 · 尚未创建执行会话</p>
              <div className="review-card">
                {[
                  '#1050 与 #1055 都会在页面切换时重置搜索状态。',
                  '上传与分页互不依赖，可以单独验证。',
                  '取消订单和重复提交涉及同一订单状态，需先确认退款与防重规则。',
                ].map((t) => (
                  <div key={t} className="review-row">
                    {t}
                  </div>
                ))}
              </div>
              <div className="review-actions">
                <button className="primary" onClick={() => move(3)}>
                  查看拆解方案
                </button>
              </div>
            </>
          )}
          {(step === 3 || step === 4) && (
            <>
              <div className="review-row">
                <h2>
                  {step === 3
                    ? '6 张问题单，建议拆成 ' + tasks.length + ' 个执行任务'
                    : (added ? 8 : 6) + ' 张问题单 · ' + tasks.length + ' 个执行任务'}
                </h2>
                {step === 4 && (
                  <button onClick={() => hide(!fold)}>{fold ? '展开任务' : '折叠任务'}</button>
                )}
              </div>
              <p>
                {step === 3
                  ? '确认前不会创建执行会话。'
                  : verified
                    ? '已全部验证。' + (automatic ? '原批次已按授权模拟交付。' : '尚未自动交付。')
                    : paused
                      ? '已暂停推进。'
                      : '3 项并行 · ' +
                        pending +
                        ' 项待处理' +
                        (added ? ' · #1057 交付未授权' : '')}
              </p>
              {!fold && (
                <div className="review-card">
                  <div className="review-row sample-caption">
                    <b>{step === 3 ? '拆分方案 v' + (split ? 2 : 1) : 'Orbit Web'}</b>
                    <span>
                      {step === 3
                        ? '独立任务可并行'
                        : verified
                          ? '已验证'
                          : paused
                            ? '暂停中'
                            : '小汐 · 3 / 3'}
                    </span>
                  </div>
                  {tasks.map((b, i) => (
                    <div className="review-row sample-task" key={b.id}>
                      <small>0{i + 1}</small>
                      <div>
                        <b>{!split && b.id === 1053 ? '订单取消与防重' : b.name}</b>
                        <small>{refs(b.id, added, split)}</small>
                      </div>
                      {step === 3 ? (
                        <p>
                          {!split && b.id === 1053 ? '先确定退款规则，再验证防重复提交。' : b.check}
                        </p>
                      ) : (
                        <>
                          <code>
                            {b.id === 1057 && !permission ? '仅限只读分析' : 'fix/orbit-' + b.id}
                          </code>
                          <span>
                            {verified
                              ? '已验证'
                              : paused
                                ? '已暂停'
                                : b.id === 1057
                                  ? advanced
                                    ? '分析中'
                                    : '排队中'
                                  : b.id === 1050 && advanced
                                    ? '已验证'
                                    : i < 3
                                      ? '执行中'
                                      : !business
                                        ? '待决策'
                                        : b.id === 1054
                                          ? '等待 #1053'
                                          : '就绪'}
                          </span>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {step === 3 && (
                <>
                  <div className="review-actions">
                    <button
                      onClick={() => {
                        if (split) {
                          separate(false)
                          reply('')
                        } else adjust()
                      }}
                    >
                      {split ? '合并两张订单问题' : '分开处理 #1053 和 #1054'}
                    </button>
                    {automatic ? (
                      <label>
                        origin →{' '}
                        <input
                          placeholder="指定目标分支"
                          aria-label="自动交付目标"
                          value={target}
                          onChange={(e) => setTarget(e.target.value.trim())}
                        />
                      </label>
                    ) : (
                      <small>仅修改与测试</small>
                    )}
                    <button className="primary" disabled={!canStart} onClick={() => open('plan')}>
                      核对授权
                    </button>
                  </div>
                </>
              )}
              {step === 4 && (
                <div className="review-actions">
                  {!verified && (
                    <>
                      <button onClick={() => pause(!paused)}>
                        {paused ? '恢复执行' : '暂停执行'}
                      </button>
                      {!added && (
                        <button disabled={paused} onClick={add}>
                          追加两单
                        </button>
                      )}
                      {pending > 0 && (
                        <button onClick={() => open('decide')}>处理 {pending} 项决定</button>
                      )}
                      {added && !advanced ? (
                        <button
                          className="primary"
                          disabled={paused}
                          onClick={() => {
                            advance(true)
                            reply('搜索已验证，空位交给 #1057 只读分析。上传和分页继续执行。')
                          }}
                        >
                          推进演示
                        </button>
                      ) : (
                        <button
                          className="primary"
                          disabled={paused || pending > 0}
                          onClick={() => {
                            complete(true)
                            move(5)
                          }}
                        >
                          完成验证
                        </button>
                      )}
                    </>
                  )}
                  {verified && (
                    <button className="primary" onClick={() => move(5)}>
                      交付预览
                    </button>
                  )}
                </div>
              )}
            </>
          )}
          {verified && (
            <section hidden={step !== 5}>
              <SampleDelivery
                items={tasks}
                target={target}
                setTarget={setTarget}
                automatic={automatic}
                back={() => move(4)}
              />
            </section>
          )}
        </div>
      </div>
      {step >= 3 && (
        <div className="sample-compose">
          {note && <p className="sample-reply">{note}</p>}
          <div className="review-input">
            <textarea
              aria-label="小汐消息"
              value={draft}
              rows={1}
              placeholder={step === 3 ? '用一句话调整拆分…' : '继续对话、追加问题单或查询进度…'}
              onChange={(e) => edit(e.target.value)}
              onKeyDown={(e) => enterToSend(e, post)}
            />
            <div className="review-row">
              <Bot size={16} />
              小汐 <small>Orbit Web · Mock</small>
              <button aria-label="发送" disabled={!draft.trim()} className="primary" onClick={post}>
                <ArrowUp size={17} />
              </button>
            </div>
          </div>
        </div>
      )}
      {dialog === 'plan' && (
        <Dialog title={automatic ? '核对自动交付授权' : '确认任务范围'} close={() => open('')}>
          {automatic ? (
            <ReviewScope
              added={false}
              split={split}
              items={permits}
              target={target}
              level={3}
              done={{}}
            />
          ) : (
            <div className="sample-scope">
              <p>Orbit Web · {tasks.length} 个任务</p>
              <p>{tasks.map((b) => refs(b.id, false, split)).join('　')}</p>
              仅修改与测试，交付另行确认。
            </div>
          )}
          <div className="review-actions">
            <button onClick={() => open('')}>返回调整</button>
            <button
              className="primary"
              onClick={() => {
                open('')
                move(4)
              }}
            >
              确认拆分并派发
            </button>
          </div>
        </Dialog>
      )}
      {dialog === 'decide' && (
        <Dialog title="待处理" close={() => open('')}>
          {!business && (
            <div className="sample-scope">
              <h3>订单规则</h3>
              <p>#1053　已支付订单取消后原路退款。</p>
              <p>#1054　重复提交时返回首次结果。</p>
              <button
                className="primary"
                onClick={() => {
                  agree(true)
                  if (!added || permission) open('')
                }}
              >
                确认这两项规则
              </button>
            </div>
          )}
          {added && !permission && (
            <div className="sample-scope">
              <h3>#1057 · 独立任务</h3>
              <p>Orbit Web · fix/orbit-1057</p>
              <p>当前仅限只读分析。允许修改与测试后仍不允许提交、推送或创建 MR。</p>
              <button
                className="primary"
                onClick={() => {
                  allow(true)
                  if (business) open('')
                }}
              >
                仅允许 #1057 修改与测试
              </button>
            </div>
          )}
        </Dialog>
      )}
    </>
  )
}
