import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { getErrorMessage } from '@howaboua/howcode-sdk/errors'
import { createServiceWork } from '@howaboua/howcode-sdk/node/service-work'
import type { NotebookStoragePolicy } from '@howaboua/howcode-sdk/notebook-storage'
import type { PluginServiceContribution, PluginServiceHost } from '@howaboua/howcode-sdk/plugins'
import {
  decodeSettings,
  defaultSettings,
  type NotebookSettings,
  type NotebookSettingsState,
} from './contracts.js'

function create(host: PluginServiceHost) {
  if (!host.agent) throw new Error('Notebook settings require a data directory.')
  const directory = path.join(host.agent.dataDirectory, 'components', 'notebook')
  const settingsPath = path.join(directory, 'settings.json')
  const persist = (next: NotebookSettings) => {
    mkdirSync(directory, { recursive: true })
    writeFileSync(`${settingsPath}.partial`, JSON.stringify(next))
    renameSync(`${settingsPath}.partial`, settingsPath)
  }
  let settings: NotebookSettings
  try {
    settings = decodeSettings(JSON.parse(readFileSync(settingsPath, 'utf8')))
  } catch (failure) {
    if (!(failure instanceof Error && 'code' in failure && failure.code === 'ENOENT')) throw failure
    settings = { ...defaultSettings }
    persist(settings)
  }
  let maintenanceError: string | null = null
  const work = createServiceWork('Notebook settings')
  let queue: Promise<unknown> = Promise.resolve()
  const run = <A>(operation: () => Promise<A>) =>
    work.run(() => {
      const task = queue.then(operation)
      queue = task.catch(() => undefined)
      return task
    })
  const getState = async (): Promise<NotebookSettingsState> => ({
    settings: { ...settings },
    available: (await host.notebookStorage?.available()) ?? false,
    maintenanceError,
  })
  const maintain = async (): Promise<NotebookSettingsState> => {
    maintenanceError = null
    let available = false
    try {
      available = (await host.notebookStorage?.available()) ?? false
      if (available) await host.notebookStorage?.maintainStorage()
    } catch (failure) {
      maintenanceError = getErrorMessage(failure, 'Could not apply Notebook storage policy.')
    }
    return { settings: { ...settings }, available, maintenanceError }
  }
  return {
    notebookStoragePolicy: (): NotebookStoragePolicy => ({ ...settings }),
    requests: {
      getSettings: () => run(getState),
      updateSettings: (payload: unknown) =>
        run(async () => {
          const next = decodeSettings(payload)
          persist(next)
          // The host's live policy callback must see the committed policy during maintenance.
          settings = next
          return maintain()
        }),
      retryMaintenance: () => run(maintain),
    },
    dispose: () => work.stop(),
  }
}

export default { create } satisfies PluginServiceContribution
