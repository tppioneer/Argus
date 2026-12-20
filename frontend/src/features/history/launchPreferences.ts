import { getValues } from '../settings/preferences'
import type { Mode } from '../modes/types'

export function preferredMode(): Mode {
  const mode = getValues().mode
  return mode === '团队协作' ? 'team' : mode === '并行对比' ? 'compare' : 'single'
}

export function expandHistory() {
  return getValues().history === '默认展开'
}
