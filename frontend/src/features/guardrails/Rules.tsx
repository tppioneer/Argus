import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  Check,
  CircleCheck,
  CloudCheck,
  Info,
  LockKeyhole,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react'
import { ProjectIcon } from '../../components/shell/kit'
import { permitted, repos, source, workspaces, plainDirectory } from './fixtures'
import { evaluate, type Policy } from './policy'

export function Rules({
  policy,
  close,
  choose,
  includePlain = true,
}: {
  includePlain?: boolean
  policy: Policy
  close: () => void
  choose: (p: number) => void
}) {
  const [all, setAll] = useState(true)
  const [query, search] = useState('')
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
    ref.current?.focus()
  }, [])
  const allowCount = repos.filter((_, p) => permitted(p, policy)).length
  const projects = includePlain ? workspaces : repos
  const matches = projects
    .map((repo, p) => ({ ...repo, p, plain: repo === plainDirectory, ok: permitted(p, policy) }))
    .filter(
      (r) =>
        (all || (r.ok && !r.plain)) &&
        [r.name, r.id, r.slug].join(' ').toLowerCase().includes(query.trim().toLowerCase()),
    )
  return (
    <div className="gr-root gr-rules-host">
      <dialog
        className="gr-rules"
        aria-label="安全护栏"
        ref={ref}
        onCancel={close}
        onClick={(e) => {
          if (e.target === e.currentTarget) close()
        }}
      >
        <section>
          <div className="gr-row gr-hd">
            <div className="gr-blueicon">
              <ShieldCheck size={23} />
            </div>
            <h2>安全护栏</h2>
            <span className="gr-fill" />
            <button className="gr-close" title="关闭" onClick={close}>
              <X size={17} />
            </button>
          </div>
          <div className="gr-row gr-sub">
            <strong>仓库白名单</strong>
            <span className="gr-tag">
              <LockKeyhole size={12} />
              组织管理
            </span>
            <span className="gr-fill" />
            <small>
              <CloudCheck size={15} />
              {policy.current ? '已同步 · 10:24' : '策略已过期'}
            </small>
          </div>
          <p>只有白名单内的仓库可以使用外部模型。未列入或无法识别的仓库仅允许内部模型。</p>
          <div className="gr-row gr-filters">
            <div role="group" aria-label="项目范围">
              <button aria-pressed={all} onClick={() => setAll(true)}>
                本机项目 <em>{projects.length}</em>
              </button>
              <button aria-pressed={!all} onClick={() => setAll(false)}>
                已在白名单 <em>{allowCount}</em>
              </button>
            </div>
            <span className="gr-fill" />
            <label>
              <Search size={15} />
              <input
                placeholder="搜索项目或仓库"
                aria-label="搜索项目或仓库"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </label>
          </div>
          <div className="gr-table">
            <div className="gr-tr gr-th">
              <div>项目与仓库</div>
              <div>白名单状态</div>
              <div>可用模型</div>
            </div>
            {matches.map(({ name, id, slug, p, ok, plain }) => (
              <button
                className="gr-tr"
                key={name}
                title={'在 ' + name + ' 新建会话'}
                onClick={() => choose(p)}
              >
                <div className="gr-repo">
                  <ProjectIcon icon={p} />
                  <div>
                    <b>{name}</b>
                    <small>
                      {id ? 'code.example.com/' : ''}
                      {slug}
                    </small>
                  </div>
                </div>
                <div className={ok && !plain ? 'gr-yes' : ''}>
                  {plain ? (
                    '非 Git 目录'
                  ) : ok ? (
                    <>
                      <Check size={15} />
                      已列入
                    </>
                  ) : evaluate(source(p), policy) === 'unknown' ? (
                    '无法识别'
                  ) : policy.current ? (
                    '未列入'
                  ) : (
                    '策略已过期'
                  )}
                </div>
                <div>
                  {ok ? <CircleCheck size={15} /> : <LockKeyhole size={14} />}
                  {ok ? '内部和外部' : '仅内部'}
                  <ArrowRight className="gr-rowgo" size={14} />
                </div>
              </button>
            ))}
            {!matches.length && <div className="gr-empty">未找到匹配的仓库</div>}
          </div>
          <div className="gr-row gr-foot">
            <Info size={15} />
            会话涉及多个仓库时，所有来源都在白名单内才能使用外部模型。
            <span className="gr-fill" />
            <button className="gr-primary" onClick={close}>
              完成
            </button>
          </div>
        </section>
      </dialog>
    </div>
  )
}
