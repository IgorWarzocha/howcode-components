import type { ToolPresentationSummary } from '@howaboua/howcode-sdk/tool-renderer'

type ReadKind = 'files' | 'skills' | 'skill references'
const pathSeparator = /[\\/]/

function readTarget(path: string): { kind: ReadKind; title: string } {
  const parts = path.split(pathSeparator)
  if (parts.at(-1) === 'SKILL.md') {
    const name = parts.at(-2)
    return { kind: 'skills', title: `Read a skill${name ? ` · ${name}` : ''}` }
  }
  const referenceIndex = parts.lastIndexOf('references')
  if (referenceIndex >= 0 && referenceIndex < parts.length - 1)
    return {
      kind: 'skill references',
      title: `Read a skill reference · ${parts.slice(referenceIndex + 1).join('/')}`,
    }
  return { kind: 'files', title: `Read ${path}` }
}

/** File operands supplied by the read tool or a recognized shell command, never parsed output. */
export function describeReadTargets(
  paths: readonly string[],
): Pick<ToolPresentationSummary, 'activityTitle' | 'activityGroup'> {
  const targets = paths.map(readTarget)
  const first = targets[0]
  if (!first) return {}
  const kind = targets.every((target) => target.kind === first.kind) ? first.kind : 'files'
  return {
    activityTitle: targets.length === 1 ? first.title : `Read ${targets.length} ${kind}`,
    activityGroup: {
      key: `read-${kind.replaceAll(' ', '-')}`,
      verb: 'Read',
      pluralNoun: kind,
      count: targets.length,
    },
  }
}
