import { useId } from 'react'
import { measurements } from '../client/performance.js'
import type { PerformanceReply } from '../contracts/argus.js'

export function Chart({ data, table }: { data: PerformanceReply; table: boolean }) {
  const id = useId()
  const { runs } = data
  const x = (i: number) => 48 + (i * 594) / (runs.length - 1)
  const y = (n: number) => 12 + (4 - n) * 48
  return (
    <div className="lcp-chart">
      <div>
        <strong>首屏最大内容绘制 · LCP</strong>
        <span>优化前</span>
        <span>优化后</span>
      </div>
      <div className="plot-area">
        {table ? (
          <table>
            <thead>
              <tr>
                {['冷启动', '优化前', '优化后', '节省'].map((label) => (
                  <th key={label}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {measurements(runs).map(([i, a, b, delta]) => (
                <tr key={i}>
                  <td>第 {i} 次</td>
                  <td>{a} s</td>
                  <td>{b} s</td>
                  <td>{delta} s</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <svg role="img" aria-label="七次冷启动 LCP 优化前后折线图" viewBox="0 0 666 196">
            <defs>
              <linearGradient id={id} x2="0" y2="1">
                <stop stopColor="var(--accent)" stopOpacity=".16" />
                <stop offset="1" stopColor="var(--accent)" stopOpacity=".01" />
              </linearGradient>
            </defs>
            {[1, 2, 3, 4].map((n) => (
              <g key={n}>
                <text x="11" y={y(n) + 5}>
                  {n} s
                </text>
                <path
                  d={'M48 ' + y(n) + 'h594'}
                  stroke="var(--argus-chat-line)"
                  strokeDasharray="4 4"
                />
              </g>
            ))}
            <path
              d={'M48 ' + y(2.5) + 'h594'}
              stroke="var(--argus-success)"
              strokeDasharray="5 4"
            />
            <text x="633" y={y(2.5) - 6} textAnchor="end" fill="var(--argus-success)">
              良好 ≤ 2.5 s
            </text>
            {([0, 1] as const).map((k) => {
              const points = runs.map((run, i) => x(i) + ',' + y(run[k])).join(' ')
              const ink = k === 1 ? 'var(--accent)' : 'var(--before)'
              return (
                <g key={k}>
                  {k === 1 && (
                    <polygon fill={'url(#' + id + ')'} points={points + ' 642,156 48,156'} />
                  )}
                  <polyline points={points} stroke={ink} fill="none" strokeWidth="2.3" />
                  {runs.map((row, i) => (
                    <circle
                      key={i}
                      cx={x(i)}
                      cy={y(row[k])}
                      r="3.5"
                      stroke={ink}
                      strokeWidth="2"
                      fill="var(--argus-chat-bg)"
                    >
                      <title>
                        {'第 ' +
                          (i + 1) +
                          ' 次 · ' +
                          (k ? '优化后' : '优化前') +
                          row[k].toFixed(2) +
                          ' s'}
                      </title>
                    </circle>
                  ))}
                </g>
              )
            })}
            {runs.map((_, i) => (
              <text textAnchor="middle" x={x(i)} y={183} key={i}>
                第 {i + 1} 次
              </text>
            ))}
          </svg>
        )}
      </div>
    </div>
  )
}

export function Flow({ data }: { data: PerformanceReply }) {
  const id = useId()
  const nodes = [
    [11, 101, 100, '解析 HTML', '发现首屏图', 'start'],
    [280, 24, 136, data.small, '小屏示例', ''],
    [280, 178, 136, data.large, '大屏示例', ''],
    [438, 101, 105, '优先下载', '高优先级', ''],
    [572, 101, 90, '绘制首屏', 'LCP', 'end'],
  ] as const
  return (
    <div className="plot-area lcp-flow">
      <svg
        viewBox="0 0 674 254"
        role="img"
        aria-label="解析 HTML，根据屏幕选择图片，再优先下载并绘制首屏"
      >
        <defs>
          <marker id={id} markerWidth="7" markerHeight="8" refX="6" refY="4" orient="auto">
            <path d="M0 0L6 4L0 8" stroke="var(--before)" fill="none" />
          </marker>
        </defs>
        {[
          'M111 127H140',
          'M199 83V59Q199 50 208 50H276',
          'M199 171V195Q199 204 208 204H276',
          'M416 50H481Q490 50 490 59V98',
          'M416 204H481Q490 204 490 195V156',
          'M543 127H569',
        ].map((d) => (
          <path
            key={d}
            d={d}
            strokeWidth="1.4"
            markerEnd={'url(#' + id + ')'}
            stroke="var(--before)"
            fill="none"
          />
        ))}
        <path
          d="M141 127L199 83L257 127L199 171Z"
          fill="var(--argus-chat-bg)"
          stroke="var(--argus-warning)"
        />
        <text textAnchor="middle" x="199" y="132">
          选择图片
        </text>
        {nodes.map(([x, y, width, title, sub, style]) => (
          <g key={title} className={style} transform={'translate(' + x + ' ' + y + ')'}>
            <rect
              rx="10"
              width={width}
              height="52"
              stroke="var(--argus-chat-line)"
              fill="var(--argus-chat-bg)"
            />
            <text textAnchor="middle" x={width / 2} y="23">
              {title}
            </text>
            <text
              textAnchor="middle"
              x={width / 2}
              y="40"
              fontSize="11"
              fill="var(--argus-chat-secondary)"
            >
              {sub}
            </text>
          </g>
        ))}
      </svg>
    </div>
  )
}
