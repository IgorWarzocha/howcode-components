import type { PluginTheme } from '@howaboua/howcode-sdk/plugins'

export type Source = { html: string; css: string; js: string }
export type Diagnostic = {
  level: 'error' | 'warning'
  message: string
  file: string
  line: number
  column: number
}
export type Document = {
  ref: string
  id: string
  name: string
  conversationId: string
  turnId: string
  revision: number
  frozen: boolean
  source: Source
  working: { source: Source; revision: number; theme: PluginTheme } | null
  diagnostics: Diagnostic[]
  theme: PluginTheme
}
export type Edit = { file: keyof Source; oldText: string; newText: string }
export type Action =
  | { action: 'theme' }
  | { action: 'create'; id: string; name: string; html: string; css: string; js: string }
  | { action: 'edit'; id: string; edits: Edit[] }
  | { action: 'render'; id: string }
  | { action: 'read'; id: string }

export const help = `visualise accepts a JSON action as a freeform string. Empty input returns this help.
theme: {"action":"theme"} returns the current palette and semantic CSS variables.
create: {"action":"create","id":"budget","name":"Budget","html":"<main>...</main>","css":"...","js":"..."}. All fields required; CSS/JS may be empty. Use standard HTML/CSS/JS, no framework imports. Every create/edit runs Chromium console validation. Build complete working revisions, then refine.
edit: {"action":"edit","id":"budget","edits":[{"file":"html","oldText":"exact unique text","newText":"replacement"}]}. Matches are unique and non-overlapping in each original file.
read: {"action":"read","id":"budget"} reads retained author source, including failed edits.
render: {"action":"render","id":"visualise:conversation:turn:budget"} attaches an existing document in this chat. Copy qualified IDs from the view. Past turns are immutable; create a new local id to fork. Current-turn ids remain editable until the turn ends. No JS state persistence across reopen.`

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
const editFields = new Set(['file', 'oldText', 'newText'])
function parseEdits(value: unknown): Edit[] {
  if (!Array.isArray(value) || value.length === 0)
    throw new Error('edits must contain replacements.')
  return value.map((edit: unknown): Edit => {
    if (
      !object(edit) ||
      Object.keys(edit).some((key) => !editFields.has(key)) ||
      (edit.file !== 'html' && edit.file !== 'css' && edit.file !== 'js') ||
      typeof edit.oldText !== 'string' ||
      edit.oldText.length === 0 ||
      typeof edit.newText !== 'string'
    )
      throw new Error('Each edit requires file (html/css/js), nonempty oldText, and newText.')
    return { file: edit.file, oldText: edit.oldText, newText: edit.newText }
  })
}
function parseCreate(
  value: Record<string, unknown>,
  id: string,
): Extract<Action, { action: 'create' }> {
  if (
    typeof value.name !== 'string' ||
    !value.name.trim() ||
    typeof value.html !== 'string' ||
    typeof value.css !== 'string' ||
    typeof value.js !== 'string'
  )
    throw new Error('create requires id, name, html, css and js. Retry create with the same id.')
  return { action: 'create', id, name: value.name, html: value.html, css: value.css, js: value.js }
}
export function parseAction(input: string): Action {
  const value: unknown = JSON.parse(input)
  if (!object(value)) throw new Error('Expected a JSON action. Send empty input for help.')
  const allowed = new Set(
    value.action === 'create'
      ? ['action', 'id', 'name', 'html', 'css', 'js']
      : value.action === 'edit'
        ? ['action', 'id', 'edits']
        : value.action === 'theme'
          ? ['action']
          : ['action', 'id'],
  )
  if (Object.keys(value).some((key) => !allowed.has(key)))
    throw new Error('Unknown action field. Send empty input for help.')
  if (value.action === 'theme') return { action: 'theme' }
  if (typeof value.id !== 'string' || value.id.length === 0) throw new Error('id is required.')
  if (value.action === 'read' || value.action === 'render')
    return { action: value.action, id: value.id }
  if (value.action === 'create') return parseCreate(value, value.id)
  if (value.action === 'edit')
    return { action: 'edit', id: value.id, edits: parseEdits(value.edits) }
  throw new Error('Invalid action. Send empty input for help.')
}

export function applyEdits(source: Source, edits: Edit[]): Source {
  const next = { ...source }
  for (const file of ['html', 'css', 'js'] as const) {
    const original = source[file]
    const matches = edits
      .filter((edit) => edit.file === file)
      .map((edit) => {
        const start = original.indexOf(edit.oldText)
        if (start < 0 || original.indexOf(edit.oldText, start + 1) >= 0)
          throw new Error(`${file}: oldText must match exactly once.`)
        return { ...edit, start, end: start + edit.oldText.length }
      })
      .sort((a, b) => a.start - b.start)
    for (let index = 1; index < matches.length; index++) {
      const previous = matches[index - 1]
      const current = matches[index]
      if (previous && current && previous.end > current.start)
        throw new Error(`${file}: replacements overlap.`)
    }
    for (const match of matches.reverse())
      next[file] = next[file].slice(0, match.start) + match.newText + next[file].slice(match.end)
  }
  return next
}
