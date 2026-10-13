import { createServer, type ServerResponse } from 'node:http'
import gitContribution from '@howaboua/howcode-git/service-contribution'
import { invokePluginRequest } from '@howaboua/howcode-sdk/plugins'

const repository = process.env.GIT_HARNESS_REPO
const token = process.env.GIT_HARNESS_TOKEN
if (!(repository && token)) throw new Error('Start the service with bun run dev:git.')
const clients = new Set<ServerResponse>()
let mode: 'commit' | 'commit-push' | null = null
const component = gitContribution.create({
  publishEvent(event) {
    for (const client of clients) client.write(`data: ${JSON.stringify(event)}\n\n`)
  },
  git: {
    cleanupLegacyState: async () => undefined,
    getDirectoryGitOpsMode: () => mode,
    publishDiffEvent: () => undefined,
    actionHost: () => ({
      setDirectoryGitOpsMode: (_id, nextMode) => {
        mode = nextMode
      },
      setDirectoryRepoOrigin: () => undefined,
      persistedConversationId: null,
      saveDiffPreferences: () => false,
      completeCommitMessage: async () => {
        throw new Error('Model completion is unavailable. Enter an explicit commit message.')
      },
    }),
  },
})

const methods = new Set([
  'getDirectoryGitState',
  'startDirectoryDiffStream',
  'cancelDirectoryDiffStream',
  'getDirectoryDiffStats',
  'getDirectoryDiffImagePreview',
  'getDirectoryDiffFileContents',
  'captureDirectoryDiffBaseline',
  'listDirectoryCommits',
  'handleAction',
])
const actions = new Set(['git.commit', 'git.commit-options', 'git.write-file'])

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Expected an object.')
  return value as Record<string, unknown>
}

function checkAction(payload: Record<string, unknown>, target: Record<string, unknown>) {
  if (typeof payload.action !== 'string' || !actions.has(payload.action)) {
    throw new Error('Agent chat and this action are unavailable in the component harness.')
  }
  if (target.push || target.repoUrl || target.gitOpsMode === 'commit-push') {
    throw new Error('Remote Git operations are unavailable in the component harness.')
  }
  if (
    payload.action === 'git.commit' &&
    (typeof target.message !== 'string' || !target.message.trim())
  ) {
    throw new Error('Model completion is unavailable. Enter an explicit commit message.')
  }
}

function checkRequest(input: unknown) {
  const request = object(input)
  const { method } = request
  if (typeof method !== 'string' || !methods.has(method))
    throw new Error('Unsupported Git request.')
  const payload = object(request.payload)
  if (method === 'cancelDirectoryDiffStream') return { method, payload }
  const target = method === 'handleAction' ? object(payload.payload) : payload
  // The real Git adapter still validates its own full protocol and file containment.
  if (target.directoryId !== repository)
    throw new Error('Request is outside the selected repository.')
  if (method === 'handleAction') checkAction(payload, target)
  return { method, payload }
}

function json(response: ServerResponse, status: number, value: unknown) {
  response.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' })
  response.end(JSON.stringify(value))
}

const pending = new Set<Promise<void>>()
const server = createServer((request, response) => {
  if (
    request.headers['x-harness-token'] !== token ||
    (request.headers.origin && request.headers.origin !== 'http://127.0.0.1:5184')
  ) {
    json(response, 403, { error: 'Use the loopback component development app.' })
    return
  }
  if (request.method === 'GET' && request.url === '/api/repository') {
    json(response, 200, { repository })
    return
  }
  if (request.method === 'GET' && request.url === '/api/events') {
    response.writeHead(200, {
      'content-type': 'text/event-stream',
      'cache-control': 'no-store',
      connection: 'keep-alive',
    })
    response.write(': connected\n\n')
    clients.add(response)
    request.on('close', () => clients.delete(response))
    return
  }
  if (
    request.method !== 'POST' ||
    request.url !== '/api/request' ||
    !request.headers['content-type']?.startsWith('application/json')
  ) {
    json(response, 404, { error: 'Unknown harness endpoint.' })
    return
  }
  const operation = (async () => {
    try {
      let body = ''
      for await (const chunk of request) {
        body += chunk.toString()
        if (Buffer.byteLength(body) > 8 * 1024 * 1024) throw new Error('Request is too large.')
      }
      const input = checkRequest(JSON.parse(body))
      const result = await invokePluginRequest(component.requests, input.method, input.payload)
      json(response, 200, { result: result ?? null })
    } catch (error) {
      json(response, 400, { error: error instanceof Error ? error.message : String(error) })
    }
  })()
  pending.add(operation)
  void operation.finally(() => pending.delete(operation))
})

let closing = false
async function close() {
  if (closing) return
  closing = true
  server.close()
  for (const client of clients) client.end()
  await Promise.all(pending)
  await component.dispose()
  server.closeAllConnections()
}
process.on('SIGINT', () => void close())
process.on('SIGTERM', () => void close())
server.on('error', (error) => {
  console.error(error)
  void close().then(() => {
    process.exitCode = 1
  })
})
server.listen(5185, '127.0.0.1', () => console.log('Stock-Node Git service: http://127.0.0.1:5185'))
