const byExtension: Readonly<Record<string, string>> = {
  ts: 'TypeScript',
  tsx: 'TSX',
  js: 'JavaScript',
  jsx: 'JSX',
  mjs: 'JavaScript',
  cjs: 'JavaScript',
  ps1: 'PowerShell',
  psm1: 'PowerShell',
  py: 'Python',
  go: 'Go',
  java: 'Java',
  kt: 'Kotlin',
  rs: 'Rust',
  c: 'C',
  h: 'C',
  cpp: 'C++',
  hpp: 'C++',
  cs: 'C#',
  sh: 'Shell',
  json: 'JSON',
  sql: 'SQL',
}
export function sourceLanguage(path: string) {
  const extension = path.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase()
  return extension && Object.hasOwn(byExtension, extension) ? byExtension[extension]! : '纯文本'
}
