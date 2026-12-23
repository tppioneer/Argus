import { createContext, useContext } from 'react'
import { host } from '../client/projectBots.js'

export const BotPort = createContext(host)
export function useBotPort() {
  return useContext(BotPort)
}
