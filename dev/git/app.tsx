// @refresh reset
// Host edits recreate transports and placement bridges; feature leaves still use source HMR.
import type { DirectoryGitState } from '@howaboua/howcode-git/contracts'
import gitRenderer from '@howaboua/howcode-git/renderer'
import type { GitWorkspaceRendererPort } from '@howaboua/howcode-git/renderer-port'
import type { GitActionHandlerResult } from '@howaboua/howcode-git/service/actions'
import type { GitActionInvoker } from '@howaboua/howcode-git/ui/contracts'
import { gitQueryKeys } from '@howaboua/howcode-sdk/git-query-keys'
import {
  GitRendererBridgeProvider,
  useGitPresentation,
  useGitRendererInput,
  usePublishGitRendererInput,
} from '@howaboua/howcode-sdk/git-renderer'
import { WorkspaceDock } from '@howaboua/howcode-sdk/workspace-dock'
import { WORKSPACE_DETAIL_ID } from '@howaboua/howcode-sdk/workspace-drop-target'
import {
  useWorkspaceSurfaceHost,
  WorkspaceSurfacesProvider,
} from '@howaboua/howcode-sdk/workspace-surfaces'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createFixtureHost, type Fixture, fixtureDirectory, fixtureState } from './fixtures.js'
import { createLiveHost } from './live.js'

type Mode = Fixture | 'live'
const settings = {
  hoverToFocus: false,
  hoverToBlur: false,
  gitOpsDefaultMode: 'commit' as const,
  gitDiffFileTreeDefaultVisible: true,
  gitDiffIncludeUntrackedDefault: true,
  composerStreamingBehavior: 'followUp' as const,
}

function Detail() {
  const presentation = useGitPresentation()
  const { host } = useWorkspaceSurfaceHost()
  const open = presentation?.detailOpen ?? false
  useEffect(() => {
    if (open) host.selectMain(WORKSPACE_DETAIL_ID)
  }, [host, open])
  if (!presentation) return null
  return (
    <section className="harness-detail" aria-label="Git component">
      <WorkspaceDock
        detail={presentation.detail}
        layout={presentation.layout}
        footerInset={0}
        detailLabel="Git"
        onLayoutChange={presentation.updateLayout}
      >
        <div className="harness-closed" data-workspace-chat-content>
          Agent chat is not connected in this harness.
        </div>
      </WorkspaceDock>
    </section>
  )
}

function GitSession({ mode, repository }: { mode: Mode; repository: string }) {
  const directoryId = mode === 'live' ? repository : fixtureDirectory
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  )
  const [transport] = useState(() => (mode === 'live' ? createLiveHost() : createFixtureHost(mode)))
  const [gitState, setGitState] = useState<DirectoryGitState | null>(() =>
    mode === 'live' ? null : fixtureState(mode),
  )
  const [loading, setLoading] = useState(mode === 'live')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [detailOpen, setDetailOpen] = useState(true)
  const [selectedFilePath, setSelectedFilePath] = useState<string | null>(null)
  const composerPanelRef = useRef<HTMLDivElement>(null)
  const busy = useRef(false)
  const { host } = transport

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const state = await host.request<DirectoryGitState | null>('getDirectoryGitState', {
        directoryId,
      })
      setGitState(state)
      gitRenderer.git.notifyDirectoryDiffInvalidated(directoryId)
      await queryClient.invalidateQueries({
        queryKey: gitQueryKeys.directoryCommits(directoryId, 100),
      })
      setError(null)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure))
    } finally {
      setLoading(false)
    }
  }, [host, directoryId, queryClient])

  useEffect(() => {
    if ('connect' in transport) return transport.connect(setError)
    return () => transport.dispose()
  }, [transport])
  useEffect(() => {
    if (mode !== 'live') return
    const controller = new AbortController()
    void host.request<DirectoryGitState | null>('getDirectoryGitState', { directoryId }).then(
      (state) => {
        if (!controller.signal.aborted) {
          setGitState(state)
          setLoading(false)
        }
      },
      (failure: unknown) => {
        if (!controller.signal.aborted) {
          setError(String(failure))
          setLoading(false)
        }
      },
    )
    return () => controller.abort()
  }, [mode, host, directoryId])
  useEffect(() => () => queryClient.clear(), [queryClient])

  const onAction = useCallback<GitActionInvoker>(
    async (action, payload) => {
      if (busy.current)
        return { ok: false, result: { error: 'Another Git action is still running.' } }
      if (action === 'composer.send')
        return {
          ok: false,
          result: {
            error:
              'Agent chat is unavailable in the component harness. Review comments have not been sent.',
          },
        }
      if (mode !== 'live')
        return {
          ok: false,
          result: { error: 'Fixtures are read-only. Select Live repository for Git actions.' },
        }
      busy.current = true
      try {
        const reply = await host.request<GitActionHandlerResult>('handleAction', {
          action,
          payload: { ...payload, directoryId },
        })
        if (!reply.handled) throw new Error(`Unavailable action: ${action}`)
        if (reply.result?.error) return { ok: false, result: reply.result }
        await refresh()
        return { ok: true, result: reply.result ?? null }
      } catch (failure) {
        return {
          ok: false,
          result: { error: String(failure) },
        }
      } finally {
        busy.current = false
      }
    },
    [mode, host, directoryId, refresh],
  )

  const openDetail = useCallback(() => setDetailOpen(true), [])
  const closeDetail = useCallback(() => setDetailOpen(false), [])
  const openFile = useCallback((path: string) => {
    setSelectedFilePath(path)
    setDetailOpen(true)
  }, [])
  const shellState = useMemo(
    () => ({ appSettings: settings, directories: [{ id: directoryId }] }),
    [directoryId],
  )
  const preferencesHost = useMemo<GitWorkspaceRendererPort['preferencesHost']>(
    () => ({
      desktop: {
        shellState: {
          appSettings: {
            gitDiffBaselineDefault: { kind: 'head' },
            gitDiffRenderModeDefault: 'split',
          },
        },
        async handleAction() {
          // The managed renderer owns session choices; this host has no persisted chat.
          setNotice('Diff preferences are session-only and are not persisted.')
          return { ok: true, result: { persisted: false } }
        },
      },
      chat: { activeData: null },
    }),
    [],
  )
  const port = useMemo(
    () =>
      ({
        directoryId,
        conversationId: null,
        directoryGitState: gitState,
        activeChatId: null,
        preferencesHost,
        detailOpen,
        selectedFilePath,
        loading,
        shellState,
        onAction,
        onOpenDetail: openDetail,
        onCloseDetail: closeDetail,
        onOpenWorktreeFile: openFile,
      }) satisfies GitWorkspaceRendererPort,
    [
      directoryId,
      gitState,
      preferencesHost,
      detailOpen,
      selectedFilePath,
      loading,
      shellState,
      onAction,
      openDetail,
      closeDetail,
      openFile,
    ],
  )

  return (
    <QueryClientProvider client={queryClient}>
      <WorkspaceSurfacesProvider>
        <GitRendererBridgeProvider>
          <Input port={port} />
          <Ready>
            <gitRenderer.Provider host={host}>
              <div className="harness-workspace">
                <div ref={composerPanelRef} className="harness-component-toolbar">
                  <gitRenderer.git.GitComposerControls
                    selector={{
                      composerPanelRef,
                      directoryId,
                      directoryGitState: gitState,
                    }}
                    showGitOps
                  />
                  <button
                    type="button"
                    className="hc-button"
                    disabled={loading}
                    onClick={() => void refresh()}
                  >
                    Refresh Git
                  </button>
                  <button
                    type="button"
                    className="hc-button"
                    onClick={() => {
                      setNotice(
                        'Preferences and layout are session-only. Agent chat, model completion and remote Git are unavailable.',
                      )
                    }}
                  >
                    Host capabilities
                  </button>
                </div>
                {error && (
                  <p role="alert" className="harness-error">
                    {error}
                  </p>
                )}
                {notice && (
                  <p role="status" className="harness-notice">
                    {notice}
                  </p>
                )}
                {detailOpen ? (
                  <Detail />
                ) : (
                  <div className="harness-closed">
                    <button type="button" className="hc-button" onClick={openDetail}>
                      Open Git ops
                    </button>
                  </div>
                )}
              </div>
            </gitRenderer.Provider>
          </Ready>
        </GitRendererBridgeProvider>
      </WorkspaceSurfacesProvider>
    </QueryClientProvider>
  )
}

function Input({ port }: { port: GitWorkspaceRendererPort }) {
  usePublishGitRendererInput(port)
  return null
}

function Ready({ children }: { children: ReactNode }) {
  const input = useGitRendererInput()
  return input === undefined ? null : children
}

export default function App() {
  const [mode, setMode] = useState<Mode>('diff')
  const [repository, setRepository] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    void fetch('/api/repository', { signal: controller.signal })
      .then(async (response) => {
        const body: unknown = await response.json()
        if (
          !(response.ok && body) ||
          typeof body !== 'object' ||
          !('repository' in body) ||
          typeof body.repository !== 'string'
        )
          throw new Error('Live repository is unavailable. Start with bun run dev:git.')
        setRepository(body.repository)
      })
      .catch((failure: unknown) => {
        if (!controller.signal.aborted) setError(String(failure))
      })
    return () => controller.abort()
  }, [])
  return (
    <main className="harness">
      <header className="harness-header">
        <h1>Git component development</h1>
        <label className="hc-field">
          Source{' '}
          <select
            className="hc-select"
            value={mode}
            onChange={(event) => setMode(event.target.value as Mode)}
          >
            <option value="diff">Fixture: sample diff</option>
            <option value="empty">Fixture: clean</option>
            <option value="loading">Fixture: loading</option>
            <option value="error">Fixture: error</option>
            <option value="live" disabled={!repository}>
              Live repository
            </option>
          </select>
        </label>
      </header>
      <p className="harness-source">
        {mode === 'live'
          ? `Live actions mutate: ${repository}`
          : 'Read-only fixture. Git actions and file saves fail explicitly.'}
      </p>
      {error && (
        <p className="harness-error" role="alert">
          {error}
        </p>
      )}
      <GitSession
        key={mode === 'live' ? `${mode}:${repository}` : mode}
        mode={mode}
        repository={repository ?? fixtureDirectory}
      />
    </main>
  )
}
