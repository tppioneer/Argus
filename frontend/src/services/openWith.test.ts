import assert from 'node:assert/strict'
import test from 'node:test'
import { readOpenTools, toolFor } from './openWith'

test('both settings default to Windows and reject unknown IDs', () => {
  const prefs = readOpenTools()
  assert.deepEqual(prefs, { webTool: 'system', mdTool: 'system' })
  assert.deepEqual(readOpenTools(JSON.parse('{"webTool":"cmd.exe","mdTool":"chrome"}')), prefs)
  assert.equal(toolFor({ kind: 'web', target: 'https://example.org/a.md' }, prefs), 'system')
  assert.equal(toolFor({ kind: 'file', target: 'D:/Doc.md' }, prefs), 'system')
})

test('web and Markdown routes stay independent, scripts never use file associations', () => {
  const prefs = readOpenTools({ webTool: 'chrome', mdTool: 'vscode' })
  assert.equal(toolFor({ kind: 'web', target: 'https://example.org/report.md' }, prefs), 'chrome')
  assert.equal(toolFor({ kind: 'file', target: 'C:/doc.MD' }, prefs), 'vscode')
  for (const option of [readOpenTools(), prefs]) {
    assert.equal(toolFor({ kind: 'file', target: 'C:/run.ps1' }, option), 'vscode')
    assert.equal(toolFor({ kind: 'file', target: 'C:/report.md.exe' }, option), null)
    assert.equal(toolFor({ kind: 'file', target: 'C:/run.lnk' }, option), null)
  }
})
