import test from 'node:test'
import assert from 'node:assert/strict'
import { sessionSources } from './sessionSources'
const root = 'D:/Work/app'

test('only code supplied by this conversation can be previewed', () => {
  const file = { path: 'src/main.go', content: 'package main' }
  const refs = sessionSources(
    {
      id: 'demo',
      messages: [
        {
          role: 'u',
          text: 'test.py',
          files: ['test.py'],
          sources: [{ path: 'test.py', content: 'print(0)' }],
        },
        {
          role: 'a',
          text: 'src/main.go',
          sources: [
            file,
            { path: 'doc.md', content: 'docs' },
            { path: 'https://example.org/main.ts', content: 'a' },
          ],
        },
      ],
    },
    root,
  )
  assert.equal(refs.resolve('D:/Work/app/src/main.go'), file)
  for (const path of [
    'doc.md',
    'test.py',
    'main.ts',
    'D:/other/src/main.go',
    'Hero.tsx',
    'auth.ts',
  ]) {
    assert.equal(refs.resolve(path), undefined, path)
  }
})
test('login code tracks the original and modified versions in the review', () => {
  const login = { id: 's0', messages: [] }
  const file = sessionSources(login, root).resolve('login-form.tsx')
  assert.ok(file)
  assert.match(file.content, /login\('github'\)/)
  assert.equal(file.content.split('\n')[13], 'export function LoginForm() {')
  const original = sessionSources({ ...login, discarded: true }, root).resolve('login-form.tsx')
  assert.ok(original)
  assert.doesNotMatch(original.content, /login\('github'\)/)
})
