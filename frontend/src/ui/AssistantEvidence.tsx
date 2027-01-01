import { useState } from 'react'
import {
  BookOpen,
  FileCode2,
  GitCommitHorizontal,
  MessageSquareText,
  Pin,
  ShieldCheck,
  X,
  ArrowUpRight,
} from 'lucide-react'
import { host } from '../client/projectBots.js'
import { Dialog } from './Controls.js'
import { highlight } from './Inspector.js'
import { sourceLanguage } from '../client/sources.js'
import type { HelperConfig } from './ProjectAssistant.js'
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
export function ReadScope({
  config: c,
  set,
}: {
  config: HelperConfig
  set: (c: HelperConfig) => void
}) {
  const [show, open] = useState(false)
  const [share, allow] = useState(false)
  return (
    <div className="ev-scope">
      <div>
        <b>只读检索代码仓</b>
        <button
          type="button"
          onClick={() => {
            allow(!!c.ShareSnippets)
            open(true)
          }}
        >
          <ShieldCheck size={14} />
          查看范围
        </button>
        <button
          type="button"
          className="pa-switch"
          role="switch"
          aria-label="只读检索代码仓"
          aria-checked={!!c.ReadRepository}
          onClick={() => set({ ...c, ReadRepository: !c.ReadRepository, ShareSnippets: false })}
        >
          <i />
        </button>
      </div>
      <small>
        {!c.ReadRepository
          ? '仅核对项目会话摘要。'
          : c.ShareSnippets
            ? '提问时允许发送必要片段，草稿只在本机匹配。'
            : '仓库仅在本机检索，模型仍可分析获准的会话摘要。'}
      </small>
      {show && (
        <Dialog title="只读检索范围" close={() => open(false)}>
          <div className="ev-body">
            <b>当前项目及其受管工作区</b>
            <p>
              按需检索源码、项目文档和本地 Git
              记录，跳过隐藏文件、依赖与常见密钥。助手不能写入、执行工程命令或调用外部工具。
            </p>
            <b>哪些仓库内容可以提供给助手模型？</b>
            {[false, true].map((on) => (
              <button
                type="button"
                key={String(on)}
                className="ev-policy"
                aria-pressed={share === on}
                onClick={() => allow(on)}
              >
                <i />
                <span>
                  <b>{on ? '允许发送必要片段' : '仅本机检索（推荐）'}</b>
                  <small>
                    {on
                      ? '向 ' + c.Agent + ' · ' + c.Model + ' 提供相关路径及筛选后的原文摘录。'
                      : '代码、路径和差异留在本机。'}
                  </small>
                </span>
              </button>
            ))}
            <small>
              会话摘要和你主动输入的问题可能包含代码。可随时关闭，已发出的内容无法撤回。
            </small>
          </div>
          <footer>
            <button type="button" onClick={() => open(false)}>
              取消
            </button>
            <button
              className="primary"
              type="button"
              onClick={() => {
                set({ ...c, ReadRepository: true, ShareSnippets: share })
                open(false)
              }}
            >
              应用到设置
            </button>
          </footer>
        </Dialog>
      )}
    </div>
  )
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
            <div className="ev-line" key={x.Version + x.Path + x.Message}>
              <button onClick={() => view(x)}>
                <Icon size={17} />
                <span>
                  <small>
                    {kinds[x.Kind]}　{locationOf(x)}
                  </small>
                  <b>{x.Excerpt || x.Path}</b>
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
