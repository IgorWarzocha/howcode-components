export type SettingsCategoryId =
  | 'general'
  | 'chat'
  | 'shortcuts'
  | 'components'
  | `component:${string}`

export type SettingsOpenTarget = {
  category?: SettingsCategoryId | undefined
  settingId?: string | undefined
  componentId?: string | undefined
}
