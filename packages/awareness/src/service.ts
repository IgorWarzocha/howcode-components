import { realpath, stat } from 'node:fs/promises'
import { createServiceWork } from '@howaboua/howcode-sdk/node/service-work'
import type {
  PluginServiceContribution,
  PluginServiceHost,
  PluginServiceInstance,
} from '@howaboua/howcode-sdk/plugins'
import { configuration } from './configuration.js'
import { type DiscoveryRoot, decodeConfig, fields, integer, object, string } from './contracts.js'
import { discover, enrolledPath } from './discovery.js'
import { normaliseRoot } from './folder-intent.js'
import { operations } from './operations.js'
import { overview } from './overview.js'

function create(host: PluginServiceHost): PluginServiceInstance {
  if (!host.workspaces) throw new Error('Awareness requires native workspace identity ports.')
  const workspaces = host.workspaces
  const storage = configuration(workspaces.dataDirectory)
  const work = createServiceWork('Awareness')
  let queue: Promise<unknown> = Promise.resolve()
  let active = 0
  function run<T>(operation: () => Promise<T>) {
    return work.run(async () => {
      active += 1
      try {
        return await operation()
      } finally {
        active -= 1
      }
    })
  }
  function mutate<T>(operation: () => Promise<T>) {
    return run(() => {
      const next = queue.then(operation)
      queue = next.catch(() => undefined)
      return next
    })
  }
  async function current(revision: unknown) {
    const config = await storage.load()
    if (integer(revision, 'revision', 0, Number.MAX_SAFE_INTEGER) !== config.revision)
      throw new Error(
        'Awareness configuration changed. Reload it before saving; your draft is not applied.',
      )
    return config
  }
  const requests = {
    workspaces: (payload: unknown) =>
      run(async () => {
        fields(object(payload), [])
        return (await workspaces.list()).map(({ id, name, path }) => ({ id, name, path }))
      }),
    config: (payload: unknown) =>
      run(async () => {
        fields(object(payload), [])
        return storage.load()
      }),
    configure: (payload: unknown) =>
      mutate(async () => {
        const input = object(payload)
        fields(input, ['revision', 'roots'])
        const previous = await current(input.revision)
        const decoded = decodeConfig({ ...previous, roots: input.roots })
        const roots: DiscoveryRoot[] = []
        for (const root of decoded.roots) {
          const normalised = normaliseRoot(root)
          const path = await realpath(normalised.path)
          if (!(await stat(path)).isDirectory())
            throw new Error('A discovery root must be a directory.')
          roots.push({ ...normalised, path })
        }
        const saved = await storage.save({ ...previous, roots, revision: previous.revision + 1 })
        host.publishEvent({ type: 'awareness' })
        return saved
      }),
    comment: (payload: unknown) =>
      mutate(async () => {
        const input = object(payload)
        fields(input, ['revision', 'workspaceId', 'text'])
        const config = await current(input.revision)
        const workspaceId = string(input.workspaceId, 'workspace')
        if (!(await workspaces.list()).some((entry) => entry.id === workspaceId))
          throw new Error('Workspace not found.')
        const text = string(input.text, 'comment', true)
        const comments = config.comments.filter((entry) => entry.workspaceId !== workspaceId)
        if (text) comments.push({ workspaceId, text })
        const saved = await storage.save({ ...config, comments, revision: config.revision + 1 })
        host.publishEvent({ type: 'awareness', workspaceId })
        return saved
      }),
    discover: (payload: unknown) =>
      run(async () => {
        const input = object(payload)
        fields(input, ['root', 'maxDepth'])
        return discover(
          await storage.load(),
          string(input.root, 'root'),
          input.maxDepth === undefined ? 1 : integer(input.maxDepth, 'scan depth', 1, 3),
          new Set((await workspaces.list()).flatMap((entry) => (entry.path ? [entry.path] : []))),
        )
      }),
    enrol: (payload: unknown) =>
      mutate(async () => {
        const input = object(payload)
        fields(input, ['root', 'path', 'name'])
        const path = await enrolledPath(
          await storage.load(),
          string(input.root, 'root'),
          string(input.path, 'path'),
        )
        const workspace = await workspaces.enrol({
          path,
          ...(input.name === undefined ? {} : { name: string(input.name, 'workspace name') }),
        })
        host.publishEvent({ type: 'awareness', workspaceId: workspace.id })
        return workspace
      }),
    overview: (payload: unknown) =>
      run(async () => {
        const input = object(payload)
        fields(input, ['workspaceId', 'offset', 'limit'])
        return overview(
          host,
          await storage.load(),
          input.workspaceId === undefined ? undefined : string(input.workspaceId, 'workspace'),
          input.offset === undefined
            ? 0
            : integer(input.offset, 'offset', 0, Number.MAX_SAFE_INTEGER),
          input.limit === undefined ? 20 : integer(input.limit, 'limit', 1, 50),
        )
      }),
  }
  return {
    requests,
    operations: operations(requests),
    isBusy: () => active > 0,
    extensions: [
      {
        name: 'workspace-awareness',
        sections: [
          {
            key: 'folder-intent',
            render: () =>
              'Consult awareness.overview on demand before choosing cross-workspace attention. Folder policies are instructions, not a sandbox: observation-only permits information but no suggested or initiated extra work; off-limits excludes discovery and attention. Direct human requests remain valid. Consult residents about local work; no bot means a classic workspace, not permission to take over. Do not create work merely because it is old.',
          },
        ],
      },
    ],
    dispose: () => work.stop(),
  } satisfies PluginServiceInstance
}

export default { create } satisfies PluginServiceContribution
