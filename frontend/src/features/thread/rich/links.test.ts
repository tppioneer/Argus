import assert from 'node:assert/strict'
import test from 'node:test'
import { splitLinks } from './links'

test('file and site references preserve prose, quotes and punctuation', () => {
  const path = String.raw`C:\Temp\脚本.ps1`
  const host = '192.168.1.20:3000/preview?a=1&b=2#first'
  assert.deepEqual(splitLinks(`脚本：${path}，地址（${host}）。`), [
    '脚本：',
    { kind: 'file', label: path, target: path },
    '，地址（',
    { kind: 'web', label: host, target: 'http://' + host },
    '）。',
  ])
  const url = 'https://127.0.0.1:9999/home'
  assert.deepEqual(splitLinks('(' + url + ').'), [
    '(',
    { kind: 'web', label: url, target: url },
    ').',
  ])
  assert.deepEqual(splitLinks('localhost:3000'), [
    { kind: 'web', label: 'localhost:3000', target: 'http://localhost:3000' },
  ])
})
test('HTTP and HTTPS domains retain the exact URL, port, query and fragment', () => {
  const docs = 'https://api-v2.example.org:8443/文档?a=1&b=x%20y#first'
  const site = 'http://example.com'
  assert.deepEqual(splitLinks(`完整地址：${docs}，另见[主页](${site})。`), [
    '完整地址：',
    { kind: 'web', label: docs, target: docs },
    '，另见',
    { kind: 'web', label: '主页', target: site },
    '。',
  ])
})
test('Markdown links preserve Windows path spaces and use explicit destination labels', () => {
  const path = String.raw`D:\My Project (2)\临时文件\pages.md`
  const url = 'http://127.0.0.1:5173/'
  assert.deepEqual(splitLinks(`查看[报告](<${path}>)和[本地预览](${url})。`), [
    '查看',
    { kind: 'file', label: '报告', target: path },
    '和',
    { kind: 'web', label: '本地预览', target: url },
    '。',
  ])
})
test('untrusted and ambiguous references remain inert text, including Markdown targets', () => {
  for (const target of [
    'foo.localhost:3000',
    '127.0.0.1:80.example.com',
    '127.0.0.1:8080@evil.test',
    'http://127.0.0.1:8080@evil.test',
    'http://user@localhost:8080',
    'https://evil.test/127.0.0.1:80',
    'https://evil.test/localhost:5173',
    'https://user:secret@example.org',
    'https://example.org:65536',
    'https://-example.org',
    'https://example..org',
    'https://example.org\\@other.test',
    'https://127.1',
    'https://0x7f.0.0.1',
    'https://999.0.0.1',
    'https://192.168.012.1',
    'example.org:3000',
    '//example.org',
    'ftp://example.org',
    'javascript:https://example.org',
    '127.0.0.1',
    'localhost:65536',
    'localhost:0',
    'localhost:1a',
    '999.0.0.1:80',
    '192.168.012.1:9000',
    'javascript:localhost:80',
    'javascript:alert("localhost:80")',
    'javascript://127.0.0.1:80',
    'ftp://127.0.0.1:80',
    'file:///C:/Temp/a.txt',
    'file:C:/Temp/a.txt',
    '//127.0.0.1:80',
    String.raw`\\server\share\sample.md`,
    String.raw`C:\x\..\sample.ps1`,
    String.raw`C:\Temp\a.txt:stream`,
    'C://localhost:80/file',
    'https://127.0.0.1:80\\evil',
    'https://127.0.0.1:9090/\u202Eabc',
  ]) {
    for (const source of [target, `[查看](${target})`])
      assert.deepEqual(splitLinks(source), [source], source)
  }
})

test('an unsupported Markdown destination cannot promote its label into a bare URL', () => {
  const source = '[http://127.0.0.1:5173/](javascript:alert(1))'
  assert.deepEqual(splitLinks(source), [source])
})
