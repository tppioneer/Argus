import { useId, useState } from 'react'
import { before, after } from './samples'

const x = (index: number) => 46 + index * 96
const y = (time: number) => 160 - (time - 1) * 48
const line = (values: number[]) =>
  values.map((v, i) => (i ? 'L' : 'M') + x(i) + ' ' + y(v)).join(' ')

export function Chart({ data }: { data: boolean }) {
  const [selected, select] = useState<number | null>(null)
  const fill = useId()
  return (
    <div className="rr-chart">
      <header>
        <strong>
          首屏最大内容绘制 <span>· LCP</span>
        </strong>
        <div className="rr-legend">
          <i />
          优化前
          <i />
          优化后
        </div>
      </header>
      {data ? (
        <div className="rr-tablepane">
          <table>
            <thead>
              <tr>
                <th>冷启动</th>
                <th>优化前</th>
                <th>优化后</th>
                <th>节省</th>
              </tr>
            </thead>
            <tbody>
              {before.map((a, i) => (
                <tr key={i}>
                  <th scope="row">第 {i + 1} 次</th>
                  <td>{a.toFixed(2)} s</td>
                  <td>{after[i].toFixed(2)} s</td>
                  <td>{(a - after[i]).toFixed(2)} s</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="rr-plot">
          <svg
            viewBox="0 0 650 200"
            role="group"
            aria-label="7 次冷启动的 LCP 对比图，数值越低越好。可以逐次查看时长。"
            onMouseLeave={() => select(null)}
          >
            <defs>
              <linearGradient id={fill} x2="0" y2="1">
                <stop stopColor="currentColor" stopOpacity=".17" />
                <stop offset="1" stopColor="currentColor" stopOpacity=".008" />
              </linearGradient>
            </defs>
            {[1, 2, 3, 4].map((n) => (
              <g key={n}>
                <text x={28} y={y(n) + 4} textAnchor="end">
                  {n} s
                </text>
                <line
                  x1="46"
                  x2="622"
                  y1={y(n)}
                  y2={y(n)}
                  stroke="var(--line)"
                  strokeDasharray={n === 1 ? '' : '3 4'}
                />
              </g>
            ))}
            <path d={line(after) + ' V160 H46 Z'} fill={'url(#' + fill + ')'} />
            <path d="M46 88H622" stroke="var(--green)" opacity=".68" strokeDasharray="4 4" />
            <text x={615} y={81} textAnchor="end" style={{ fill: 'var(--green)' }}>
              良好 ≤ 2.5 s
            </text>
            {[before, after].map((series, j) => (
              <g stroke={j ? 'currentColor' : 'var(--rr-before)'} key={j}>
                <path
                  d={line(series)}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />
                {series.map((v, i) => (
                  <circle
                    key={i}
                    cx={x(i)}
                    cy={y(v)}
                    r={selected === i ? 5 : 3.6}
                    fill="var(--bg)"
                    strokeWidth="2.4"
                  />
                ))}
              </g>
            ))}
            {before.map((v, i) => (
              <g
                key={i}
                onMouseEnter={() => select(i)}
                onFocus={() => select(i)}
                onBlur={() => select(null)}
                onClick={() => select(i)}
                role="img"
                tabIndex={0}
                aria-label={`第 ${i + 1} 次，优化前 ${v.toFixed(2)} 秒，优化后 ${after[i].toFixed(2)} 秒`}
              >
                <text x={x(i)} y={185} textAnchor="middle">
                  第 {i + 1} 次
                </text>
                <rect x={x(i) - 41} y={2} width={82} height={188} fill="transparent" />
              </g>
            ))}
            {selected !== null && (
              <g pointerEvents="none">
                <path
                  d={'M' + x(selected) + ' 10 V160'}
                  stroke="var(--secondary)"
                  strokeDasharray="3 4"
                  opacity=".5"
                />
                <g transform={`translate(${x(selected) + (selected > 4 ? -149 : 12)},52)`}>
                  <rect width={137} height={62} rx={8} fill="var(--ink)" />
                  {[before, after].map((values, i) => (
                    <text
                      key={i}
                      x={14}
                      y={24 + i * 23}
                      style={{ fill: 'var(--bg)', fontSize: 13 }}
                    >
                      {i ? '优化后' : '优化前'}
                      <tspan x={77}>{values[selected].toFixed(2)} s</tspan>
                    </text>
                  ))}
                </g>
              </g>
            )}
          </svg>
        </div>
      )}
    </div>
  )
}

export function Flow() {
  const arrow = useId()
  const node = (cx: number, cy: number, label: string, sub: string, width: number, kind = '') => (
    <g transform={`translate(${cx},${cy})`} className={'rr-node ' + kind}>
      <rect x={-width / 2} y={-25} width={width} height={50} rx={9} />
      <text y={-2} className="rr-node-title">
        {label}
      </text>
      <text y={15}>{sub}</text>
    </g>
  )
  return (
    <div className="rr-flow">
      <svg
        viewBox="0 0 680 234"
        role="img"
        aria-label="浏览器解析 HTML 之后按显示尺寸和像素比选择小图或大图，优先下载选中的图片，然后绘制首屏。"
      >
        <defs>
          <marker
            id={arrow}
            viewBox="0 0 10 10"
            refX={9}
            refY={5}
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path
              d="m1 1 8 4-8 4"
              fill="none"
              stroke="var(--rr-arrow)"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </marker>
        </defs>
        <g stroke="var(--rr-arrow)" fill="none" strokeWidth="1.6">
          {[
            'M117 117H145',
            'M205 75V51Q205 41 215 41H282',
            'M205 159V183Q205 193 215 193H282',
            'M421 41H484Q494 41 494 51V89',
            'M421 193H484Q494 193 494 183V145',
            'M547 117H570',
          ].map((d) => (
            <path key={d} d={d} markerEnd={`url(#${arrow})`} />
          ))}
        </g>
        {node(68, 117, '解析 HTML', '发现首屏图', 98, 'rr-first')}
        <g className="rr-pick">
          <path d="M200 77 Q205 73 210 77 L259 113 Q264 117 259 121 L210 157 Q205 161 200 157 L151 121 Q146 117 151 113 Z" />
          <text x="205" y="122">
            选择图片
          </text>
        </g>
        {node(353, 41, 'hero-800.webp', '小屏示例', 136)}
        {node(353, 193, 'hero-1440.webp', '大屏示例', 136)}
        {node(494, 117, '优先下载', '高优先级', 104)}
        {node(617, 117, '绘制首屏', 'LCP', 88, 'rr-last')}
      </svg>
    </div>
  )
}
