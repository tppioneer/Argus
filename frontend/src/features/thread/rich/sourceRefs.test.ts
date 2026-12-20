import assert from 'node:assert/strict'
import test from 'node:test'
import { indexSources } from './sourceRefs'

const root = 'D:\\Projects\\Orbit'
const hero = { path: 'src/home/Hero.tsx', content: '<Hero />' }
const card = { path: 'D:\\Projects\\Orbit\\src\\Card.tsx', content: '<Card />' }
const script = { path: 'C:\\Temp\\demo.ps1', content: '# demo' }
const index = indexSources([hero, card, script], root)

test('only current snapshots are matched by project path, full Windows path or unique name', () => {
  assert.equal(index.resolve('D:\\projects\\orbit\\src\\home\\HERO.tsx'), hero)
  assert.equal(index.resolve('./src/home/Hero.tsx'), hero)
  assert.equal(index.resolve('src\\Card.tsx'), card)
  assert.equal(index.resolve('card.tsx'), card)
  assert.equal(index.resolve('c:/temp/demo.ps1'), script)
  assert.equal(indexSources([], root).resolve('Hero.tsx'), undefined)
})

test('duplicate filenames need the full relative path and the latest snapshot wins', () => {
  const next = { ...hero, content: '<Hero updated />' }
  const other = { path: 'src/shop/hero.tsx', content: 'shop' }
  const refs = indexSources([hero, next, other], root)
  assert.equal(refs.resolve('Hero.tsx'), undefined)
  assert.equal(refs.resolve('src/home/hero.tsx'), next)
  assert.equal(refs.resolve('src/shop/Hero.tsx'), other)
  assert.deepEqual(refs.split('Hero.tsx'), ['Hero.tsx'])
})

test('Markdown and bare references retain the original label, spelling and punctuation', () => {
  assert.deepEqual(
    index.split('查看[封面](src/home/Hero.tsx)，以及（Card.tsx）和 src\\Card.tsx.'),
    [
      '查看',
      { label: '封面', target: 'src/home/Hero.tsx' },
      '，以及（',
      { label: 'Card.tsx', target: 'Card.tsx' },
      '）和 ',
      { label: 'src\\Card.tsx', target: 'src\\Card.tsx' },
      '.',
    ],
  )
  const route = { path: 'src/app/[...nextauth]/route.ts', content: '' }
  assert.deepEqual(indexSources([route], root).split(route.path), [
    { label: route.path, target: route.path },
  ])
  const file = { path: 'src/My Files/a.go', content: 'package main' }
  assert.deepEqual(indexSources([file], root).split('[入口](<src/My Files/a.go>)'), [
    { label: '入口', target: file.path },
  ])
})

test('an unrelated path, URL, or invalid destination cannot supply a matching suffix', () => {
  for (const value of [
    'D:\\other\\Hero.tsx',
    './Hero.tsx',
    'other/Card.tsx',
    '../src/Card.tsx',
    'x/../src/Card.tsx',
    '/src/Card.tsx',
    'https://site.example/src/Card.tsx',
    'file:///D:/Projects/Orbit/src/Card.tsx',
    'src/Card.tsx.txt',
    'src/Card.tsx#L2',
    'Card.tsx?foo',
    'not-hero.tsx',
  ]) {
    assert.equal(index.resolve(value), undefined)
    for (const text of [value, '[Hero.tsx](' + value + ')']) {
      assert.deepEqual(index.split(text), [text])
    }
  }
})
