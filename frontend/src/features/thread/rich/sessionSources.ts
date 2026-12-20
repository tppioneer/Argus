import type { Session } from '../store'
import { diffs, patches } from '../changeData'
import { script } from './localSamples'
import { source } from './samples'
import { indexSources, type SourceFile } from './sourceRefs'
import { languageFor } from './sourceSyntax'

// These examples represent the text already returned with a conversation.
// A path alone, including an attachment name, never grants access to the disk.
const hero: SourceFile = {
  path: 'src/home/Hero.tsx',
  content: `import styles from './Hero.module.css'

type HeroProps = {
  title: string
  subtitle: string
}

export function Hero({
  title,
  subtitle,
}: HeroProps) {
  return (
    <section className={styles.hero}>
      ${source.replaceAll('\n', '\n      ')}
      <div className={styles.caption}>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
    </section>
  )
}`,
}
const performance: SourceFile = {
  path: script.path,
  content: `# 从首屏复测记录中计算 LCP 中位数
param(
  [string] $Results = "./lcp.csv"
)

function Get-Median {
  param([double[]] $Values)

  $items = $Values | Sort-Object
  $mid = [math]::Floor($items.Count / 2)
  if ($items.Count % 2 -eq 0) {
    return ($items[$mid - 1] + $items[$mid]) / 2
  }
  return $items[$mid]
}

$rows = Import-Csv -Path $Results
$before = Get-Median $rows.Before
$after = Get-Median $rows.After

[pscustomobject]@{
  Before = $before
  After  = $after
  Runs   = $rows.Count
}`,
}

// Keep the read and edit examples in sync with the existing change review.
const headers = [
  `'use client'

import { signIn } from 'next-auth/react'
import { Button } from '@/components/ui/button'
import { Google } from '@/icons/google'
import { GitHub } from '@/icons/github'

type LoginMethod = 'google' | 'github'

export const methods: LoginMethod[] = [
  'google', 'github',
]
`,
  `import type { NextAuthOptions } from 'next-auth'`,
]
function loginSources(discarded?: boolean): SourceFile[] {
  const login = headers.map((header, i) => ({
    path: diffs[i].path + '/' + diffs[i].name,
    content: [
      header,
      ...patches[i].filter((row) => row.sign !== (discarded ? '+' : '-')).map((row) => row.code),
    ].join('\n'),
  }))
  return [
    ...login,
    {
      path: 'src/app/api/auth/[...nextauth]/route.ts',
      content: `import NextAuth from 'next-auth'
import { options } from '@/lib/auth'

const handler = NextAuth(options)

export { handler as GET, handler as POST }`,
    },
  ]
}

export function sessionSources(
  s: Pick<Session, 'id' | 'messages' | 'discarded' | 'handoff'>,
  root: string,
) {
  const files =
    s.id === 's0' || (s.handoff && s.handoff.stage !== 'idle') ? loginSources(s.discarded) : []
  for (const msg of s.messages) {
    if (msg.role !== 'a') continue
    if (msg.report === 'overview' || msg.report === 'code' || msg.service === 'sources')
      files.push(hero)
    if (msg.service && msg.service !== 'expired') files.push(performance)
    if (!Array.isArray(msg.sources)) continue
    for (const file of msg.sources) {
      if (
        typeof file?.path === 'string' &&
        typeof file.content === 'string' &&
        languageFor(file.path)
      )
        files.push(file)
    }
  }
  return indexSources(files, root)
}
