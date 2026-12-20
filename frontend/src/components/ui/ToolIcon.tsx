import type { Tool } from '../../services/openWith'

export function ToolIcon({ tool, size = 17 }: { tool: Tool; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {tool === 'system' ? (
        <path d="M2 2h9v9H2zm11 0h9v9h-9zM2 13h9v9H2zm11 0h9v9h-9z" fill="#1589e9" />
      ) : tool === 'chrome' ? (
        <>
          <path d="M2.5 6.5A11 11 0 0 1 21.53 6.5H12L7.24 14.75Z" fill="#e94235" />
          <path d="M21.5 6.5A11 11 0 0 1 12 23l4.77-8.25L12 6.5Z" fill="#fbbc04" />
          <path d="M12 23A11 11 0 0 1 2.5 6.5l4.76 8.25h9.51Z" fill="#34a853" />
          <circle cx="12" cy="12" r="5.45" fill="white" />
          <circle cx="12" cy="12" r="4.4" fill="#2780ef" />
        </>
      ) : (
        <>
          <path fill="#0067b8" d="M1 7.5 3.7 5 22 18.3v2.5L17 23Z" />
          <path fill="#008bdb" d="M1 16.5 17 1l5 2.2v2.5L3.7 19Z" />
          <path fill="#21a7ed" d="m17 1 5 2.2v17.6L17 23z" />
        </>
      )}
    </svg>
  )
}
