// The outer desktop preview forwards its URL fragment to the thread entry.
// Resolve it before first paint, without synthesizing clicks on a particular layout.
type Dialog = { type: 'projects' | 'project' | 'search' | 'settings' | 'models' }
export function threadRoute(hash: string) {
  let dialog: Dialog | null = null
  switch (hash) {
    case '#projects':
      dialog = { type: 'projects' }
      break
    case '#create':
      dialog = { type: 'project' }
      break
    case '#search':
      dialog = { type: 'search' }
      break
    case '#models':
      dialog = { type: 'models' }
      break
    case '#options':
      dialog = { type: 'settings' }
      break
  }
  return { dialog, tray: hash === '#inbox' } as const
}
