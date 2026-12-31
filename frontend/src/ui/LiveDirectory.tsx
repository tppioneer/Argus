import { useEffect, useState, type ReactNode } from 'react'
import { DirectoryContext, indexDirectory, type Directory } from '../client/directory.js'
import { host } from '../client/projectBots.js'

export function LiveDirectory({ children }: { children: ReactNode }) {
  const [value, set] = useState<ReturnType<typeof indexDirectory>>()
  const [failed, fail] = useState(false)
  const [generation, retry] = useState(0)
  useEffect(() => {
    let active = true
    fail(false)
    void host<Directory>('AgentDirectory')
      .then(indexDirectory)
      .then((result) => {
        if (active) set(result)
      })
      .catch(() => {
        if (active) fail(true)
      })
    return () => {
      active = false
    }
  }, [generation])
  if (failed)
    return (
      <div role="alert">
        无法读取 Agent 目录 <button onClick={() => retry((n) => n + 1)}>重试</button>
      </div>
    )
  if (!value) return null
  return <DirectoryContext.Provider value={value}>{children}</DirectoryContext.Provider>
}
