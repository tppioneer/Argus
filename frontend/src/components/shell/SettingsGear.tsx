import { Settings } from 'lucide-react'
import { openSettings } from '../../features/settings/center'
import { useShellPreferences } from './preferences'

/** All desktop sidebars use the same in-place dialog, including the new-session view. */
export function SettingsGear({ size = 18, className }: { size?: number; className?: string }) {
  return (
    <button
      type="button"
      className={className}
      title="设置"
      aria-label="设置"
      onClick={openSettings}
      style={{ flexShrink: 0 }}
    >
      <Settings size={size} />
    </button>
  )
}

/** Non-thread surfaces do not own a second copy of the editable preferences. */
export function ProfileName({ as: Tag = 'strong' }: { as?: 'strong' | 'span' }) {
  const { name } = useShellPreferences()
  return (
    <Tag
      style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
      title={name}
    >
      {name}
    </Tag>
  )
}
