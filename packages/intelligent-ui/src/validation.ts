import type { PluginTheme } from '@howaboua/howcode-sdk/plugins'
import { type Browser, chromium } from 'playwright-core'
import { openAuthorFrame } from './author-frame.js'
import type { Diagnostic, Source } from './contracts.js'
import { previewHtml, protectedPreviewHtml } from './preview.js'

const authorLocation =
  /(?:https:\/\/visualise\.invalid\/|visualise\/)(index\.html|style\.css|script\.js):(\d+)(?::(\d+))?/
function locate(
  level: Diagnostic['level'],
  message: string,
  url: string,
  line: number,
  column: number,
): Diagnostic {
  const match = authorLocation.exec(message.replaceAll('about:srcdoc:', 'visualise/index.html:'))
  const file =
    match?.[1] ?? (url === 'about:srcdoc' ? 'index.html' : url.split('/').at(-1) || 'preview')
  const authorLine = match?.[2] ? Number(match[2]) : line
  return {
    level,
    message: message.length > 3000 ? `${message.slice(0, 3000)} [message truncated]` : message,
    file: file === 'index.html' && authorLine <= 1 ? 'preview' : file,
    line: file === 'index.html' ? Math.max(0, authorLine - 1) : authorLine,
    column: match?.[3] ? Number(match[3]) : column,
  }
}
function appendDiagnostic(diagnostics: Diagnostic[], diagnostic: Diagnostic) {
  if (
    diagnostics.some(
      (existing) =>
        existing.level === diagnostic.level &&
        existing.message === diagnostic.message &&
        existing.file === diagnostic.file &&
        existing.line === diagnostic.line &&
        existing.column === diagnostic.column,
    )
  )
    return
  if (diagnostics.length < 50) {
    diagnostics.push(diagnostic)
    return
  }
  if (diagnostics.length === 50)
    diagnostics.push({
      level: diagnostic.level,
      message: 'More browser diagnostics omitted after 50 entries.',
      file: 'preview',
      line: 0,
      column: 0,
    })
  const omitted = diagnostics[50]
  if (omitted && diagnostic.level === 'error') omitted.level = 'error'
}
export function createValidator() {
  let browser: Promise<Browser> | undefined
  let closed = false
  async function getBrowser() {
    browser ??= chromium.launch({
      executablePath: process.env.HOWCODE_CHROMIUM_EXECUTABLE ?? '/usr/bin/chromium',
      headless: true,
      chromiumSandbox: true,
    })
    try {
      const ready = await browser
      if (!ready.isConnected()) {
        browser = undefined
        return getBrowser()
      }
      return ready
    } catch (error) {
      browser = undefined
      throw error
    }
  }
  return {
    async validate(
      source: Source,
      theme: PluginTheme,
      signal?: AbortSignal,
    ): Promise<Diagnostic[]> {
      if (closed) throw new Error('Preview validator is closed.')
      signal?.throwIfAborted()
      const context = await (await getBrowser()).newContext({
        viewport: { width: 900, height: 600 },
      })
      const diagnostics: Diagnostic[] = []
      const add = (level: Diagnostic['level'], message: string, url = '', line = 0, column = 0) =>
        appendDiagnostic(diagnostics, locate(level, message, url, line, column))
      const abort = () => {
        void context
          .close()
          .catch((error: unknown) => console.error('Closing aborted preview:', error))
      }
      signal?.addEventListener('abort', abort, { once: true })
      try {
        const page = await context.newPage()
        page.on('console', (message) => {
          if (message.type() !== 'error' && message.type() !== 'warning') return
          const location = message.location()
          add(
            message.type() === 'error' ? 'error' : 'warning',
            message.text(),
            location.url,
            location.lineNumber + 1,
            location.columnNumber + 1,
          )
        })
        page.on('requestfailed', (request) =>
          add('error', `${request.url()}: ${request.failure()?.errorText ?? 'Request failed'}`),
        )
        const resources = new Map<string, { contentType: string; body: string }>([
          [
            'https://visualise.invalid/host.html',
            {
              contentType: 'text/html',
              body: '<!doctype html><style>html,body{margin:0;height:100%}iframe{width:100%;height:100%;border:0}</style><iframe sandbox="allow-scripts" src="https://visualise.invalid/ready.html"></iframe>',
            },
          ],
          [
            'https://visualise.invalid/ready.html',
            { contentType: 'text/html', body: protectedPreviewHtml('<!doctype html>') },
          ],
        ])
        await page.route('**/*', async (route) => {
          const resource = resources.get(route.request().url())
          if (resource) await route.fulfill(resource)
          else await route.abort('blockedbyclient')
        })
        await page.goto('https://visualise.invalid/host.html', {
          waitUntil: 'load',
          timeout: 10000,
        })
        const frame = page
          .frames()
          .find((candidate) => candidate.url() === 'https://visualise.invalid/ready.html')
        if (!frame) throw new Error('Chromium sandbox preview frame did not initialize.')
        const author = await openAuthorFrame(context, frame, (diagnostic) =>
          add(
            diagnostic.level,
            diagnostic.message,
            diagnostic.file,
            diagnostic.line,
            diagnostic.column,
          ),
        )
        await author.load(previewHtml(source, theme), signal)
        // Observe startup tasks and asynchronous console errors, not just parsing.
        await page.waitForTimeout(500)
        signal?.throwIfAborted()
        return diagnostics
      } catch (error) {
        signal?.throwIfAborted()
        add('error', error instanceof Error ? error.message : String(error), 'preview')
        return diagnostics
      } finally {
        signal?.removeEventListener('abort', abort)
        await context.close()
      }
    },
    async dispose() {
      closed = true
      if (browser) await (await browser).close()
    },
  }
}
