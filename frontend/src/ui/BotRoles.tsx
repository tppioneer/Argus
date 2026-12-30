import {
  Check,
  ClipboardCheck,
  Layers,
  MessagesSquare,
  Search,
  ShieldCheck,
  Terminal,
} from 'lucide-react'
import { Dialog } from './Controls.js'

const permissions = [
  [MessagesSquare, '讨论与查询', '用户材料、项目任务和已勾选的外部工具', true, '本任务'],
  [Layers, '规划与委派', '向 Argus 提交分工建议', true, '—'],
  [Search, '源码检索与根因排查', '单项只读分析也需要委派', false, '按任务'],
  [Terminal, '修改与验证', '修改任务使用独立工作树，原生权限由执行者判断', false, '按原生配置'],
  [ClipboardCheck, '确认任务完成', '由 Argus 核对执行回执', false, '—'],
] as const
export function BotRoles({ close }: { close: () => void }) {
  return (
    <Dialog title="角色与执行权限" close={close}>
      <div className="bot-roles">
        <div className="role-tip">
          <ShieldCheck size={16} />
          强制委派<span>固定规则 · 不可关闭</span>
        </div>
        <div className="role-grid">
          <span />
          能力范围<span>主控</span>
          <span>子 Agent</span>
        </div>
        {permissions.map(([Icon, name, detail, host, worker]) => (
          <div className="role-grid" key={name}>
            <Icon size={16} />
            <div>
              <strong>{name}</strong>
              <small>{detail}</small>
            </div>
            <span>{host ? <Check color="#069973" aria-label="允许" size={16} /> : '—'}</span>
            <span>{worker}</span>
          </div>
        ))}
        <p className="role-tip">
          主控和子 Agent
          使用独立会话。外部工具可能改变业务数据。需要强制只读时，请在服务端限制权限。批次授权不替代原生确认。
        </p>
        <div className="review-actions">
          <button className="primary" onClick={close}>
            返回创建
          </button>
        </div>
      </div>
    </Dialog>
  )
}
