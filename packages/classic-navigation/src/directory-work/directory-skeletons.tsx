import { SkeletonBlock } from '@howaboua/howcode-sdk/common/skeleton'

const directorySkeletonRows = [
  'project-a',
  'project-b',
  'project-c',
  'project-d',
  'project-e',
  'project-f',
]
export function SidebarDirectoriesSkeleton() {
  return (
    <div
      className="sidebar-scroll-region"
      role="status"
      aria-label="Loading workspaces"
      aria-busy="true"
    >
      <div className="sidebar-list px-1 pt-1">
        {directorySkeletonRows.map((rowId, index) => (
          <div key={rowId} className="grid gap-1.5 py-1.5">
            <div className="grid h-7 grid-cols-[16px_minmax(0,1fr)_32px] items-center gap-2 px-1.5">
              <SkeletonBlock className="h-3.5 w-3.5 rounded-md" />
              <SkeletonBlock className="h-3.5 w-[min(9rem,80%)]" />
              <SkeletonBlock className="h-5 w-7 justify-self-end rounded-lg opacity-70" />
            </div>
            {index < 3 ? (
              <div className="ml-6 grid gap-1.5">
                <SkeletonBlock className="h-3 w-[72%] opacity-70" />
                <SkeletonBlock className="h-3 w-[56%] opacity-55" />
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  )
}
