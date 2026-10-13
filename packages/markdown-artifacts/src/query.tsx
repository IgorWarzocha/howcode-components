import type { PluginRendererHost } from '@howaboua/howcode-sdk/plugins'
import * as Schema from 'effect/Schema'
import { createContext, type ReactNode, useContext, useMemo } from 'react'
import { ArtifactSchema, decodeArtifact } from './contracts.js'

const Context = createContext<{ host: PluginRendererHost; conversationId: string | null } | null>(
  null,
)
export function ArtifactHostProvider({
  host,
  conversationId,
  children,
}: {
  host: PluginRendererHost
  conversationId: string | null
  children: ReactNode
}) {
  const value = useMemo(() => ({ host, conversationId }), [host, conversationId])
  return <Context value={value}>{children}</Context>
}
export function useArtifactHost() {
  const value = useContext(Context)
  if (!value) throw new Error('Markdown artifact host is unavailable.')
  return value
}
export function useArtifactQueries() {
  const { host, conversationId } = useArtifactHost()
  return useMemo(
    () => ({
      listArtifactsQuery: async () =>
        Schema.decodeUnknownSync(Schema.Array(ArtifactSchema))(
          await host.request('list', { conversationId }),
        ).slice(),
      updateArtifactQuery: async (slug: string, content: string) =>
        decodeArtifact(await host.request('update', { conversationId, slug, content })),
      listArtifactVersionsQuery: async (slug: string) => {
        const records = Schema.decodeUnknownSync(Schema.Array(ArtifactSchema))(
          await host.request('versions', { conversationId, slug }),
        )
        return records.map(({ slug: id, version, content, updatedAt }) => ({
          slug: id,
          version,
          content,
          createdAt: updatedAt,
        }))
      },
    }),
    [host, conversationId],
  )
}
export async function saveTextToDownloadsQuery(fileName: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/markdown;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.append(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
