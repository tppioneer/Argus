import { useState } from 'react'
import { ExternalLink } from 'lucide-react'
import { defaults } from '../client/actions.js'
import { highlight } from './Inspector.js'
import { Dialog } from './Controls.js'
import type { Navigation } from './useNavigation.js'
import icon from './Argus.svg'

const paths = ['http://127.0.0.1:5173', 'C:\\ArgusMock\\reports\\login.md']
const code = [
  'export async function signIn(user: Account) {',
  '  await verifyEmail(user.email)',
  '  return link(user)',
  '}',
]
const chart = [
  ['身份核验', 120],
  ['关联账号', 75],
  ['恢复页面', 40],
] as const
export function RichReply({ nav }: { nav: Navigation }) {
  const [diagram, show] = useState(true)
  const [table, switchView] = useState(false)
  const [zoom, enlarge] = useState(false)
  const [selected, choose] = useState<number>()
  const apps = nav.state.openWith ?? defaults
  return (
    <div className="rich-reply">
      <details>
        <summary>工作摘要 · 只读分析</summary>梳理登录步骤，核对模拟耗时及示例代码。
      </details>
      <blockquote>同邮箱账号先核验归属，验证成功后再关联。</blockquote>
      <section>
        <header>TypeScript · 示例</header>
        <pre>
          {code.map((line, i) => (
            <code key={i}>
              <span>{i + 1}</span>
              {highlight(line, 'TypeScript')}
            </code>
          ))}
        </pre>
      </section>
      <section>
        <header>
          登录耗时 · 模拟数据
          <button onClick={() => switchView(!table)}>{table ? '图表' : '数据表'}</button>
        </header>
        {table ? (
          <table>
            <thead>
              <tr>
                <th>步骤</th>
                <th>耗时（ms）</th>
              </tr>
            </thead>
            <tbody>
              {chart.map(([name, n]) => (
                <tr key={name}>
                  <td>{name}</td>
                  <td>{n}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          chart.map(([name, n]) => (
            <div className="mock-bar" key={name}>
              <span>{name}</span>
              <i style={{ width: n / 2 + '%' }} />
              {n} ms
            </div>
          ))
        )}
      </section>
      <section>
        <header>
          登录流程
          <button onClick={() => show(!diagram)}>{diagram ? 'Mermaid 源码' : '查看流程图'}</button>
        </header>
        {diagram ? (
          <div className="flow">
            {chart.map(([step]) => (
              <span key={step}>{step}</span>
            ))}
          </div>
        ) : (
          <pre>flowchart LR{'\n'} A[身份核验] --&gt; B[关联账号] --&gt; C[恢复页面]</pre>
        )}
      </section>
      <div className="inline-asset">
        <button onClick={() => enlarge(true)}>
          <img src={icon} alt="放大 Argus 图标" />
        </button>
        <span>界面资源 · Argus.svg</span>
      </div>
      {paths.map((path, i) => (
        <button className="external" key={path} onClick={() => choose(i)}>
          <ExternalLink size={14} />
          {path}
        </button>
      ))}
      {selected !== undefined && (
        <p role="status">
          模拟打开 · {selected === 0 ? apps.web : apps.md} · {paths[selected]}。未启动外部应用。
        </p>
      )}
      {zoom && (
        <Dialog title="Argus.svg" close={() => enlarge(false)}>
          <img src={icon} alt="Argus" width="260" className="asset-zoom" />
        </Dialog>
      )}
    </div>
  )
}
