import type { ReactNode } from 'react'
import { ArrowLeft, ShieldCheck } from 'lucide-react'
import sign from '../../assets/brand/Argus.svg'
import { WinBar } from '../../components/shell/Windows'
export function Brand({ small = false }) {
  return (
    <div className={'fr-brand' + (small ? ' small' : '')}>
      <img width="100%" height="100%" alt="Argus" src={sign} />
    </div>
  )
}
function Orbits() {
  return (
    <svg
      className="argus-orbits"
      viewBox="0 0 1328 820"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="sweep" x1="0" y1="0" x2="1" y2="0">
          <stop stopColor="#318cd6" stopOpacity=".48" />
          <stop offset=".32" stopColor="#328fff" stopOpacity=".13" />
          <stop offset=".65" stopColor="#c9c8ff" stopOpacity=".16" />
          <stop offset="1" stopColor="#8279f2" stopOpacity=".53" />
        </linearGradient>
        <radialGradient id="haze">
          <stop stopColor="#99e8ff" stopOpacity=".36" />
          <stop offset="1" stopColor="#9abfff" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="violet">
          <stop stopColor="#c1bcff" stopOpacity=".5" />
          <stop offset="1" stopColor="#abbdff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="-50" cy="793" rx="700" ry="444" fill="url(#haze)" />
      <ellipse cx="1432" cy="764" rx="680" ry="630" fill="url(#violet)" />
      {[0, 1, 2, 3].map((j) => (
        <ellipse
          key={j}
          cx="664"
          cy="215"
          rx={760 + j * 79}
          ry={545 + j * 38}
          transform="rotate(-10 664 215)"
          stroke="url(#sweep)"
          opacity={0.54 - j * 0.08}
          fill="none"
        />
      ))}
      <ellipse
        cx="570"
        cy="293"
        rx="867"
        ry="500"
        transform="rotate(11 570 293)"
        fill="none"
        stroke="white"
        strokeWidth="1.6"
        opacity=".8"
      />
      {Array.from({ length: 100 }, (_, j) => {
        const i = j % 50,
          side = j < 50 ? 1 : -1
        const a = Math.sin(j * 3.54 + 2.11),
          b = Math.sin(j * 13.15 + 4.11)
        return (
          <circle
            key={j}
            cx={664 + side * (643 - (i / 50) ** 2 * 620 - a * 34)}
            cy={531 + 267 * (i / 50) ** 0.5 + b * 83 + (side === 1 ? -63 : 49)}
            r={j % 11 === 1 ? 2 : 0.45 + (1 + a) * 0.39}
            fill={side === 1 ? '#6966d3' : '#199de4'}
            opacity={0.16 + 0.08 * (1 + a)}
          />
        )
      })}
    </svg>
  )
}
export function Frame({
  skip,
  returning,
  back,
  children,
  phase,
  foot,
}: {
  skip?: () => void
  returning?: boolean
  back?: () => void
  children: ReactNode
  phase: string
  foot?: string
}) {
  return (
    <div className="desk fr-desk">
      <div className={'app fr-window ' + phase}>
        <WinBar group="首次设置" page="接入本机 Agent" setup />
        <Orbits />
        <header className="fr-bar">
          {back && (
            <button className="fr-prev" onClick={back}>
              <ArrowLeft size={16} />
              上一步
            </button>
          )}
          <div className="push" />
          {skip && <button onClick={skip}>{returning ? '返回工作台' : '稍后设置'}</button>}
        </header>
        {children}
        <div className="fr-privacy">
          <ShieldCheck size={15} />
          {foot ||
            (phase === 'review'
              ? '接入设置保存在本机，可随时在「设置 → Agent 与模型」修改。'
              : '仅检查本机安装路径，不读取项目文件或密钥。')}
        </div>
      </div>
    </div>
  )
}
