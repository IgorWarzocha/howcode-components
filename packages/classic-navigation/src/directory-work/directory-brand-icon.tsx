import type { WorkingDirectory } from '@howaboua/howcode-sdk/sidebar-worktrees'
import { FolderCode } from 'lucide-react'
import { useEffect, useState } from 'react'
import { GitHubInvertocatMark } from '../icons/github-invertocat-mark.js'
import { useSidebarTools } from '../sidebar-context.js'

export function DirectoryBrandIcon({
  directory,
  size = 13,
}: {
  directory: WorkingDirectory
  size?: number
}) {
  const { queries } = useSidebarTools()
  const [favicon, setFavicon] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setFavicon(null)
    void queries
      .getFavicon(directory.id)
      .catch(() => null)
      .then((nextFavicon) => {
        if (!cancelled) setFavicon(nextFavicon)
      })
    return () => {
      cancelled = true
    }
  }, [directory.id, queries])

  if (favicon) {
    return (
      <img
        src={favicon}
        alt=""
        aria-hidden="true"
        className="sidebar-project-work-project-favicon"
      />
    )
  }

  return directory.repoOriginUrl ? (
    <GitHubInvertocatMark size={size} className="sidebar-project-work-project-origin-icon" />
  ) : (
    <FolderCode size={size} />
  )
}
