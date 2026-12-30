import type { LiveItem } from './live.js'

const start = '<send_user_message_question_reply>'
const end = '</send_user_message_question_reply>'

export type QuestionReply = { question: string; answer: string }

// A recorded user message, never a new request. Keep the wire text intact for replay.
export function codexReply(agent: string, message: Pick<LiveItem, 'Role' | 'Text'>) {
  if (agent !== 'codex' || message.Role !== 'user') return
  const text = message.Text.trim()
  if (!text.startsWith(start) || !text.endsWith(end)) return
  let rows: unknown
  try {
    rows = JSON.parse(text.slice(start.length, -end.length))
  } catch {
    return
  }
  if (!Array.isArray(rows) || !rows.length) return
  const answers: QuestionReply[] = []
  for (const row of rows) {
    if (
      !row ||
      typeof row.question !== 'string' ||
      !row.question.trim() ||
      typeof row.answer !== 'string' ||
      !row.answer.trim()
    )
      return
    answers.push({ question: row.question, answer: row.answer })
  }
  return answers
}
