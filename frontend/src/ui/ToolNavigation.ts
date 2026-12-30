import { createContext } from 'react'

// Product-level navigation must not pick an installation for the user.
export const ToolNavigation = createContext<((agent: string) => void) | null>(null)
