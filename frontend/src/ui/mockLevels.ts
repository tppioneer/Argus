import { agentFor } from '../client/agents.js'

// Simulated model capabilities for the offline desktop.
export function mockLevels(model: string) {
  if (agentFor(model) === 'opencode') return ['off', 'on']
  const levels = ['low', 'medium', 'high', 'xhigh']
  return model.includes('5.4') ? [...levels, 'max', 'ultra', 'persistent'] : levels
}
