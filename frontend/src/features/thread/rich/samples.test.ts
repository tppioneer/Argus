import test from 'node:test'
import assert from 'node:assert/strict'
import { followUp } from './samples'

test('separate chart, image, diagram, and code requests in chat', () => {
  assert.equal(followUp('看图表')?.report, 'chart')
  assert.equal(followUp('看图')?.report, 'image')
  assert.equal(followUp('看图片')?.report, 'image')
  assert.equal(followUp('展示流程图')?.report, 'flow')
  assert.equal(followUp('展示代码')?.report, 'code')
})
