/** Component-owned settings menus mark their open root with this attribute. */
export function settingsKeybindingLayerIsOpen() {
  return document.querySelector('[data-howcode-keybinding-layer="settings"]') !== null
}
