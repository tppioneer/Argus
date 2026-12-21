import {
  type ChangeEvent,
  type ReactNode,
  useState,
  useRef,
  useLayoutEffect,
  useEffect,
} from 'react'
import {
  type LucideIcon,
  ChevronDown,
  ChevronRight,
  Plus,
  ArrowUp,
  Square,
  CircleCheck,
  FolderSearch,
  FilePenLine,
  Terminal,
  File,
  ShieldCheck,
  Monitor,
  Copy,
  Check,
  X,
  SlidersHorizontal,
  Lock,
  Eye,
  Folder,
  Bot,
  Paperclip,
  ArrowDown,
} from 'lucide-react'
import { enterToSend } from '../../components/chat/enterToSend'
import { SourceName, LocalResults, PastedText } from './rich/LocalLinks'
import { Artifacts } from './rich/Artifacts'
import { ActivityTrace, MessageBody } from './rich/MessageBody'
import { type MenuItem, Menu, IBtn, BIcon } from '../../components/shell/kit'
import {
  type Session,
  type Project,
  type Agent,
  type Model,
  task,
  intro,
  summary,
  variants,
  sessionAgent,
} from './store'
import { files } from './changeData'
import { candidates } from './handoff/routes'
import { demoProfile, readProfile } from '../settings/agentProfile'
import { agentName, AgentLogo, QuickActions, type Actions } from './handoff/Actions'
import { PublishMessage, PublishReceipt } from './handoff/PublishMessage'
import { Progress, Received } from './handoff/Progress'
import { guardrailsEnabled } from '../guardrails/config'
import { description, managed, zone } from '../guardrails/catalog'
import { canSendThread, threadRoute, threadScope } from './guardedThread'

type ActivityProps = { icon: LucideIcon; title: ReactNode; children: ReactNode; done?: boolean }
type AssistantProps = {
  agentId?: string
  name?: string
  time?: string
  children: ReactNode
  copy?: string
  toast: (message: string) => void
}
type ChatProps = {
  s: Session
  project: Project
  bots: Agent[]
  models: Model[]
  bot: Agent
  model: Model
  update: (patch: Partial<Session>) => void
  send: (text: string, attachments: string[]) => boolean
  busy?: boolean
  stop: () => void
  toast: AssistantProps['toast']
  openFile: (index: number) => void
  manage: (name: 'bots' | 'models') => void
  setDialog: (dialog: { type: 'project'; p: Project } | { type: 'settings' }) => void
  chooseProject: () => void
  checkpoint?: ReactNode
  actions?: Actions
}
type QuestionProps = Pick<ChatProps, 's' | 'update'> & { answer: (value: string) => void }
type SeedProps = Pick<ChatProps, 's' | 'openFile' | 'toast'> & { undoAnswer: () => void }

function Activity({ icon: Icon, title, children, done }: ActivityProps) {
  const [open, show] = useState(false)
  return (
    <div className="activity">
      <button onClick={() => show(!open)} aria-expanded={open}>
        <Icon size={16} />
        <span>{title}</span>
        {done && <Check color="var(--green)" size={14} />}
        <ChevronRight size={13} className={open ? 'turned' : ''} />
      </button>
      {open && <div className="activity-body">{children}</div>}
    </div>
  )
}
function Assistant({ name = 'Codex', agentId, time, children, copy, toast }: AssistantProps) {
  return (
    <article className="assistant">
      <div className="sender">
        {agentId ? (
          <AgentLogo id={agentId} size={23} />
        ) : (
          <BIcon
            name={name}
            provider={name === 'Claude Code' ? 'Anthropic' : undefined}
            size={23}
          />
        )}
        <strong>{name}</strong>
        <time>{time}</time>
        {copy && (
          <IBtn
            title="复制消息"
            className="copy"
            icon={Copy}
            size={14}
            onClick={() =>
              navigator.clipboard?.writeText(copy).then(
                () => toast('已复制'),
                () => toast('无法访问剪贴板'),
              )
            }
          />
        )}
      </div>
      {children}
    </article>
  )
}
function Question({ s, update, answer }: QuestionProps) {
  const [expanded, expand] = useState(true)
  const options = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const selected = options.current?.querySelector('.selected')
    if (selected) selected.scrollIntoView({ block: 'nearest' })
  }, [expanded])
  const [selection, set] = useState(s.selection ?? 0),
    [custom, setCustom] = useState(s.custom || '')
  const ref = useRef<HTMLInputElement>(null)
  function pick(i: number) {
    set(i)
    update({ selection: i })
    if (i === 3) requestAnimationFrame(() => ref.current?.focus())
  }
  const value = selection === 3 ? custom.trim() : variants[selection]
  function confirm() {
    if (value) answer(value)
  }
  return (
    <section className="question" aria-label="当前会话待确认">
      <div className="question-title">
        <span className="wait-dot" />
        <span>如果 GitHub 邮箱与已有账号相同，如何处理？</span>
        <button
          type="button"
          aria-expanded={expanded}
          aria-label={expanded ? '收起问题' : '展开问题'}
          onClick={() => expand(!expanded)}
        >
          <ChevronDown size={17} />
        </button>
      </div>
      {expanded && (
        <>
          <div ref={options} role="radiogroup" aria-label="账号关联方式" className="answers">
            {variants.map((text, i) => (
              <button
                role="radio"
                aria-label={text}
                aria-checked={selection === i}
                key={i}
                onClick={() => pick(i)}
                className={'answer ' + (selection === i ? 'selected' : '')}
              >
                <i />
                {text}
                {i === 0 && <span className="recommended">推荐</span>}
              </button>
            ))}
            <div
              className={'answer custom ' + (selection === 3 ? 'selected' : '')}
              onClick={() => pick(3)}
            >
              <button
                role="radio"
                aria-label="其他"
                aria-checked={selection === 3}
                onClick={() => pick(3)}
              >
                <i />
              </button>
              <input
                ref={ref}
                placeholder="其他，输入你的想法…"
                value={custom}
                onFocus={() => pick(3)}
                onChange={(e) => {
                  setCustom(e.target.value)
                  update({ custom: e.target.value })
                }}
              />
            </div>
          </div>
          <div className="question-footer">
            <span>仅用于当前会话</span>
            <button className="btn primary confirm" disabled={!value} onClick={confirm}>
              确认选择
            </button>
          </div>
        </>
      )}
    </section>
  )
}
function Seed({ s, openFile, toast, undoAnswer }: SeedProps) {
  const ready = s.answer
  return (
    <>
      <div className="user">
        <p>{task}</p>
      </div>
      <Assistant time="14:32" toast={toast} copy={intro + '\n' + summary}>
        <ActivityTrace
          withTools={false}
          toast={toast}
          duration="5 秒"
          thought="沿用现有的 Google 登录组件和认证回调，可以减少两套登录方式的行为差异。同邮箱账号是否允许关联需要先确认。"
        />
        <p>{intro}</p>
        <div className="steps">
          <Activity icon={FolderSearch} title="已查阅 4 个文件">
            <code>
              <SourceName target="src/components/login-form.tsx" />
              <br />
              <SourceName target="src/lib/auth.ts" />
              <br />
              <SourceName target="src/app/api/auth/[...nextauth]/route.ts" />
              <br />
              .env.example
            </code>
          </Activity>
          <Activity
            icon={FilePenLine}
            title={
              <>
                {s.discarded ? '已撤销' : '已修改'} 3 个文件 <em className="added">+42</em>{' '}
                <em className="removed">−8</em>
              </>
            }
          >
            {files.map((f, i) => (
              <div className="step-file" key={f.name}>
                {i < 2 ? <SourceName target={f.name} /> : null}
                <button
                  onClick={() => openFile(i)}
                  title={'查看变更 · ' + f.name}
                  aria-label={'查看变更 · ' + f.name}
                >
                  {i < 2 ? null : f.name}
                  <ChevronRight size={14} />
                </button>
              </div>
            ))}
          </Activity>
          <Activity
            icon={Terminal}
            title={
              <>
                已运行 <code>pnpm typecheck</code>
              </>
            }
            done
          >
            <code>
              tsc --noEmit
              <br />
              Process exited with code 0
            </code>
          </Activity>
        </div>
        <p>{s.discarded ? '已撤销这个会话的示例变更。你可以在文件变更面板恢复。' : summary}</p>
      </Assistant>
      {!s.discarded && ready && (
        <div className="decided">
          <span>
            <CircleCheck size={16} />
            {s.answer}
          </span>
          {s.handoff?.stage !== 'sent' && (
            <button data-decision="secondary" onClick={undoAnswer}>
              重新选择
            </button>
          )}
        </div>
      )}
      {!s.discarded && ready && (
        <Assistant
          toast={toast}
          time={s.answeredAt}
          agentId={s.decisionAgentId}
          name={s.decisionAgentId ? agentName(s.decisionAgentId) : undefined}
        >
          <p>
            {[
              '会先验证现有账号的归属，再关联 GitHub 身份。下次登录时，两种方式都可以进入同一个账号。',
              '会为 GitHub 身份单独创建账号，已有账号的数据保持独立。',
              '会提示用户先通过原方式登录，再从账号设置中绑定 GitHub。',
            ][variants.indexOf(ready)] || '已记录你的自定义规则，后续会按这个选择继续。'}
          </p>
        </Assistant>
      )}
    </>
  )
}
export default function Chat({
  s,
  project,
  bots,
  models,
  bot,
  model,
  update,
  send,
  busy,
  stop,
  toast,
  openFile,
  manage,
  setDialog,
  chooseProject,
  checkpoint,
  actions,
}: ChatProps) {
  const scroll = useRef<HTMLDivElement>(null),
    area = useRef<HTMLTextAreaElement>(null),
    attach = useRef<HTMLInputElement>(null)
  const [text, setText] = useState(s.draft || ''),
    [attachments, add] = useState<string[]>([]),
    [down, jump] = useState(false)
  const readingEarlier = useRef(false)
  const [toBottom, trigger] = useState(0)
  const pending = s.id === 's0' && !s.answer && !s.discarded
  const held = s.handoff?.stage === 'quota' || s.handoff?.stage === 'sent'
  const canSend = !held && (!!text.trim() || attachments.length)
  const scope = guardrailsEnabled ? threadScope(s, project, attachments.length > 0) : undefined
  const blocked = !model.enabled || (!!scope && !canSendThread(scope, model))
  const blockedReason = !model.enabled
    ? '原模型已停用或删除，请重新选择模型'
    : '请先切换到可用的内部模型'
  const available = models.filter((m) => m.enabled && (!scope || canSendThread(scope, m)))
  const executor = sessionAgent(s)
  const profile = readProfile() ?? demoProfile()
  const choices = candidates(profile, available, []).filter((c) => !c.reason)
  // Historical conversations keep their original executor even if it does
  // not appear in the current project's list of newly connected Agents.
  if (!choices.some((c) => c.id === executor)) choices.unshift({ id: executor, model })
  const modelsForAgent = available.filter((m) => {
    if (m.id === model.id) return true
    const owner = threadRoute(m).id.split('/')[0]
    if (!owner) return true
    return owner === executor && (profile.prefs[owner]?.models.includes(m.name) ?? true)
  })
  function chooseAgent(id: string, modelId: string) {
    if (id === executor) return
    if (busy) return toast('请等待当前回复完成')
    update({
      agentId: id,
      modelId,
      messages: [
        ...s.messages,
        {
          role: 'a',
          step: 'switched',
          text: `执行 Agent 已从 ${agentName(executor)} 切换到 ${agentName(id)}`,
        },
      ],
    })
  }
  const internal =
    blocked && !s.handoff ? available.find((m) => threadRoute(m).zone === 'internal') : undefined
  function resize() {
    const box = area.current
    if (!box) return
    box.style.height = 'auto'
    box.style.height = Math.min(box.scrollHeight, 155) + 'px'
  }
  useLayoutEffect(resize, [text])
  useLayoutEffect(() => {
    const el = scroll.current
    if (!el) return
    if (readingEarlier.current && !busy && s.messages.at(-1)?.role === 'a') return
    if (s.messages.length === 2 && s.messages[1]?.report === 'overview' && !toBottom) {
      el.scrollTop = 0
    } else if (s.messages.length || s.answer || toBottom) {
      el.scrollTop = el.scrollHeight
    } else {
      el.scrollTop = 0
    }
  }, [s.messages.length, s.answer, busy, toBottom])
  useEffect(() => {
    if (!s.messages.length && s.id !== 's0') area.current?.focus()
  }, [])
  useLayoutEffect(() => {
    const el = scroll.current
    if (!el) return
    const measure = () => jump(el.scrollHeight - el.clientHeight - el.scrollTop > 120)
    const resizeObserver = new ResizeObserver(measure)
    resizeObserver.observe(el)
    if (el.firstElementChild) resizeObserver.observe(el.firstElementChild)
    return () => resizeObserver.disconnect()
  }, [])
  function handleInput(t: string) {
    setText(t)
    update({ draft: t, ...(scope && { draftScope: t ? scope : undefined }) })
  }
  function answer(value: string) {
    if (blocked) return toast(blockedReason)
    update({
      answer: value,
      decisionAgentId: executor,
      answeredAt: '14:33',
      time: '刚刚',
      ...(scope && { historyScope: scope }),
    })
    trigger((x) => x + 1)
  }
  function handleSend() {
    if (busy) {
      stop()
      return
    }
    if (blocked) return toast(blockedReason)
    if (!canSend) {
      area.current?.focus()
      return
    }
    if (pending) {
      if (!text.trim()) {
        toast('请先回答账号关联问题')
        return
      }
      answer(text.trim())
      handleInput('')
      return
    }
    if (!send(text.trim(), attachments)) return
    readingEarlier.current = false
    setText('')
    add([])
  }
  function addFiles(e: ChangeEvent<HTMLInputElement>) {
    const next = Array.from(e.target.files ?? []).map((f) => f.name)
    add((a) => [...new Set([...a, ...next])])
    e.target.value = ''
    if (next.length) toast('已添加附件名称，演示模式不上传文件')
  }
  return (
    <div className="chat-inner">
      <div
        ref={scroll}
        className="chat-scroll"
        onScroll={(e) => {
          const x = e.currentTarget
          readingEarlier.current = x.scrollHeight - x.clientHeight - x.scrollTop > 120
          jump(readingEarlier.current)
        }}
      >
        <div className="conversation">
          {s.id === 's0' && (
            <Seed
              {...{ s, openFile, toast }}
              undoAnswer={() => {
                update({ answer: null })
                requestAnimationFrame(() => scroll.current?.scrollTo(0, 0))
              }}
            />
          )}
          {s.id !== 's0' && !s.messages.length && (
            <div className="welcome">
              <div className="welcome-icon">
                <BIcon name={bot.name} size={34} />
              </div>
              <h2>今天想做点什么？</h2>
              <button className="project-choose" onClick={chooseProject}>
                <Folder size={16} />
                {project.name}
                <ChevronDown size={14} />
              </button>
              <div>
                {['梳理项目结构', '审查代码变更', '制定测试计划'].map((q, i) => (
                  <button
                    key={q}
                    onClick={() => {
                      handleInput(
                        [
                          '帮我梳理项目的主要模块和目录结构',
                          '审查最近的代码变更，指出可能的风险',
                          '为当前功能制定一份测试计划',
                        ][i],
                      )
                      area.current?.focus()
                    }}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}
          {s.messages.map((m, i) =>
            m.role === 'u' && m.publish ? (
              <PublishMessage key={i} text={m.text} settings={m.publish} />
            ) : m.role === 'u' ? (
              <div key={i} className="user">
                <p>
                  <PastedText text={m.text} />
                  {m.files?.map((f) => (
                    <span className="attachment" key={f}>
                      <File size={14} />
                      {f}
                    </span>
                  ))}
                </p>
              </div>
            ) : m.step === 'switched' ? (
              <div className="th-executor-change" key={i}>
                {m.text}
              </div>
            ) : m.step === 'received' && actions ? (
              <Received key={i} s={s} request={m.text} visit={actions.visit} />
            ) : (
              <Assistant
                key={i}
                agentId={
                  m.agentId ??
                  (s.handoff && m.bot === agentName(s.handoff.agent) ? s.handoff.agent : undefined)
                }
                toast={toast}
                time={m.time}
                name={m.bot}
                copy={m.text}
              >
                {m.report === 'overview' && <ActivityTrace toast={toast} />}
                {m.publish ? (
                  <PublishReceipt text={m.text} />
                ) : (
                  <MessageBody text={m.text} toast={toast} service={m.service} />
                )}
                {m.step === 'changes' && <Progress s={s} openFile={openFile} />}
                {m.step === 'reviewed' && !s.discarded && (
                  <button type="button" className="qa-diff-link" onClick={() => openFile(0)}>
                    <FilePenLine size={15} />
                    {s.committed ? '查看本地提交' : '查看 3 个文件的变更'}
                    <ChevronRight size={14} />
                  </button>
                )}
                {m.service && <LocalResults service={m.service} />}
                {m.report && <Artifacts report={m.report} toast={toast} />}
              </Assistant>
            ),
          )}
          {busy && (
            <div className="busy rr-busy" role="status">
              <i />
              {bot.name} {s.messages.at(-1)?.step === 'received' ? '正在核对工作区…' : '正在思考…'}
            </div>
          )}
        </div>
      </div>
      <div className="write-space">
        {down && (
          <IBtn
            title="回到底部"
            icon={ArrowDown}
            onClick={() => {
              readingEarlier.current = false
              trigger((i) => i + 1)
            }}
            className="down"
          />
        )}
        {checkpoint}
        {actions && <QuickActions project={project} models={models} {...actions} />}
        {!model.enabled && !scope && (
          <div className="th-guard" role="status">
            <span>{blockedReason}</span>
            <button onClick={() => manage('models')}>模型目录</button>
          </div>
        )}
        {scope && (
          <div className="th-guard" role="status">
            <ShieldCheck size={15} />
            <span>
              {!model.enabled
                ? blockedReason
                : blocked && !threadRoute(model).available
                  ? '无法核验当前模型，已暂停发送'
                  : description(scope, managed)}
            </span>
            {blocked &&
              (internal ? (
                <button
                  className="th-guard-switch"
                  onClick={() => update({ modelId: internal.id })}
                >
                  切换到内部模型
                </button>
              ) : (
                <button className="th-guard-manage" onClick={() => manage('models')}>
                  {s.handoff ? '管理模型' : '启用内部模型'}
                </button>
              ))}
          </div>
        )}
        {pending && <Question s={s} update={update} answer={answer} />}
        <div className="composer">
          <input type="file" multiple hidden ref={attach} onChange={addFiles} />
          {!!attachments.length && (
            <div className="attachments">
              {attachments.map((file, i) => (
                <span className="attachment" key={i}>
                  <Paperclip size={13} />
                  {file}
                  <IBtn
                    size={13}
                    icon={X}
                    title="移除附件"
                    onClick={() => add((a) => a.filter((f) => f !== file))}
                  />
                </span>
              ))}
            </div>
          )}
          <textarea
            ref={area}
            aria-label="输入消息"
            value={text}
            readOnly={s.handoff?.stage === 'sent'}
            placeholder={
              s.handoff?.stage === 'sent'
                ? '已转交，原会话保留为只读记录'
                : held
                  ? '会话已暂停，可先写下草稿…'
                  : pending
                    ? '补充你的想法，或选择上方选项…'
                    : '给 ' + bot.name + ' 发送消息…'
            }
            rows={1}
            onChange={(e) => handleInput(e.target.value)}
            onKeyDown={(event) =>
              enterToSend(event, () => {
                if (!busy && canSend) handleSend()
              })
            }
            aria-description="Enter 发送，Shift + Enter 换行"
          />
          <div className="compose-bar">
            {s.handoff ? (
              <div className="qa-identity">
                <AgentLogo id={s.handoff.agent} size={17} />
                {bot.name}
                <i className="split" />
                <span>{model.name}</span>
              </div>
            ) : (
              <>
                <IBtn
                  className="plus"
                  size={20}
                  icon={Plus}
                  title="添加附件"
                  onClick={() => attach.current?.click()}
                />
                <Menu
                  label="选择 Agent"
                  className="selector"
                  up
                  header="Agent"
                  items={[
                    ...choices.map<MenuItem>((c) => [
                      agentName(c.id),
                      () => chooseAgent(c.id, c.model.id),
                      <AgentLogo id={c.id} size={16} />,
                      c.id === executor,
                    ]),
                    null,
                    ...bots.map<MenuItem>((b) => [
                      '角色 · ' + (b.id === 'codex' ? '默认' : b.name),
                      () => update({ botId: b.id }),
                      <BIcon name={b.name} size={16} />,
                      b.id === bot.id,
                    ]),
                    null,
                    ['我的 Bot', () => manage('bots'), Bot],
                  ]}
                >
                  <AgentLogo id={executor} size={17} />
                  <span>{bot.name}</span>
                  <ChevronDown size={13} />
                </Menu>
                <i className="split" />
                <Menu
                  label="选择模型"
                  className="selector"
                  up
                  header="模型"
                  items={[
                    ...modelsForAgent.map<MenuItem>((m) => [
                      scope ? m.name + ' · ' + zone(threadRoute(m)) : m.name,
                      () => update({ modelId: m.id }),
                      <BIcon provider={m.provider} size={16} />,
                      m.id === model.id,
                    ]),
                    null,
                    ['管理模型', () => manage('models'), SlidersHorizontal],
                  ]}
                >
                  <span>{model.name}</span>
                  <ChevronDown size={13} />
                </Menu>
              </>
            )}
            {text.trim() && !busy && !held && (
              <span className="rr-compose-hint">Enter 发送 · Shift + Enter 换行</span>
            )}
            <button
              className={'send ' + (canSend || busy ? 'lit' : '')}
              title={busy ? '停止生成' : '发送消息 (Enter)'}
              aria-label={busy ? '停止生成' : '发送消息'}
              disabled={(blocked || held) && !busy}
              onClick={handleSend}
            >
              {busy ? <Square size={13} fill="white" /> : <ArrowUp size={20} strokeWidth={2.4} />}
            </button>
          </div>
        </div>
        <div className="compose-foot">
          <button
            onClick={() => setDialog({ type: 'project', p: project })}
            title={project.path || project.name}
          >
            <Monitor size={14} />
            本地环境
            <ChevronDown size={12} />
          </button>
          {s.handoff?.stage === 'sent' ? (
            <span className="th-readonly-mode">
              <Eye size={14} />
              只读记录
            </span>
          ) : (
            <Menu
              label="模式与权限"
              up
              className="permissions"
              header="模拟权限设置"
              items={['默认权限', '只读模式', '完全访问'].map((name, i) => [
                name,
                () => {
                  update({ mode: name })
                  toast('会话权限已设为' + name)
                },
                [ShieldCheck, Eye, Lock][i],
                s.mode === name,
              ])}
            >
              <ShieldCheck size={14} />
              {s.mode}
              <ChevronDown size={12} />
            </Menu>
          )}
          <button className="demo" title="运行模式" onClick={() => setDialog({ type: 'settings' })}>
            <i />
            本地演示
          </button>
        </div>
      </div>
    </div>
  )
}
