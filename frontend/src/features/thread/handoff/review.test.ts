import assert from 'node:assert/strict'
import test from 'node:test'
import {
  defaultModels,
  defaultProjects,
  defaultSessions,
  sessionAgent,
  sourceAgent,
  task,
  type Session,
} from '../store'
import { actionSource, transfer, transferRequest } from './state'

const project = { ...defaultProjects[0], branch: 'main' }
const deepseek = { id: 'deepseek', model: defaultModels.find((m) => m.id === 'deep-main')! }

test('a model preference and a persona do not rename a conversation or change its source', () => {
  const [login, report, sidebar] = defaultSessions
  assert.equal(sessionAgent(report), 'claude')
  assert.equal(report.modelId, 'sonnet')
  assert.equal(report.messages.at(-1)?.bot, 'Claude Code')
  assert.equal(sessionAgent(sidebar), 'gemini')
  assert.equal(sidebar.modelId, 'pro')
  const changed = { ...login, botId: 'review', modelId: 'glm', answer: '创建独立账号' }
  assert.equal(actionSource(changed, project)?.handoff?.agent, 'codex')
  const switched = { ...changed, agentId: 'zcode' }
  assert.equal(sessionAgent(switched), 'zcode')
  assert.equal(sourceAgent(switched), 'codex')
  assert.equal(actionSource(switched, project)?.handoff?.agent, 'zcode')
})

test('handoff keeps the business choice across transfers but excludes drafts and old publish prompts', () => {
  const login: Session = {
    ...defaultSessions[0],
    answer: '创建独立账号',
    draft: '草稿勿转交',
    messages: [
      { role: 'u', text: '保留原来的按钮' },
      {
        role: 'u',
        text: '提交到 review',
        publish: { method: 'push', target: 'review', rebase: false },
      },
    ],
  }
  const active = actionSource(login, project)!
  const result = transfer(active, project, deepseek, 'new', 'Codex', 'DeepSeek Harness')!
  assert.equal(result.original.draft, login.draft)
  assert.equal(transferRequest(result.resumed), '保留原来的按钮')
  const review = result.resumed.handoff?.review
  assert.equal(review?.task, task)
  assert.equal(review?.rule, login.answer)
  assert.match(review?.next ?? '', /原账号数据保持独立/)
  assert.doesNotMatch(JSON.stringify(result.resumed), /草稿勿转交|提交到 review/)
  const other = { id: 'zcode', model: defaultModels.find((m) => m.id === 'glm')! }
  const again = transfer(result.resumed, project, other, 'third', 'DeepSeek Harness', 'ZCode')!
  assert.deepEqual(again.resumed.handoff?.review, review)
})
