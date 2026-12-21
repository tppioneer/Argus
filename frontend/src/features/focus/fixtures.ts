import mcp from '@lobehub/icons-static-svg/icons/mcp.svg'
import type { Task } from './queue'
import openai from '@lobehub/icons-static-svg/icons/openai.svg'
import claude from '@lobehub/icons-static-svg/icons/claude-color.svg'
import deep from '@lobehub/icons-static-svg/icons/deepseek-color.svg'
import opencode from '@lobehub/icons-static-svg/icons/opencode.svg'

import robot from '../../assets/brand/argusBot.svg'
export { robot, mcp, openai, claude, deep, opencode }
export const projects = ['Orbit Web', 'Nova API', 'Atlas Docs']
const titles = ['登录后跳回空白页', '切换租户后导航失效', '退出后仍显示用户名']
export const original = '再补一个刚好到期的用例，确认链接在边界时刻失效。'
export const seed: Task[] = [
  ...titles.map((title, i): Task => ({
    n: 1201 + i,
    title,
    phase: 'route',
    project: '待确认项目',
    kind: 'analysis',
    icon: opencode,
  })),
  { n: 1042, title: '弱网下重复提交订单', phase: 'plan', project: 'Orbit Web', icon: claude },
  {
    n: 1046,
    title: '退出登录后无法返回首页',
    phase: 'running',
    project: 'Orbit Web',
    icon: opencode,
  },
  {
    n: 1048,
    title: '切换租户后仍显示原账号数据',
    phase: 'queued',
    project: 'Orbit Web',
    icon: openai,
  },
  {
    n: 1050,
    title: '订单列表翻页后筛选条件丢失',
    phase: 'done',
    project: 'Orbit Web',
    icon: opencode,
  },
  {
    n: 1051,
    title: '批量上传在第十个文件处中断',
    phase: 'done',
    project: 'Orbit Web',
    icon: opencode,
  },
]
export const fileNames = ['invitation.ts', 'invitation.test.ts']
type DiffLine = [line: number | '−', code: string, change?: 'plus' | 'minus']
export const files: DiffLine[][] = [
  [
    [34, 'export function canAcceptInvite('],
    [35, '  invite: Invitation,'],
    [36, '  now = Date.now(),'],
    [37, ') {'],
    [38, '  if (invite.revoked) return false'],
    [39, ''],
    [40, '  const expiresAt = invite.expiresAt'],
    [41, '  if (expiresAt == null) return true'],
    ['−', '  const expired = now > expiresAt', 'minus'],
    [42, '  const expired = now >= expiresAt', 'plus'],
    [43, ''],
    [44, '  return !expired'],
    [45, '}'],
    [46, ''],
    [47, 'export function getInviteStatus('],
    [48, '  invite: Invitation,'],
    [49, ') {'],
    [50, '  if (invite.revoked) return "revoked"'],
    [51, '  if (!canAcceptInvite(invite)) {'],
    [52, '    return "expired"'],
    [53, '  }'],
    [54, '  return "active"'],
    [55, '}'],
    [56, ''],
  ],
  [
    [18, 'describe("canAcceptInvite", () => {'],
    [19, '  const now = 1743868800000'],
    [20, ''],
    [21, '  it("accepts a valid link", () => {'],
    [22, '    const invite = makeInvite(now + 1)'],
    [23, '    expect(canAcceptInvite(invite, now))'],
    [24, '      .toBe(true)'],
    [25, '  })'],
    [26, '', 'plus'],
    [27, '  it("rejects an expired link", () => {', 'plus'],
    [28, '    const invite = makeInvite(now - 1)', 'plus'],
    [29, '    expect(canAcceptInvite(invite, now))', 'plus'],
    [30, '      .toBe(false)', 'plus'],
    [31, '  })', 'plus'],
    [32, '})'],
    [33, ''],
    [34, 'describe("getInviteStatus", () => {'],
    [35, '  it("recognizes a revoked link", () => {'],
    [36, '    const invite = revokedInvite()'],
    [37, '    expect(getInviteStatus(invite))'],
    [38, '      .toBe("revoked")'],
    [39, '  })'],
    [40, '})'],
  ],
]
