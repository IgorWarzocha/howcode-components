import type { CodeViewItem } from '@pierre/diffs'
import type { CodeViewHandle, DiffLineAnnotation, FileDiffMetadata } from '@pierre/diffs/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { DiffEditingController } from '../edit/use-diff-editing.js'
import type { GitOpsAnnotationMetadata } from '../review/pierre-review-adapter.js'
import { getDiffFileIdentity } from './diff-file-identity.js'
import { isImageDiffFile } from './diff-panel-content.helpers'

type DiffCodeViewItem = CodeViewItem<GitOpsAnnotationMetadata> & {
  type: 'diff'
  annotations: DiffLineAnnotation<GitOpsAnnotationMetadata>[]
}
type ItemSyncState = { ids: string[]; items: Map<string, DiffCodeViewItem> }

function hashString(input: string) {
  let hash = 0
  for (let index = 0; index < input.length; index += 1) {
    hash = Math.imul(31, hash) + input.charCodeAt(index)
  }
  return hash >>> 0
}

function getAnnotationVersionKey(
  annotations: readonly DiffLineAnnotation<GitOpsAnnotationMetadata>[],
) {
  return annotations
    .map((annotation) => {
      const metadata = annotation.metadata.gitOps
      if (metadata.kind === 'change-action') {
        return `change:${metadata.fileKey}:${metadata.hunkIndex}:${annotation.side}:${annotation.lineNumber}`
      }
      const { review } = metadata
      return `${review.id}:${review.kind}:${annotation.side}:${annotation.lineNumber}:${review.kind === 'comment' ? review.body.length : 0}`
    })
    .join('|')
}

function getItemVersion(item: DiffCodeViewItem) {
  return hashString(
    `${item.id}:${item.fileDiff.unifiedLineCount}:${item.fileDiff.splitLineCount}:${getAnnotationVersionKey(item.annotations)}:${item.collapsed ? 1 : 0}:${item.edit ? 1 : 0}`,
  )
}

function getItemSyncState(items: readonly DiffCodeViewItem[]): ItemSyncState {
  return {
    ids: items.map((item) => item.id),
    items: new Map(items.map((item) => [item.id, item])),
  }
}

function isAppendOnly(previousIds: readonly string[], nextIds: readonly string[]) {
  return (
    previousIds.length <= nextIds.length &&
    previousIds.every((previousId, index) => previousId === nextIds[index])
  )
}

function syncAppendOnlyItems({
  handle,
  items,
  previous,
}: {
  handle: CodeViewHandle<GitOpsAnnotationMetadata, undefined>
  items: readonly DiffCodeViewItem[]
  previous: ItemSyncState
}) {
  for (const item of items.slice(0, previous.ids.length)) {
    if (previous.items.get(item.id)?.version !== item.version) handle.updateItem(item)
  }
  const appendedItems = items.slice(previous.ids.length)
  if (appendedItems.length > 0) handle.addItems(appendedItems)
}

export function useDiffCodeViewItems({
  annotationsByFile,
  collapsedFiles,
  codeViewRef,
  focusedImageFileKeys,
  editing,
  renderableFiles,
}: {
  annotationsByFile: Map<string, DiffLineAnnotation<GitOpsAnnotationMetadata>[]>
  collapsedFiles: Record<string, boolean>
  codeViewRef: React.RefObject<CodeViewHandle<GitOpsAnnotationMetadata, undefined> | null>
  focusedImageFileKeys: ReadonlySet<string>
  editing: DiffEditingController
  renderableFiles: readonly FileDiffMetadata[]
}) {
  const items = useMemo<DiffCodeViewItem[]>(
    () =>
      renderableFiles.map((fileDiff) => {
        const { fileKey } = getDiffFileIdentity(fileDiff)
        const isImageFile = isImageDiffFile(fileDiff)
        const annotations = annotationsByFile.get(fileKey) ?? []
        const collapsed = focusedImageFileKeys.has(fileKey)
          ? false
          : (collapsedFiles[fileKey] ?? isImageFile)
        const edit = editing.state.kind === 'editing' && editing.state.fileKey === fileKey
        const item: DiffCodeViewItem = {
          id: fileKey,
          type: 'diff',
          fileDiff,
          annotations,
          collapsed,
          edit,
        }
        return { ...item, version: getItemVersion(item) }
      }),
    [annotationsByFile, collapsedFiles, editing.state, focusedImageFileKeys, renderableFiles],
  )
  const [handle, setHandleState] = useState<CodeViewHandle<
    GitOpsAnnotationMetadata,
    undefined
  > | null>(null)
  const syncStateRef = useRef<ItemSyncState>({ ids: [], items: new Map() })
  const syncedInstanceRef =
    useRef<ReturnType<CodeViewHandle<GitOpsAnnotationMetadata, undefined>['getInstance']>>(
      undefined,
    )

  const setHandle = useCallback(
    (nextHandle: CodeViewHandle<GitOpsAnnotationMetadata, undefined> | null) => {
      codeViewRef.current = nextHandle
      setHandleState(nextHandle)
    },
    [codeViewRef],
  )

  useEffect(() => {
    const instance = handle?.getInstance()
    if (!(handle && instance)) return
    // Callback refs can detach during source refresh without retiring Pierre's instance.
    if (syncedInstanceRef.current !== instance) {
      syncedInstanceRef.current = instance
      syncStateRef.current = { ids: [], items: new Map() }
    }

    const previous = syncStateRef.current
    // Pierre owns the live document and annotations until editing ends. A diff refresh
    // (including the recovery snapshot while saving) is an external document replacement,
    // not a render-only update, so keep the active session's input stable.
    const nextItems = items.map((item) => {
      const prior = previous.items.get(item.id)
      if (!(item.edit && prior?.edit)) return item
      const stable = { ...item, fileDiff: prior.fileDiff, annotations: prior.annotations }
      return { ...stable, version: getItemVersion(stable) }
    })
    const next = getItemSyncState(nextItems)
    if (isAppendOnly(previous.ids, next.ids)) {
      syncAppendOnlyItems({ handle, items: nextItems, previous })
    } else {
      instance.setItems(nextItems)
    }
    syncStateRef.current = next
  }, [handle, items])

  return setHandle
}
