import { listConfiguredPiSkills } from './service/configured-skills.js'
import { createSkillsPaths, type SkillsPathsHost } from './service/paths.js'

export { parseSkillFrontmatter } from './service/frontmatter.js'
export type { SkillsPathsHost } from './service/paths.js'

/** Read-only inventory, independent of management service admission and UI selection. */
export function configuredSkills(
  host: SkillsPathsHost,
  request: {
    directoryPath?: string | null | undefined
    chat?: boolean | undefined
  } = {},
) {
  return listConfiguredPiSkills(createSkillsPaths(host), request)
}
