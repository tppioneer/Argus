// Read-only response bodies. These examples are never passed to a shell or the file system.
import type { SourceReference } from '../contracts/argus.js'

const hero = `import styles from './Hero.module.css'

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
      <img
        src="/images/hero-1440.webp"
        srcSet="/images/hero-800.webp 800w,
                /images/hero-1440.webp 1440w"
        sizes="100vw"
        width={1440} height={640}
        loading="eager"
        fetchPriority="high"
        alt="落日下的群山和湖面"
      />
      <div className={styles.caption}>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
    </section>
  )
}`

const measurements = `# 从首屏复测记录中计算 LCP 中位数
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
}`

export const performanceFiles: SourceReference[] = [
  { path: 'src/home/Hero.tsx', text: hero },
  { path: 'Temp/Argus/orbit-web/check-lcp.ps1', text: measurements },
]
export const loginFiles: SourceReference[] = [
  {
    path: 'internal/login/callback.go',
    text: `package login

// VerifiedEmail reports whether the provider verified this identity.
func (user Identity) VerifiedEmail() bool {
    return user.Email != "" && user.Verified
}

type Identity struct {
    Email    string
    Verified bool
}`,
  },
  { path: 'src/auth.ts' },
]
