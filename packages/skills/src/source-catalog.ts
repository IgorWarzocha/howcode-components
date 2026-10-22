/** Folder conventions only. The host resolves home, Pi agent and XDG configuration roots. */
type SkillSourceConvention = {
  id: string
  label: string
  scope: 'user' | 'directory'
  base: 'home' | 'agent' | 'config' | 'directory'
  path: string
}

export const skillSourceCatalog = [
  { id: 'pi-user', label: 'Pi', scope: 'user', base: 'agent', path: 'skills' },
  {
    id: 'agents-user',
    label: 'Agents (including Codex)',
    scope: 'user',
    base: 'home',
    path: '.agents/skills',
  },
  { id: 'claude-user', label: 'Claude', scope: 'user', base: 'home', path: '.claude/skills' },
  { id: 'cursor-user', label: 'Cursor', scope: 'user', base: 'home', path: '.cursor/skills' },
  { id: 'gemini-user', label: 'Gemini', scope: 'user', base: 'home', path: '.gemini/skills' },
  { id: 'copilot-user', label: 'Copilot', scope: 'user', base: 'home', path: '.copilot/skills' },
  {
    id: 'opencode-user',
    label: 'OpenCode',
    scope: 'user',
    base: 'config',
    path: 'opencode/skills',
  },
  { id: 'codex-user', label: 'Codex (legacy)', scope: 'user', base: 'home', path: '.codex/skills' },
  {
    id: 'windsurf-user',
    label: 'Windsurf (legacy)',
    scope: 'user',
    base: 'home',
    path: '.codeium/windsurf/skills',
  },
  { id: 'devin-user', label: 'Devin', scope: 'user', base: 'home', path: '.config/devin/skills' },
  { id: 'pi-directory', label: 'Pi', scope: 'directory', base: 'directory', path: '.pi/skills' },
  {
    id: 'agents-directory',
    label: 'Agents (including Codex)',
    scope: 'directory',
    base: 'directory',
    path: '.agents/skills',
  },
  {
    id: 'claude-directory',
    label: 'Claude',
    scope: 'directory',
    base: 'directory',
    path: '.claude/skills',
  },
  {
    id: 'cursor-directory',
    label: 'Cursor',
    scope: 'directory',
    base: 'directory',
    path: '.cursor/skills',
  },
  {
    id: 'gemini-directory',
    label: 'Gemini',
    scope: 'directory',
    base: 'directory',
    path: '.gemini/skills',
  },
  {
    id: 'copilot-directory',
    label: 'Copilot',
    scope: 'directory',
    base: 'directory',
    path: '.github/skills',
  },
  {
    id: 'opencode-directory',
    label: 'OpenCode',
    scope: 'directory',
    base: 'directory',
    path: '.opencode/skills',
  },
  {
    id: 'codex-directory',
    label: 'Codex (legacy)',
    scope: 'directory',
    base: 'directory',
    path: '.codex/skills',
  },
  {
    id: 'windsurf-directory',
    label: 'Windsurf (legacy)',
    scope: 'directory',
    base: 'directory',
    path: '.windsurf/skills',
  },
  {
    id: 'devin-directory',
    label: 'Devin',
    scope: 'directory',
    base: 'directory',
    path: '.devin/skills',
  },
] as const satisfies readonly SkillSourceConvention[]
