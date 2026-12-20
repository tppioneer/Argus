import { ProjectIcon } from '../../components/shell/kit'
import { projects, openai } from './fixtures'
export const proj = (p: string) => (
  <span className="mark-project">
    <ProjectIcon icon={projects.indexOf(p)} />
    {p}
  </span>
)
export const logo = (src = openai, size = 18) => <img alt="" width={size} height={size} src={src} />

export const pad = <span className="push" />
