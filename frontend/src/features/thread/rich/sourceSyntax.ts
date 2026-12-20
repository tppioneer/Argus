import { refractor, type Syntax } from 'refractor/core'
import bash from 'refractor/bash'
import batch from 'refractor/batch'
import c from 'refractor/c'
import cpp from 'refractor/cpp'
import csharp from 'refractor/csharp'
import css from 'refractor/css'
import go from 'refractor/go'
import java from 'refractor/java'
import javascript from 'refractor/javascript'
import json from 'refractor/json'
import jsx from 'refractor/jsx'
import kotlin from 'refractor/kotlin'
import markup from 'refractor/markup'
import php from 'refractor/php'
import powershell from 'refractor/powershell'
import python from 'refractor/python'
import rust from 'refractor/rust'
import sql from 'refractor/sql'
import swift from 'refractor/swift'
import tsx from 'refractor/tsx'
import typescript from 'refractor/typescript'
import yaml from 'refractor/yaml'

// Only these grammars are bundled. Paths select a syntax, never a file to load.
const languages = new Map<string, { label: string; grammar: string }>()
function language(syntax: Syntax, label: string, extensions: string) {
  refractor.register(syntax)
  for (const ext of extensions.split(' ')) {
    languages.set(ext, { label, grammar: syntax.displayName })
  }
}
language(markup, 'HTML', 'html htm')
language(markup, 'XML', 'xml')
language(css, 'CSS', 'css')
language(javascript, 'JavaScript', 'js cjs mjs')
language(jsx, 'JSX', 'jsx')
language(typescript, 'TypeScript', 'ts cts mts')
language(tsx, 'TSX', 'tsx')
language(c, 'C', 'c h')
language(cpp, 'C++', 'cpp cc cxx hpp hh hxx')
language(csharp, 'C#', 'cs')
language(go, 'Go', 'go')
language(java, 'Java', 'java')
language(kotlin, 'Kotlin', 'kt kts')
language(php, 'PHP', 'php')
language(python, 'Python', 'py pyi pyw')
language(rust, 'Rust', 'rs')
language(swift, 'Swift', 'swift')
language(bash, 'Shell', 'sh bash zsh')
language(batch, 'Batch', 'bat cmd')
language(powershell, 'PowerShell', 'ps1 psm1 psd1')
language(sql, 'SQL', 'sql')
language(json, 'JSON', 'json jsonc')
language(yaml, 'YAML', 'yaml yml')

function syntaxFor(path: string) {
  if (/^[a-z][\w+.-]+:/i.test(path)) return
  const extension = /\.([a-z0-9]+)$/i.exec(path)?.[1].toLowerCase()
  if (extension) return languages.get(extension)
}

export function languageFor(path: string): string | undefined {
  return syntaxFor(path)?.label
}

const kinds = {
  keyword: 'keyword',
  atrule: 'keyword',
  directive: 'keyword',
  important: 'keyword',
  string: 'string',
  char: 'string',
  regex: 'string',
  'attr-value': 'string',
  'template-string': 'string',
  number: 'number',
  boolean: 'number',
  constant: 'number',
  comment: 'comment',
  prolog: 'comment',
  doctype: 'comment',
  builtin: 'type',
  'class-name': 'type',
  'type-name': 'type',
  function: 'function',
  'function-variable': 'function',
  method: 'function',
  property: 'property',
  'literal-property': 'property',
  'attr-name': 'property',
  key: 'property',
  operator: 'operator',
  tag: 'tag',
  selector: 'tag',
  punctuation: 'punctuation',
  'plain-text': 'plain',
} as const
type Kind = (typeof kinds)[keyof typeof kinds]
type Segment = { kind: Kind; text: string }
type Node = ReturnType<typeof refractor.highlight>['children'][number]

function tokenKind(classes: unknown, fallback: Kind): Kind {
  if (Array.isArray(classes)) {
    for (const name of classes) {
      if (Object.hasOwn(kinds, name)) return kinds[name as keyof typeof kinds]
    }
  }
  return fallback
}

// Tokenize the whole source first so multiline comments and strings keep their
// color. Return text only; a source tag must never become an element in the UI.
export function highlightSource(path: string, source: string): Segment[][] {
  const syntax = syntaxFor(path)
  const text = source.replace(/\r\n?/g, '\n')
  const rows: Segment[][] = [[]]
  function walk(node: Node, kind: Kind) {
    if (node.type === 'element') {
      const next = tokenKind(node.properties.className, kind)
      for (const child of node.children) walk(child, next)
    } else if (node.type === 'text') {
      const lines = node.value.split('\n')
      for (const [i, line] of lines.entries()) {
        if (i) rows.push([])
        if (line) rows[rows.length - 1].push({ kind, text: line })
      }
    }
  }
  if (syntax) {
    try {
      for (const node of refractor.highlight(text, syntax.grammar).children) walk(node, 'plain')
      return rows
    } catch {
      // Even if the grammar fails on deeply nested input, retain every line.
    }
  }
  return text.split('\n').map((line) => (line ? [{ kind: 'plain', text: line }] : []))
}
