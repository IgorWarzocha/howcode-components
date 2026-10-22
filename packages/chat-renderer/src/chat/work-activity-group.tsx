import { cn } from '@howaboua/howcode-sdk/utils/cn'
import { ChevronDown, ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { ExpandablePanel } from '../common/expandable-panel.js'
import { chatDisclosureRowClass } from '../ui/classes.js'
import { getWorkDisclosureId } from './timeline-row.js'
import type { BodyDisclosure } from './work-action.js'
import type { ProjectedWorkAction } from './work-action-projection.js'
import { getWorkAttention, getWorkStatus } from './work-activity.js'
import type { WorkActivityRun } from './work-activity-groups.js'

function ActivityRunStatus({ actions }: { actions: ProjectedWorkAction[] }) {
  const { errors, attentionStatus, runningCount, pendingCount } = getWorkStatus(
    actions.map(({ message }) => message),
  )
  const notice = actions.some(
    ({ message }) =>
      message.role === 'toolResult' &&
      message.diagnostics?.some(({ severity }) => severity === 'info'),
  )
  return (
    <>
      {attentionStatus ? (
        <span
          className={
            errors.length > 0 ? 'text-[color:var(--danger)]' : 'text-[color:var(--warning)]'
          }
        >
          {attentionStatus}
        </span>
      ) : null}
      {runningCount > 0 ? <span>Running</span> : null}
      {pendingCount > 0 ? <span>Pending</span> : null}
      {notice ? <span>Notice</span> : null}
    </>
  )
}

export function WorkActivityGroup({
  group,
  disclosures,
  activeFindMessageId,
  onSetDisclosure,
  renderAction,
}: {
  group: WorkActivityRun
  disclosures: Record<string, BodyDisclosure>
  activeFindMessageId: string | null
  onSetDisclosure: (id: string, disclosure: BodyDisclosure) => void
  renderAction: (action: ProjectedWorkAction) => ReactNode
}) {
  const manual = disclosures[group.id]
  const manuallyOpenedChild = group.actions.some(({ message }) => {
    const disclosure = disclosures[getWorkDisclosureId(message)]
    return disclosure !== undefined && disclosure !== 'collapsed'
  })
  const findWithin =
    activeFindMessageId !== null &&
    group.actions.some(({ nativeMessageId }) => nativeMessageId === activeFindMessageId)
  const expanded =
    findWithin || (manual === undefined ? manuallyOpenedChild : manual === 'expanded')
  const attention = expanded
    ? []
    : group.actions.filter(({ message }) => getWorkAttention(message) !== null)
  return (
    <div className="min-w-0">
      <ExpandablePanel
        expanded={expanded}
        onToggle={() => onSetDisclosure(group.id, expanded ? 'collapsed' : 'expanded')}
        panelId={group.id}
        wrapperClassName="min-w-0 max-w-full"
        triggerClassName={cn(
          chatDisclosureRowClass,
          'thread-work-trigger thread-meta-text text-[color:var(--muted)]',
        )}
        bodyClassName="thread-work-actions thread-work-actions--compact"
        showChevron={false}
        header={
          <>
            <span className="min-w-0 flex-1 truncate">{group.label}</span>
            <ActivityRunStatus actions={group.actions} />
            <span aria-hidden="true">
              {expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
            </span>
          </>
        }
      >
        {group.actions.map(renderAction)}
      </ExpandablePanel>
      {attention.map(renderAction)}
    </div>
  )
}
