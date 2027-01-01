import { createContext, useContext } from 'react'

export type Channel = {
  ChannelID: string
  Label: string
  Protocol: string
  Actions: string[]
  ChatOrder: number
}
type Product = {
  ProductID: string
  Name: string
  Vendor: string
  IconKey: string
  Guide: string
  Channels: Channel[]
  SettingsOrder: number
}
export type Directory = { SchemaVersion: number; Products: Product[] }

export function indexDirectory(data: Directory) {
  if (data.SchemaVersion !== 1 || !data.Products.length) throw new Error('无法读取 Agent 目录')
  const products = [...data.Products].sort((a, b) => a.SettingsOrder - b.SettingsOrder)
  const channels = products.flatMap((p) => p.Channels).sort((a, b) => a.ChatOrder - b.ChatOrder)
  const byID = new Map(channels.map((c) => [c.ChannelID, c]))
  const owners = new Map(products.flatMap((p) => p.Channels.map((c) => [c.ChannelID, p] as const)))
  const product = (id: string) => owners.get(id)?.ProductID ?? id
  const supports = (id: string, action: string) => !!byID.get(id)?.Actions.includes(action)
  const history = (id: string) =>
    owners.get(id)?.Channels.find((c) => c.Actions.includes('history'))?.ChannelID
  const labels: Record<string, string> = Object.fromEntries(
    channels.map((c) => [c.ChannelID, c.Label]),
  )
  // Only fresh conversations share a picker entry. Existing threads keep
  // their transport identity, as do the settings and delegation screens.
  const draftChannel = (id: string, available: readonly string[]) => {
    if (product(id) !== 'opencode') return id
    return (
      channels.find(
        (c) =>
          product(c.ChannelID) === 'opencode' &&
          c.Actions.includes('chat') &&
          available.includes(c.ChannelID),
      )?.ChannelID ?? id
    )
  }
  const draftLabel = (id: string) =>
    product(id) === 'opencode' ? (owners.get(id)?.Name ?? id) : labels[id] || id
  return {
    products,
    channels,
    labels,
    product,
    supports,
    history,
    owners,
    draftChannel,
    draftLabel,
  }
}

// Browser previews and the Mock workspace never fetch the live directory.
const demo: [string, string, string[]][] = [
  ['codex', 'Codex', ['history', 'worker', 'changes']],
  ['zcode', 'ZCode', ['history', 'worker', 'contractChanges']],
  ['agy', 'Antigravity', ['history', 'worker']],
  ['dsh', 'DeepSeek Harness', ['history', 'worker', 'changes']],
  ['opencode', 'OpenCode', ['worker']],
]
export const mockDirectory = indexDirectory({
  SchemaVersion: 1,
  Products: demo.map(([ProductID, Name, actions], i) => ({
    ProductID,
    Name,
    Vendor: Name,
    IconKey: ProductID,
    Guide: '',
    SettingsOrder: i,
    Channels: [
      {
        ChannelID: ProductID,
        Label: Name,
        Protocol: 'Mock',
        Actions: ['chat', 'extensions', ...actions],
        ChatOrder: i * 2,
      },
      ...(ProductID === 'opencode'
        ? [
            {
              ChannelID: 'opencode-acp',
              Label: 'OpenCode ACP',
              Protocol: 'Mock',
              Actions: ['chat', 'history', 'worker', 'changes'],
              ChatOrder: i * 2 - 1,
            },
          ]
        : []),
    ],
  })),
})
export const DirectoryContext = createContext(mockDirectory)
export const useDirectory = () => useContext(DirectoryContext)
