import test from 'node:test'
import assert from 'node:assert/strict'
import { parseInput, parseMarkdown } from '../../src/features/bot/localIntake.ts'

test('paste one or many local paths, preserving the original spellings in input order', () => {
  const first = 'D:\\Reports\\Orbit\\80632517.md',
    second = 'D:\\Reports\\Nova\\80632608.md'
  assert.deepEqual(parseInput(first), { paths: [first], titles: [], note: '' })
  assert.deepEqual(
    parseInput(['请分发以下分析文档', first, second, first, '等我确认后再修改'].join('\r\n')),
    { paths: [first, second], titles: [], note: '请分发以下分析文档\n等我确认后再修改' },
  )
  const windows = String.raw`D:\分析结果\订单问题.MD`
  const paths = [
    './方案/示例.md',
    '../docs/analysis.markdown',
    windows,
    '45.md',
    '/Users/李明/文档/分析.md',
  ]
  assert.deepEqual(parseInput(paths.join('、')), { paths, titles: [], note: '' })
  assert.deepEqual(parseInput('单号 123\n- ./a.md\n- ./a.md\n- ./b.md'), {
    paths: ['./a.md', './b.md'],
    titles: [],
    note: '单号 123',
  })
})

test('quoted spaces and punctuation do not break paths; surrounding notes remain prose', () => {
  const windows = String.raw`C:\My Project\notes\review.md`
  const text = '按文档分发 “/Users/Alice/a b.MD” "' + windows + '" `name with spaces.md`'
  assert.deepEqual(parseInput(text), {
    paths: ['/Users/Alice/a b.MD', windows, 'name with spaces.md'],
    titles: [],
    note: '按文档分发',
  })
  assert.deepEqual(parseInput('/Users/Alice/my project/a.md').paths, [
    '/Users/Alice/my project/a.md',
  ])
  assert.deepEqual(parseInput('读取：~/notes/a.md，等待确认').paths, ['~/notes/a.md'])
})

test('URLs, references to non-Markdown files and plain chat are not local documents', () => {
  for (const line of [
    'https://foo.example/notes/a.md',
    'http://localhost:8080/x.markdown',
    'ftp://example.org/xx.md',
    '//server.example/x.md',
    'www.example.org/x.md',
    '/tmp/plan.md.bak',
    'index.html',
    './demo.md?flag=1',
  ]) {
    assert.deepEqual(parseInput(line), { paths: [], titles: [], note: line })
  }
  assert.deepEqual(parseInput('查看 https://e.test/online.md 和 ./docs/local.md').paths, [
    './docs/local.md',
  ])
})

test('explicit titles, numbered lists and multiple bare titles are accepted', () => {
  const a = '订单列表翻页后筛选条件丢失',
    b = '批量上传在第十个文件处中断',
    c = '小屏幕下表头遮挡第一行'
  assert.deepEqual(parseInput('按标题分析以下问题，先给方案\n1. ' + a + '\n2. ' + b), {
    paths: [],
    titles: [a, b],
    note: '按标题分析以下问题，先给方案',
  })
  for (const intro of ['按标题分别分析，等我确认方案再改', '先分别分析，等我确认再改']) {
    assert.deepEqual(parseInput(intro + '\n1. ' + a + '\n2. ' + b), {
      paths: [],
      titles: [a, b],
      note: intro,
    })
  }
  for (const prefix of ['分析问题：', '追加标题：', '问题单标题：', '按标题分析: ']) {
    assert.deepEqual(parseInput(prefix + c), { paths: [], titles: [c], note: '' })
  }
  assert.deepEqual(parseInput('问题单标题：' + a + '\n请先分析，不要改代码'), {
    paths: [],
    titles: [a],
    note: '请先分析，不要改代码',
  })
  assert.deepEqual(parseInput(a + '\n' + b + '\n' + a), { paths: [], titles: [a, b], note: '' })
  assert.deepEqual(parseInput(a), { paths: [], titles: [], note: a })
})

test('status requests, approval and ticket commands stay in the chat', () => {
  for (const s of [
    '进度如何？',
    '查询进度\n汇总当前结果',
    '追加 80632915\n追加单号：12345678',
    '确认方案\n开始修改',
    '继续执行\n先别改',
    '处理 DTS 80632517、80632608',
  ]) {
    assert.deepEqual(parseInput(s), { paths: [], titles: [], note: s })
  }
})

test('Markdown and plain-text reports support alternative section names and list items', () => {
  const report =
    '# 弱网重复提交\n\n项目：Orbit\n## 一、根因\n没有幂等保护\n### 2. 修复方案\n1. 复用请求 ID\n2. 重试\n## 验证建议\n模拟网络超时\n## 其他\n无'
  assert.deepEqual(parseMarkdown(report), {
    title: '弱网重复提交',
    cause: '没有幂等保护',
    plan: '1. 复用请求 ID\n2. 重试',
    check: '模拟网络超时',
  })
  assert.deepEqual(
    parseMarkdown(
      '标题：登录超时\n项目：Nova\n原因分析\n超时阈值低\n建议：调整阈值\n验证：重试登录',
    ),
    { title: '登录超时', cause: '超时阈值低', plan: '调整阈值', check: '重试登录' },
  )
  assert.deepEqual(
    parseMarkdown('标题\n上传失败\n**根因**：限流\n**修改方案**：延时重试\n**回归验证**：批量上传'),
    { title: '上传失败', cause: '限流', plan: '延时重试', check: '批量上传' },
  )
})

test('missing fields are empty and supplied markup is only text', () => {
  assert.deepEqual(parseMarkdown(''), { title: '', cause: '', plan: '', check: '' })
  assert.deepEqual(parseMarkdown('## 原因分析\n网络异常'), {
    title: '',
    cause: '网络异常',
    plan: '',
    check: '',
  })
  assert.deepEqual(parseMarkdown('# 测试\n## 修改方案\n<script>alert(1)</script>'), {
    title: '测试',
    cause: '',
    plan: '<script>alert(1)</script>',
    check: '',
  })
})
