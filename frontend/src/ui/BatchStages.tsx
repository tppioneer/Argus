import './project-bots.css'
export function BatchStages({
  stage,
  phases,
  completed = 0,
  total = 0,
}: {
  stage: number
  phases: string[]
  completed?: number
  total?: number
}) {
  return (
    <>
      <ol className="bot-stages" aria-label="批次进度">
        {phases.map((text, i) => (
          <li
            key={text}
            aria-current={stage === i ? 'step' : undefined}
            className={stage > i ? 'complete' : ''}
          >
            <b>{i < stage ? '✓' : i + 1}</b>
            {text}
          </li>
        ))}
      </ol>
      {total > 0 && (
        <div className="bot-progress">
          <progress value={completed} max={total} />
          <small>
            {completed} / {total} 已回传
          </small>
        </div>
      )}
    </>
  )
}
