import { host } from './projectBots.js'

export type ToolTarget = {
  ID: string
  Agent: string
  Source: string
  Channel: string
  Scope: 'user' | 'project'
  Version: string
  Config: string
  Skills: string
  Shared: string
  Guide: string
  Commands: string[]
}

export const nativeTools = {
  targets: (project = '') => host<ToolTarget[]>('ListToolTargets', project),
  check: (project: string, id: string) => host<ToolTarget>('CheckToolTarget', project, id),
}
