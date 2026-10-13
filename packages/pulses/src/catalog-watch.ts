import { type FSWatcher, watch } from 'node:fs'
import { join } from 'node:path'

const pathSeparator = /[\\/]/

/** Local Node capability; only the pulse tree is recursive, never the workspace. */
export function createCatalogWatch(changed: () => void, failed: (error: unknown) => void) {
  const roots = new Map<string, { root: FSWatcher; pulses?: FSWatcher }>()
  let closed = false
  function watchPulses(root: string, entry: { root: FSWatcher; pulses?: FSWatcher }) {
    entry.pulses?.close()
    delete entry.pulses
    try {
      entry.pulses = watch(join(root, 'pulses'), { recursive: true }, (event, filename) => {
        const parts = filename?.toString().split(pathSeparator)
        if (
          !parts ||
          (event === 'rename' && parts.length === 1) ||
          (parts.length === 2 && parts[1] === 'PULSE.md')
        )
          changed()
      })
      entry.pulses.on('error', failed)
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) failed(error)
    }
  }
  return {
    reconcile(paths: string[]) {
      if (closed) return
      const wanted = new Set(paths)
      for (const [root, entry] of roots) {
        if (wanted.has(root)) continue
        entry.root.close()
        entry.pulses?.close()
        roots.delete(root)
      }
      for (const root of wanted) {
        if (roots.has(root)) continue
        try {
          const entry: { root: FSWatcher; pulses?: FSWatcher } = {
            root: watch(root, (_event, filename) => {
              if (filename !== null && filename.toString() !== 'pulses') return
              watchPulses(root, entry)
              changed()
            }),
          }
          entry.root.on('error', failed)
          roots.set(root, entry)
          watchPulses(root, entry)
        } catch (error) {
          failed(error)
        }
      }
    },
    close() {
      closed = true
      for (const entry of roots.values()) {
        entry.root.close()
        entry.pulses?.close()
      }
      roots.clear()
    },
  }
}
