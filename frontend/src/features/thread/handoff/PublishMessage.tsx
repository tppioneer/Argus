import { ArrowRight, GitPullRequest, Info, Upload } from 'lucide-react'
import { PastedText } from '../rich/LocalLinks'
import type { PublishSettings } from './publish'

export function PublishMessage({ text, settings }: { text: string; settings: PublishSettings }) {
  const Icon = settings.method === 'mr' ? GitPullRequest : Upload
  return (
    <div className="user">
      <section className="qa-prompt" aria-label="提交提示词">
        <header>
          <Icon size={16} />
          git {settings.method}
          <ArrowRight size={14} />
          <strong>
            {settings.method === 'push' ? 'origin/' : ''}
            {settings.target}
          </strong>
          <small>{settings.rebase ? '先 rebase · 快捷提交' : '快捷提交'}</small>
        </header>
        <div>
          <PastedText text={text} />
        </div>
      </section>
    </div>
  )
}

export function PublishReceipt({ text }: { text: string }) {
  return (
    <div className="qa-receipt">
      {text.split('\n').map((line, i) => (
        <p key={i}>{line}</p>
      ))}
      <div>
        <Info size={14} />
        本地演示 · 未执行 Git 命令
      </div>
    </div>
  )
}
