import { Check, GitPullRequest, Upload } from 'lucide-react'
import './actions.css'
const methods = [
  { method: 'git push', description: '推送到远端分支', Icon: Upload },
  { method: 'git mr', description: '发起企业 PR', Icon: GitPullRequest },
] as const

type Method = (typeof methods)[number]['method']
export function DeliveryMethods({
  method,
  choose,
}: {
  method: Method
  choose: (m: Method) => void
}) {
  return (
    <div className="method">
      {methods.map(({ method: name, description, Icon }) => (
        <button
          key={name}
          aria-label={name}
          aria-pressed={method === name}
          onClick={() => choose(name)}
        >
          <Icon size={19} />
          <span>
            <strong>{name}</strong>
            <small>{description}</small>
          </span>
          {method === name && <Check size={16} />}
        </button>
      ))}
    </div>
  )
}
