import { FolderInput, History, MessageSquare, Pin, PinOff } from 'lucide-react'
import { AgentIcon } from '../../components/ui'
import { agents, logos, type Thread } from './model'
import type { HistoryController } from './useHistory'

export function Logo({ a }: { a: number }) {
  return <AgentIcon className="agent" src={logos[a]!} name={agents[a]!} />
}

export function MoveLabel({ toHistory }: { toHistory: boolean }) {
  return toHistory ? (
    <>
      <History />
      移回历史会话
    </>
  ) : (
    <>
      <FolderInput />
      移到项目列表
    </>
  )
}

export type RowProps = { thread: Thread; controller: HistoryController }

export function ThreadActions({
  thread,
  controller,
  sidebar = false,
}: RowProps & { sidebar?: boolean }) {
  const { menu, pin, preview, move } = controller
  const kind = sidebar ? 'sidebar' : 'row'
  if (!menu || menu === 'filter' || menu.kind !== kind || menu.id !== thread.id) return null
  const className = sidebar
    ? 'subpop' + (menu.above ? '' : ' below')
    : 'actionmenu' + (menu.above ? ' up' : '')
  return (
    <div className={'pop ' + className} onClick={(e) => e.stopPropagation()}>
      <button onClick={() => preview(thread, sidebar)}>
        <MessageSquare />
        查看会话
      </button>
      {!thread.hist && (
        <button onClick={() => pin(thread)}>
          {thread.pin ? <PinOff /> : <Pin />}
          {thread.pin ? '取消置顶' : '置顶会话'}
        </button>
      )}
      <button
        className={sidebar ? undefined : 'move'}
        onClick={() => move([thread.id], !thread.hist)}
      >
        <MoveLabel toHistory={!thread.hist} />
      </button>
    </div>
  )
}
