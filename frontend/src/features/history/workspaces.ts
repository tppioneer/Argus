import { defaultProjects, readPersisted, type Project } from '../thread/store'

// Keep the original four sample slots stable even after a deletion or reorder.
// Imported rows for user projects always carry the persisted project ID as well.
export function workspaceCatalog(saved: Project[]) {
  const byId = new Map(saved.map((project) => [project.id, project]))
  const slots = [
    ...defaultProjects.map((p) => byId.get(p.id) ?? p),
    ...saved.filter((project) => !defaultProjects.some((p) => p.id === project.id)),
  ]
  return {
    slots,
    index: (id: string) => slots.findIndex((p) => p.id === id),
    visible: (index: number) => !!slots[index] && byId.has(slots[index].id),
  }
}

const saved = readPersisted('projects', defaultProjects)
export const catalog = workspaceCatalog(saved)
export const projects = catalog.slots.map((p) => p.name)
export const paths = catalog.slots.map((p) => p.path)
export const firstProject = Math.max(
  0,
  projects.findIndex((_, p) => catalog.visible(p)),
)

export function sessionPath(project: Project) {
  const index = defaultProjects.findIndex((p) => p.id === project.id)
  const search =
    index >= 0 ? 'project=' + index : 'project=-1&projectId=' + encodeURIComponent(project.id)
  return 'modes.html?' + search + '#select'
}
