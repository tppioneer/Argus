import { useState } from 'react'
import {
  BookOpen,
  FileCode2,
  GitCommitHorizontal,
  MessageSquareText,
  Pin,
  X,
  ArrowUpRight,
} from 'lucide-react'
import { host } from '../client/projectBots.js'
import { Dialog } from './Controls.js'
import { highlight } from './Inspector.js'
import { sourceLanguage } from '../client/sources.js'
import './evidence.css'

export type Evidence = {
  Kind: 'session' | 'code' | 'document' | 'commit'
  Path: string
  Line: number
  Session?: string
  Message?: string
  Version: string
  Excerpt?: string
}
export type Matches = { Sources?: Evidence[]; Partial: boolean }
const kinds = { code: '当前代码', document: '项目文档', commit: '本地提交', session: '历史会话' }
const icons = {
  code: FileCode2,
  document: BookOpen,
  commit: GitCommitHorizontal,
  session: MessageSquareText,
}
export function locationOf(x: Evidence) {
  return x.Path + (x.Kind === 'code' || x.Kind === 'document' ? '#L' + x.Line : '')
}
type Props = {
  id: string
  rev: number
  rows: Evidence[]
  pins?: Evidence[]
  visit?: (id: string) => void
  reload?: () => void
}
export function EvidenceList({ id, rev, rows, pins, visit, reload }: Props) {
  const [peek, set] = useState<{ item: Evidence; Start: number; Lines: string[] }>()
  const [error, fail] = useState('')
  async function view(x: Evidence) {
    fail('')
    if (x.Session && visit) {
      visit(x.Session)
      return
    }
    if (x.Kind === 'commit') {
      set({ item: x, Start: 1, Lines: [x.Excerpt || x.Version] })
      return
    }
    try {
      const v = await host<{ Start: number; Lines: string[] }>('ResolveEvidence', id, rev, x)
      set({ ...v, item: x })
    } catch (e) {
      fail(String(e))
    }
  }
  async function pin(x: Evidence, on: boolean) {
    try {
      await host('PinProjectSource', id, rev, x, on)
      reload?.()
    } catch (e) {
      fail(String(e))
    }
  }
  if (!rows.length) return null
  return (
    <>
      <div className="ev-list">
        {rows.map((x) => {
          const Icon = icons[x.Kind]
          const isPin = pins?.some((r) => locationOf(r) === locationOf(x))
          return (
            <div
              className="ev-line"
              key={x.Version + locationOf(x) + x.Message}
              data-location={locationOf(x)}
            >
              <button onClick={() => view(x)}>
                <Icon size={17} />
                <span>
                  <small>
                    {kinds[x.Kind]}
                    {x.Excerpt ? '　' + locationOf(x) : ''}
                  </small>
                  <b>{x.Excerpt || locationOf(x)}</b>
                </span>
                <ArrowUpRight size={15} />
              </button>
              {pins && ['code', 'document'].includes(x.Kind) && (
                <button
                  title={isPin ? '取消固定' : '固定到项目记忆'}
                  aria-pressed={isPin}
                  onClick={() => pin(x, !isPin)}
                >
                  <Pin size={15} />
                </button>
              )}
            </div>
          )
        })}
      </div>
      {error && <p role="alert">{error}</p>}
      {peek && (
        <Dialog drawer custom title="只读来源" close={() => set(undefined)}>
          <div className="ev-body">
            <div className="ev-head">
              <b>只读　·　{kinds[peek.item.Kind]}</b>
              <button aria-label="关闭" onClick={() => set(undefined)}>
                <X size={16} />
              </button>
            </div>
            <small>{locationOf(peek.item)}</small>
            <pre className="ev-src">
              {peek.Lines.map((line, i) => (
                <div key={i} data-hit={peek.Start + i === peek.item.Line}>
                  <em>{peek.Start + i}</em>
                  <code>{highlight(line, sourceLanguage(peek.item.Path))}</code>
                </div>
              ))}
            </pre>
          </div>
        </Dialog>
      )}
    </>
  )
}
