import { enterToSend } from '../../components/chat/enterToSend'
import {
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  Check,
  CheckCircle2,
  ChevronRight,
  FileCode2,
  Inbox,
  Paperclip,
  PauseCircle,
} from 'lucide-react'
import type { RefObject, SyntheticEvent } from 'react'
import { fileNames, files, openai } from './fixtures'
import { logo, pad } from './marks'
import type { Panel, Resume } from './queue'
function Syntax({ txt }: { txt: string }) {
  return txt
    .split(
      /(\b(?:export|function|const|return|if|true|false|null|describe|it|expect)\b|"[^"]+"|\b(?:Date|Invitation|number)\b|\b\w+(?=\())/g,
    )
    .map((s, i) =>
      i % 2 === 0 ? (
        s
      ) : (
        <b
          key={i}
          className={
            s.startsWith('"')
              ? 'lit'
              : /^(Date|Invitation|number)$/.test(s)
                ? 'type'
                : /^(export|function|const|return|if|true|false|null)$/.test(s)
                  ? 'kw'
                  : 'fn'
          }
        >
          {s}
        </b>
      ),
    )
}
type ReviewProps = {
  file: number
  setFile: (idx: number) => void
  anchor: number
  setAnchor: (n: number) => void
  seen: number[]
  mark: () => void
  scroller: RefObject<HTMLDivElement | null>
  queue: Panel
  jump: () => void
}
export function Review({
  file,
  setFile,
  anchor,
  setAnchor,
  seen,
  mark,
  scroller,
  queue,
  jump,
}: ReviewProps) {
  const f = fileNames[file]
  return (
    <div className="review">
      <div className="sec-head">
        <strong>文件变更</strong>
        <span className="counter">2</span>
        {pad}
        <span className="gitstat">
          <b>+7</b>
          <em>−1</em>
        </span>
      </div>
      <div className="tabs-file">
        {fileNames.map((name, i) => (
          <button key={i} onClick={() => setFile(i)} className={file === i ? 'sel' : ''}>
            <span className="ts">TS</span>
            {name}
            {seen.includes(i) && <CheckCircle2 size={14} color="#129972" />}
          </button>
        ))}
      </div>
      <div className="file-path">
        src <ChevronRight size={12} /> access <ChevronRight size={12} /> <strong>{f}</strong>
        {pad}
        <button onClick={jump} className="anchor-link">
          <Bookmark size={14} />第 {anchor} 行
        </button>
      </div>
      <div className="codebox" ref={scroller}>
        <div className="hunk">@@ {file ? '−18,17 +18,23' : '−34,22 +34,22'} @@</div>
        {files[file].map(([n, t, cls], i) => (
          <button
            data-line={n}
            aria-label={'定位第 ' + n + ' 行'}
            title="点击行号保留阅读位置"
            disabled={n === '−'}
            onClick={() => typeof n === 'number' && setAnchor(n)}
            key={i}
            className={'code-line ' + (cls || '') + (anchor === n ? ' row-focus' : '')}
          >
            <span className="pin">
              {anchor === n && <Bookmark fill="currentColor" size={12} />}
            </span>
            <time>{n}</time>
            <i>{cls === 'plus' ? '+' : cls === 'minus' ? '−' : ''}</i>
            <code>
              <Syntax txt={t} />
            </code>
          </button>
        ))}
      </div>
      <div className="file-footer">
        <span>
          <CheckCircle2 size={16} color="#0c9d70" />
          {seen.length} / 2 个文件已查看
        </span>
        {pad}
        {seen.includes(file) ? (
          <button disabled={!!queue} className="mini next-file" onClick={() => setFile(1 - file)}>
            查看另一个文件
            <ArrowRight size={15} />
          </button>
        ) : (
          <button disabled={!!queue} className="mini mark-read" onClick={mark}>
            <Check size={16} />
            标记已查看
          </button>
        )}
      </div>
    </div>
  )
}
type ConversationProps = {
  pause: boolean
  action: () => void
  dismiss: () => void
  alert: boolean
  decisions: number
  waiting: number
  routeCount: number
  returned: Resume | null
  focusLine: string
  draft: string
  setDraft: (text: string) => void
  input: RefObject<HTMLTextAreaElement | null>
  remember: (event: SyntheticEvent<HTMLTextAreaElement>) => void
  allowed: boolean
  send: () => void
  sent: string
  jump: () => void
}
export function Conversation({
  pause,
  action,
  dismiss,
  alert,
  decisions,
  waiting,
  routeCount,
  returned,
  focusLine,
  draft,
  setDraft,
  input,
  remember,
  send,
  allowed,
  sent,
  jump,
}: ConversationProps) {
  return (
    <div className="convo">
      <div className="sec-head">
        <strong>当前会话</strong>
        {pad}
        <span className="quiet">
          <CheckCircle2 size={15} />
          本轮完成
        </span>
      </div>
      <div className="convo-inner">
        <p className="user-text">邀请链接到了过期时间仍能使用。帮我检查判断逻辑，补上测试。</p>
        <div className="speaker">
          {logo(openai, 21)}
          <b>Codex</b>
          <small>GPT-5.4</small>
        </div>
        <p>原来的判断只拦截晚于过期时间的请求。现在，时钟刚好走到过期时间时，链接也会失效。</p>
        <div className="facts">
          <div>
            <FileCode2 size={16} />
            invitation.ts<span>+1　−1</span>
          </div>
          <div>
            <FileCode2 size={16} />
            invitation.test.ts<span>+6</span>
          </div>
          <div>
            <CheckCircle2 size={16} />
            现有测试通过<span>12 / 12</span>
          </div>
        </div>
        <p>新增用例验证了已过期的链接，还缺一条时间恰好相等的测试。</p>
        {sent && (
          <>
            <p className="user-text extra">{sent}</p>
            <div className="sent-state">
              <Check size={15} />
              已记录补充要求 · 离线演示
            </div>
          </>
        )}
      </div>
      <div className="lower">
        {returned && !pause && (
          <div className="resume">
            <div>
              <BookmarkCheck size={17} />
              <b>接着上次的位置</b>
              {pad}
              <button onClick={jump} className="jump">
                {focusLine}
                <ArrowUpRight size={14} />
              </button>
            </div>
            <p>{returned.note}</p>
            <small>{returned.info}</small>
          </div>
        )}
        {pause && (
          <div className={'pulse ' + (alert ? 'block-all' : '')}>
            <div>
              {alert ? <PauseCircle size={17} /> : <Inbox size={17} />}
              <b>{alert ? '剩余 ' + waiting + ' 项都在等你' : decisions + ' 个决定待处理'}</b>
              {pad}
              <small>小汐 · 后台</small>
            </div>
            <p>
              {routeCount > 1
                ? '指定一次项目，' + routeCount + ' 项只读分析就能继续。'
                : routeCount
                  ? '有 1 项分析需要指定项目。'
                  : '修改方案已回传，等待你确认。'}
              {decisions > 1 ? '另有一份修改方案待确认。' : ''}
            </p>
            <div>
              <button className="dismiss" onClick={dismiss}>
                稍后再看
              </button>
              {pad}
              <button className="primary handle" onClick={action}>
                现在处理
                <ArrowRight size={15} />
              </button>
            </div>
          </div>
        )}
        <div className="composer-a">
          <textarea
            onKeyDown={(event) => enterToSend(event, send)}
            rows={2}
            ref={input}
            onSelect={remember}
            onBlur={remember}
            aria-label="当前会话的草稿"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="补充要求…"
          />
          <div>
            <Paperclip size={16} />
            <span>当前会话</span>
            {pad}
            <span>{!allowed ? '当前外部模型受限，已保留草稿' : draft ? '未发送草稿' : ''}</span>
            <button
              disabled={!allowed || !draft.trim()}
              className="send"
              onClick={send}
              title="模拟发送"
            >
              <ArrowUp size={18} />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
