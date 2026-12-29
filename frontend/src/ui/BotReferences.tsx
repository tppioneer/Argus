import { useLayoutEffect, useRef, useState } from 'react'
import type { BotMessage, BotReference } from '../client/projectBots.js'
import { useBotPort } from './BotPort.js'
import { Dialog } from './Controls.js'
import { CodePreview, type CodePage } from './LiveReply.js'

type Source = NonNullable<BotMessage['Sources']>[number]
export type OpenLink = (
  message: BotMessage,
  ref: string,
  part?: BotReference['Part'],
  index?: number,
) => void

export function useBotReferences(
  BotID: string,
  ConversationID: string,
  drawer: string,
  closeDrawer: () => void,
  report: (message: string) => void,
) {
  const host = useBotPort()
  const [page, show] = useState<CodePage>()
  const [choice, choose] = useState<{ query: BotReference; sources: Source[] }>()
  const sequence = useRef(0)
  useLayoutEffect(() => {
    show(undefined)
    choose(undefined)
    return () => {
      sequence.current++
    }
  }, [BotID, ConversationID])
  useLayoutEffect(() => {
    if (drawer) close()
  }, [drawer])

  function close() {
    sequence.current++
    show(undefined)
    choose(undefined)
  }

  async function open(query: BotReference) {
    const n = ++sequence.current
    choose(undefined)
    report('')
    try {
      const result = await host<CodePage>('OpenBotReference', query)
      if (n === sequence.current && !result.External) {
        closeDrawer()
        show(result)
      }
    } catch (error) {
      if (n === sequence.current) report(String(error))
    }
  }

  const visit: OpenLink = (message, Ref, Part = 'body', Index = 0) => {
    const refs = Part === 'finding' ? message.Findings?.[Index]?.Refs : undefined
    const sources = [...new Map((refs || []).map((r) => [r.SessionID, r])).values()]
    const query = { BotID, ConversationID, MessageID: message.ID, Part, Index, Ref, SessionID: '' }
    if (sources.length > 1 && !/^(?:https?:\/\/|(?:localhost|[\d.]+):\d+)/i.test(Ref)) {
      sequence.current++
      choose({ query, sources })
    } else void open(query)
  }
  const content = (
    <>
      {page && (
        <div className="bot-source-preview">
          <CodePreview key={page.Path} page={page} back={false} close={close} />
        </div>
      )}
      {choice && (
        <Dialog title="选择文件所在的子任务" close={() => choose(undefined)}>
          <section className="topic-confirm">
            <small>{choice.query.Ref}</small>
            {choice.sources.map((source, index) => (
              <button
                className="guide"
                key={source.SessionID}
                onClick={() => void open({ ...choice.query, SessionID: source.SessionID })}
              >
                {index + 1}. {source.Title || source.TaskID} · {source.SessionID.slice(0, 8)}
              </button>
            ))}
          </section>
        </Dialog>
      )}
    </>
  )
  return { visit, content, reading: !!page }
}
