import { fileURLToPath } from 'node:url'

export function getBundledSkillsDirectory() {
  return fileURLToPath(new URL('../resources/skills/', import.meta.url))
}
