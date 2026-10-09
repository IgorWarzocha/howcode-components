import type { BrowserContext, CDPSession, Frame } from 'playwright-core'
import type { Diagnostic } from './contracts.js'

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}
function position(value: unknown) {
  const fields = record(value)
  return {
    file: typeof fields.url === 'string' ? fields.url : 'preview',
    line: typeof fields.lineNumber === 'number' ? fields.lineNumber + 1 : 0,
    column: typeof fields.columnNumber === 'number' ? fields.columnNumber + 1 : 0,
  }
}
function exception(event: unknown, scripts: Map<string, string>): Diagnostic {
  const details = record(record(event).exceptionDetails)
  const value = record(details.exception)
  const location = position(details)
  if (location.file === 'preview' && typeof details.scriptId === 'string')
    location.file = scripts.get(details.scriptId) ?? 'preview'
  return {
    level: 'error',
    message:
      typeof value.description === 'string'
        ? value.description
        : String(details.text ?? 'Chromium exception without a message'),
    ...location,
  }
}
function consoleMessage(event: Record<string, unknown>): Diagnostic {
  const args = Array.isArray(event.args) ? event.args : []
  const frames = record(event.stackTrace).callFrames
  const first = Array.isArray(frames) ? frames[0] : undefined
  const message = args
    .map((arg: unknown) => {
      const value = record(arg)
      return String(value.value ?? value.description ?? value.type)
    })
    .join(' ')
  return { level: event.type === 'error' ? 'error' : 'warning', message, ...position(first) }
}

function loadAuthorHtml(
  session: CDPSession,
  outer: Frame,
  frameId: string,
  html: string,
  signal?: AbortSignal,
) {
  return new Promise<void>((resolve, reject) => {
    const finish = (error?: Error) => {
      clearTimeout(timer)
      session.off('Page.frameStoppedLoading', loaded)
      signal?.removeEventListener('abort', aborted)
      if (error) reject(error)
      else resolve()
    }
    const loaded = (event: unknown) => {
      if (record(event).frameId === frameId) finish()
    }
    const aborted = () => finish(new Error('Author preview validation aborted.'))
    const timer = setTimeout(
      () => finish(new Error('Author preview did not finish loading within 10 seconds.')),
      10000,
    )
    session.on('Page.frameStoppedLoading', loaded)
    signal?.addEventListener('abort', aborted, { once: true })
    if (signal?.aborted) {
      aborted()
      return
    }
    void outer
      .evaluate((sourceHtml) => {
        const author = document.getElementById('visualise-author-frame')
        if (!(author instanceof HTMLIFrameElement))
          throw new Error('Author preview frame is missing.')
        author.srcdoc = sourceHtml
      }, html)
      .catch((error: unknown) => finish(error instanceof Error ? error : new Error(String(error))))
  })
}

/** Nested srcdoc shares the outer CDP target. Filter its real execution contexts by author frame ID. */
export async function openAuthorFrame(
  context: BrowserContext,
  outer: Frame,
  report: (diagnostic: Diagnostic) => void,
) {
  const session = await context.newCDPSession(outer)
  const tree = record((await session.send('Page.getFrameTree')).frameTree)
  const children = Array.isArray(tree.childFrames) ? tree.childFrames : []
  const frameId = record(record(children[0]).frame).id
  if (typeof frameId !== 'string')
    throw new Error('Chromium author preview frame did not initialize.')
  const contexts = new Set<number>()
  const scripts = new Map<string, string>()
  const rememberScript = (event: unknown) => {
    const value = record(event)
    if (typeof value.scriptId === 'string' && typeof value.url === 'string')
      scripts.set(value.scriptId, value.url)
  }
  session.on('Debugger.scriptParsed', rememberScript)
  session.on('Debugger.scriptFailedToParse', rememberScript)
  session.on('Runtime.executionContextCreated', (event: unknown) => {
    const value = record(record(event).context)
    if (record(value.auxData).frameId === frameId && typeof value.id === 'number')
      contexts.add(value.id)
  })
  session.on('Runtime.executionContextDestroyed', (event: unknown) => {
    const id = record(event).executionContextId
    if (typeof id === 'number') contexts.delete(id)
  })
  session.on('Runtime.exceptionThrown', (event: unknown) => {
    const id = record(record(event).exceptionDetails).executionContextId
    if (typeof id === 'number' && contexts.has(id)) report(exception(event, scripts))
  })
  session.on('Runtime.consoleAPICalled', (event: unknown) => {
    const value = record(event)
    if (
      typeof value.executionContextId === 'number' &&
      contexts.has(value.executionContextId) &&
      (value.type === 'error' || value.type === 'warning')
    )
      report(consoleMessage(value))
  })
  await session.send('Runtime.enable')
  await session.send('Debugger.enable')
  await session.send('Debugger.setSkipAllPauses', { skip: true })
  await session.send('Page.enable')
  return {
    load: (html: string, signal?: AbortSignal) =>
      loadAuthorHtml(session, outer, frameId, html, signal),
  }
}
