import type { BotProfile, Snapshot } from '../contracts/argus.js'
const base: BotProfile = {
  id: 'default',
  name: '小汐',
  host: 'codex',
  instructions: [
    { tools: [], text: '' },
    { tools: [], text: '' },
  ],
  examples: [
    { title: '本地文档', text: '收集已有会话的分析报告', input: '' },
    {
      title: '按标题分析',
      text: '先分析登录问题，等我确认再改',
      input: 'GitHub 登录同邮箱账号关联异常\n取消授权后无法重新登录',
    },
    { title: '收集结果', text: '看看哪些方案还需要我确认', input: '看看哪些方案还需要我确认' },
  ],
}
export const profiles = (state: Snapshot) => state.bots?.profiles ?? [base]
export const currentBot = (state: Snapshot) =>
  profiles(state).find((p) => p.id === state.bots?.active) ?? base
export const baseProfile = () => structuredClone(base)
