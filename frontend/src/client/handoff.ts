import type { Session, TransferInfo } from '../contracts/argus.js'

export function currentChoice(session: Session) {
  for (let i = session.messages.length - 1; i >= 0; i--) {
    const message = session.messages[i]!
    if (message.answer) return message.answer.optionId
    if (message.transfer) return message.transfer.choice
  }
  return session.handoff?.choice
}

export function handoffContext(source: Session) {
  const reversed = [...source.messages].reverse()
  const prior = reversed.findIndex((message) => !!message.transfer)
  const received = reversed[prior]?.transfer
  const prompt =
    received?.prompt ??
    source.messages.find((m) => m.role === 'user' && !m.answer && !m.guidance && !m.decision)
      ?.text ??
    source.title
  const analysis = (prior === -1 ? reversed : reversed.slice(0, prior)).find(
    (m) => m.role === 'agent' && m.text,
  )?.text
  const choice = currentChoice(source)
  const reportId =
    source.reports.slice(received?.priorReports ?? 0).at(-1)?.id ?? source.handoff?.reportId
  return {
    prompt,
    ...(choice ? { choice } : {}),
    ...(analysis ? { analysis } : {}),
    ...(reportId ? { reportId } : {}),
  }
}

export function choiceLabel(choice: string) {
  return choice === 'split' ? '创建独立账号' : '先验证邮箱，再关联账号'
}

export function handoffText(info: TransferInfo) {
  return [
    info.prompt,
    info.analysis && '已有分析 · ' + info.analysis,
    info.choice && '已确认 · ' + choiceLabel(info.choice),
    info.reportId && '报告引用 · ' + info.reportId,
    info.note && '交接备注 · ' + info.note,
  ]
    .filter(Boolean)
    .join('\n')
}
