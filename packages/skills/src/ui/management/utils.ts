import type { PiConfiguredSkill, PiSkillCatalogItem } from '../../contracts.js'

function getActionError(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong.'
}

const compactNumberFormatter = new Intl.NumberFormat('en', {
  notation: 'compact',
  maximumFractionDigits: 1,
})
const pathSeparatorPattern = /[\\/]+/

export { getActionError }

export function formatInstalls(installs: number) {
  return `${compactNumberFormatter.format(installs)} installs`
}

export function normalizeSkillSlug(slug: string) {
  return slug.trim().toLowerCase()
}

export function getCatalogSkillSource(skill: Pick<PiSkillCatalogItem, 'source' | 'skillId'>) {
  return `${skill.source}@${skill.skillId}`
}

function getPathBasename(targetPath: string) {
  const segments = targetPath.split(pathSeparatorPattern).filter(Boolean)
  return segments[segments.length - 1] ?? ''
}

export function getInstalledSkillSlugs(skills: PiConfiguredSkill[]) {
  return new Set(
    skills.flatMap((skill) => {
      const slug = normalizeSkillSlug(getPathBasename(skill.installedPath))
      return slug ? [slug] : []
    }),
  )
}
