import assert from 'node:assert/strict'
import test from 'node:test'
import { highlightSource, languageFor } from './sourceSyntax'

test('language comes from the final extension of a source path', () => {
  assert.equal(languageFor(String.raw`D:\项目\home\Hero.TSX`), 'TSX')
  assert.equal(languageFor('src/globals.d.ts'), 'TypeScript')
  assert.equal(languageFor('main.go'), 'Go')
  assert.equal(languageFor('run.PY'), 'Python')
  assert.equal(languageFor('a.hpp'), 'C++')
  assert.equal(languageFor('check.ps1'), 'PowerShell')
  for (const path of ['a.ts.md', 'app.ts/data', 'a.txt', 'https://example.com/main.ts', 'README']) {
    assert.equal(languageFor(path), undefined)
  }
})

test('common source grammars produce tokens and preserve the exact code', () => {
  const samples = {
    c: 'int x = 2;',
    cpp: 'namespace test { int x = 1; }',
    cs: 'public class Example {}',
    go: 'func main() { println("hi") }',
    rs: 'fn main() { let x = 1; }',
    py: 'def add(a, b): return a + b',
    java: 'public static void main(String[] args) {}',
    js: 'export const item = "a";',
    ts: 'const count: number = 5',
    tsx: 'const view = <p id="title">📁</p>',
    jsx: 'let photo = <img />',
    json: '{"key": "value"}',
    yml: 'key: value',
    css: 'h2 { color: red }',
    html: '<main>测试 &amp; abc</main>',
    sql: 'SELECT * FROM app;',
    sh: 'echo "你好"',
    cmd: 'echo hello',
    ps1: 'Write-Host "Hi"',
    php: '<?php echo "hi";',
    kt: 'val name = "test"',
    swift: 'let name = "test"',
  }
  for (const [ext, sample] of Object.entries(samples)) {
    const [tokens] = highlightSource('test.' + ext, sample)
    assert.ok(
      tokens.some((part) => part.kind !== 'plain'),
      ext,
    )
    assert.equal(tokens.map((part) => part.text).join(''), sample, ext)
  }
})

test('line numbers survive Windows newlines, blank lines and multiline comments', () => {
  const code = '/* first\r\n\r\n * last */\r\n\treturn 0;  \r\n'
  const rows = highlightSource('demo.ts', code)
  assert.equal(rows.length, 5)
  assert.equal(rows[2][0].kind, 'comment')
  assert.deepEqual(rows[1], [])
  assert.deepEqual(rows[4], [])
  assert.equal(
    rows.map((row) => row.map((part) => part.text).join('')).join('\n'),
    code.replaceAll('\r\n', '\n'),
  )
  assert.deepEqual(highlightSource('empty.py', ''), [[]])
})

test('unknown files stay plain and HTML source stays text', () => {
  const markup = '<script>alert("hi")</script><img onerror="test">'
  assert.deepEqual(highlightSource('unknown.bin', markup), [[{ kind: 'plain', text: markup }]])
  const parts = highlightSource('view.html', markup).flat()
  assert.equal(parts.map((part) => part.text).join(''), markup)
  assert.ok(parts.some((part) => part.kind === 'tag' && part.text === 'img'))
  assert.ok(parts.some((part) => part.kind === 'property' && part.text === 'onerror'))
})
