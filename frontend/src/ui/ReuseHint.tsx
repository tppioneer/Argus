import { useEffect, useState, type RefObject } from 'react'
import { ArrowUpRight, Link2, Plus, X } from 'lucide-react'
import type { useComposerDraft } from './ComposerDraft.js'
import { host } from '../client/projectBots.js'
import type { HelperConfig } from './ProjectAssistant.js'
import { EvidenceList, locationOf, type Evidence, type Matches } from './AssistantEvidence.js'
import { Dialog } from './Controls.js'
import { Mascot } from './BotHome.js'

export type DraftLinks = { scope: string; Revision: number; Sources: Evidence[] }
export const referenceNote = (links: DraftLinks) =>
  '项目助手 · 请先核对以下现有实现与约定，只补充需求中尚缺的部分。\n' +
  links.Sources.map((x) => '• ' + locationOf(x)).join('\n')

export function ReuseHint({
  id,
  rev,
  scope,
  draft,
  links,
  set,
  recipient,
  input,
}: {
  id: string
  rev: number
  scope: string
  draft: ReturnType<typeof useComposerDraft>
  links?: DraftLinks
  set: (value?: DraftLinks) => void
  recipient: string
  input: RefObject<HTMLTextAreaElement | null>
}) {
  const [matches, update] = useState<Evidence[]>([])
  const [peek, open] = useState(false),
    [skip, ignore] = useState(false)
  useEffect(() => {
    if (!rev || skip || links) return
    let state = 0,
      timer = 0,
      closed = false,
      composing = false
    const node = input.current
    function schedule() {
      const n = ++state
      clearTimeout(timer)
      update((old) => (old.length ? [] : old))
      if (composing || !draft.hasText()) return
      timer = window.setTimeout(async () => {
        const q = draft.read().trim()
        if (q.length < 4 || q.length > 12000 || q.startsWith('/')) return
        const result = await host<Matches>('QueryProjectEvidence', id, rev, q, true).catch(
          () => undefined,
        )
        if (!closed && state === n && result?.Sources?.length) {
          const code = result.Sources.find((x) => x.Kind === 'code')
          const doc = result.Sources.find((x) => x.Kind === 'document')
          if (!code) return
          update(
            [
              code,
              ...(doc ? [doc] : []),
              ...result.Sources.filter((x) => x !== code && x !== doc),
            ].slice(0, 3),
          )
        }
      }, 600)
    }
    const start = () => {
        composing = true
        schedule()
      },
      end = () => {
        composing = false
        schedule()
      }
    node?.addEventListener('compositionstart', start)
    node?.addEventListener('compositionend', end)
    let off: (() => void) | undefined
    host<HelperConfig>('ProjectAssistantSettings', id)
      .then((c) => {
        if (
          !closed &&
          c.Revision === rev &&
          c.Enabled &&
          c.Mode === 'assist' &&
          c.ContextVersion === 1
        ) {
          off = draft.subscribe(schedule)
          schedule()
        }
      })
      .catch(() => {})
    return () => {
      closed = true
      off?.()
      clearTimeout(timer)
      node?.removeEventListener('compositionstart', start)
      node?.removeEventListener('compositionend', end)
    }
  }, [draft, rev, id, links, skip, input])
  const rows = links?.Sources || matches
  if (!rows.length || skip) return null
  function dismiss() {
    open(false)
    ignore(true)
    set(undefined)
  }
  return (
    <div className="ev-hint">
      {links ? <Link2 size={15} /> : <Mascot />}
      <span>
        {links
          ? '项目助手 · 已加入 ' + rows.length + ' 条参考'
          : '发现可能复用的实现　' + rows[0]?.Path}
      </span>
      <button onClick={() => open(true)}>
        {links ? '预览参考' : '查看依据'}
        <ArrowUpRight size={14} />
      </button>
      <button aria-label="忽略参考" onClick={dismiss}>
        <X size={14} />
      </button>
      {peek && (
        <Dialog
          title={links ? '将附上 ' + rows.length + ' 条参考' : '已有实现可以复用'}
          close={() => open(false)}
        >
          <div className="ev-body">
            <small>本机匹配 · {recipient}</small>
            <p>先核对现有实现是否满足新要求。发送时仅附以下说明和位置，不附源码或其他会话内容。</p>
            <EvidenceList id={id} rev={rev} rows={rows} />
            <div style={{ whiteSpace: 'pre-wrap' }}>
              {referenceNote({ scope, Revision: rev, Sources: rows })}
            </div>
          </div>
          <footer>
            <button onClick={dismiss}>{links ? '移除参考' : '忽略'}</button>
            <button
              className="primary"
              onClick={() => {
                if (!links) set({ scope, Revision: rev, Sources: rows })
                open(false)
                input.current?.focus()
              }}
            >
              <Plus size={14} />
              {links ? '返回草稿' : '加入草稿'}
            </button>
          </footer>
        </Dialog>
      )}
    </div>
  )
}
