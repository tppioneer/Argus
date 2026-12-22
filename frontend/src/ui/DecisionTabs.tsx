import './inbox.css'
export function DecisionTabs({ done, change }: { done: boolean; change: (done: boolean) => void }) {
  return (
    <div className="switch">
      {['待我处理', '已处理'].map((text, i) => (
        <button key={text} aria-pressed={done === !!i} onClick={() => change(!!i)}>
          {text}
        </button>
      ))}
    </div>
  )
}
