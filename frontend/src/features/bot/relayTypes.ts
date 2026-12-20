import type { Action, Batch, Session } from './dispatch'

export type MenuItem = 'new' | 'search' | 'inbox' | 'bot' | 'agents'
export type BotView = MenuItem | 'session' | 'create'
export type SessionLink = Pick<Session, 'phase' | 'sessionId' | 'projectId' | 'title' | 'worker'>
export type SummaryThread = Pick<
  Batch,
  'initialPaths' | 'initialTitles' | 'note' | 'appended' | 'skipped'
>
export type PreviewDocument = Session | { title: string; path: string; body: string }
export type OpenSession = (row: Session) => void
export type PreviewFile = (document: PreviewDocument) => void
export type Respond = (action: Action) => void
export type Dispatch = (ids: string[], action: Action) => void
export type SummaryProps = {
  rows: Session[]
  open: OpenSession
  preview: PreviewFile
  dispatch: Dispatch
}
