export type BotProject = { id: string; name: string; dir: string; icon: number }
export const projects: BotProject[] = [
  { id: 'orbit', name: 'Orbit Web', dir: 'orbit-web', icon: 0 },
  { id: 'nova', name: 'Nova API', dir: 'nova-api', icon: 1 },
  { id: 'atlas', name: 'Atlas Docs', dir: 'atlas-docs', icon: 2 },
]
