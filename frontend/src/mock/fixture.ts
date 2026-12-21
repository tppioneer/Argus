import type { Change, Project, Report, Session } from '../contracts/argus.js'

// Identical basenames are deliberate. Paths never reach the operating system.
export const projects: readonly Project[] = [
  {
    id: 'orbit',
    name: 'Orbit Web',
    path: 'D:\\Projects\\orbit-web',
    branch: 'main',
    baseRevision: 'orbit-1',
  },
  {
    id: 'nova',
    name: 'Nova API',
    path: 'D:\\Projects\\nova-api',
    branch: 'main',
    baseRevision: 'nova-1',
  },
  {
    id: 'copy',
    name: 'Orbit Web',
    path: 'D:\\Archive\\orbit-web',
    branch: 'develop',
    baseRevision: 'copy-1',
  },
]
export const quotaSample = '接入 GitHub 登录，保留 Google 登录，补齐授权回调测试。'
export const parts = ['已定位登录回调。', '发现同邮箱账号冲突。', '需要先确定账号关联规则。']

const auth = (action: string) =>
  [
    "import { link, verifyEmailThenLink } from './account'",
    '',
    'export async function signIn(account: Account) {',
    '  if (!account.email) {',
    "    throw new Error('缺少邮箱')",
    '  }',
    '',
    '  // 处理同邮箱的 GitHub 身份',
    '  return ' + action + '(account)',
    '}',
  ].join('\n')
const form = (label: string) =>
  [
    "import { useState } from 'react'",
    '',
    'type Props = {',
    '  onLogin: () => Promise<void>',
    '}',
    '',
    'export function LoginForm({ onLogin }: Props) {',
    '  const [busy, setBusy] = useState(false)',
    '',
    '  async function startLogin() {',
    '    setBusy(true)',
    '    try {',
    '      await onLogin()',
    '    } finally {',
    '      setBusy(false)',
    '    }',
    '  }',
    '',
    '  return (',
    '    <section className="login">',
    '      <h2>使用 GitHub 登录</h2>',
    '      <button disabled={busy}',
    '        onClick={startLogin}>',
    '        ' + label,
    '      </button>',
    '    </section>',
    '  )',
    '}',
  ].join('\n')
export const changes: Change[] = [
  {
    path: 'src/auth.ts',
    language: 'TypeScript',
    before: auth('link'),
    after: auth('verifyEmailThenLink'),
  },
  {
    path: 'src/login-form.tsx',
    language: 'TSX',
    before: form('关联账号'),
    after: form('验证邮箱后关联'),
  },
  {
    path: 'scripts/check-login.ps1',
    language: 'PowerShell',
    before: '',
    after: [
      '# 输出只读检查项',
      'param([string] $Provider = "GitHub")',
      '',
      '$Checks = @("同邮箱验证", "取消登录")',
      'foreach ($Check in $Checks) {',
      '  Write-Output "$Provider / $Check"',
      '}',
    ].join('\n'),
  },
]
export function plan(session: Session, project: Project, split: boolean): Report {
  const version = session.reports.length + 1
  const files = changes.slice(0, version > 1 ? 2 : 3).map((c) => c.path)
  const choice = split ? '创建独立账号' : '先验证邮箱，再关联账号'
  return {
    id: session.id + '-report-' + version,
    version,
    projectId: project.id,
    sessionId: session.id,
    threadId: session.threadId,
    turnId: session.turnId!,
    baseRevision: project.baseRevision,
    path: 'C:\\ArgusMock\\reports\\' + session.id + '-v' + version + '.md',
    files,
    markdown: [
      '# 登录回调分析 · v' + version,
      '项目 ' +
        project.name +
        '（' +
        project.id +
        '） · 会话 ' +
        session.id +
        ' · 来源 ' +
        session.threadId,
      '轮次 ' + session.turnId + ' · 基线 ' + project.baseRevision,
      '## 根因',
      '同邮箱被直接视为同一人，回调缺少身份核验。',
      '## 方案',
      choice + '。',
      '## 目标文件',
      ...files.map((file) => '- ' + file),
      '## 验证',
      '仅在单独授权后模拟 pnpm test login，核对同邮箱与取消登录两条路径。',
    ].join('\n'),
  }
}
export function diff(report: Report, split: boolean) {
  const result = structuredClone(changes.filter((c) => report.files.includes(c.path)))
  if (split) {
    result[0]!.after = auth('createSeparateAccount').replace(
      'link, verifyEmailThenLink',
      'createSeparateAccount',
    )
    result[1]!.after = form('创建独立账号')
  }
  return result
}
