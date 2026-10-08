import { diffPanelEmptyStateClass } from '@howaboua/howcode-git/ui/style-classes'

type DiffPanelEmptyStateProps = {
  message: string
}

export function DiffPanelEmptyState({ message }: DiffPanelEmptyStateProps) {
  return <div className={diffPanelEmptyStateClass}>{message}</div>
}
