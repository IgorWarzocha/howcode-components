import type { ToolActivityGroup } from '@howaboua/howcode-sdk/tool-renderer'
import type { ToolDensity } from './chat-presentation-settings.js'
import { getWorkDisclosureId } from './timeline-row.js'
import type { ProjectedWorkAction } from './work-action-projection.js'

export type WorkActivityRun = {
  kind: 'activity-group'
  id: string
  label: string
  actions: ProjectedWorkAction[]
}
export type WorkActivityRow = ProjectedWorkAction | WorkActivityRun
type GroupMember = { action: ProjectedWorkAction; owner: string; group: ToolActivityGroup }

function groupMember(action: ProjectedWorkAction): GroupMember | null {
  const presentation = action.presentation
  if (presentation?.status !== 'ready' || !presentation.summary.activityGroup) return null
  return { action, owner: presentation.owner, group: presentation.summary.activityGroup }
}

function sameGroup(left: GroupMember, right: GroupMember) {
  return (
    left.owner === right.owner &&
    left.group.key === right.group.key &&
    left.group.verb === right.group.verb &&
    left.group.pluralNoun === right.group.pluralNoun
  )
}

function finishRun(run: GroupMember[]): WorkActivityRow[] {
  const first = run[0]
  const actions = run.map(({ action }) => action)
  if (!first || run.length < 2) return actions
  const count = run.reduce((total, { group }) => total + group.count, 0)
  return [
    {
      kind: 'activity-group',
      id: `activity-run:${first.owner}:${first.group.key}:${getWorkDisclosureId(first.action.message)}`,
      label: `${first.group.verb} ${count} ${first.group.pluralNoun}`,
      actions,
    },
  ]
}

export function groupWorkActivities(
  actions: ProjectedWorkAction[],
  density: ToolDensity,
  describeToolActivity: boolean,
  hasOmissions: boolean,
): WorkActivityRow[] {
  // A partial call list cannot establish adjacency across omitted operations.
  if (density !== 'compact' || !describeToolActivity || hasOmissions) return actions
  const rows: WorkActivityRow[] = []
  let run: GroupMember[] = []
  const flush = () => {
    rows.push(...finishRun(run))
    run = []
  }
  for (const action of actions) {
    const member = groupMember(action)
    if (!member) {
      flush()
      rows.push(action)
      continue
    }
    const previous = run[0]
    if (previous && !sameGroup(previous, member)) flush()
    run.push(member)
  }
  flush()
  return rows
}

export function activityRunForCall(rows: WorkActivityRow[], disclosureId: string) {
  return rows.find(
    (row): row is WorkActivityRun =>
      row.kind === 'activity-group' &&
      row.actions.some(({ message }) => getWorkDisclosureId(message) === disclosureId),
  )
}
