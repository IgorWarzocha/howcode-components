import type { ComposerServices } from '@howaboua/howcode-sdk/composer-renderer'

function toArray<T>(value: Iterable<T> | ArrayLike<T> | null | undefined): T[] {
  if (!value) {
    return []
  }

  return Array.from(value)
}

function isBrowserFile(value: unknown): value is File {
  return typeof File !== 'undefined' && value instanceof File
}

export function getUploadableFilesFromTransfer(transfer: DataTransfer | null) {
  if (!transfer) {
    return []
  }

  const files = toArray(transfer.files).filter(isBrowserFile)
  const itemFiles = toArray(transfer.items).flatMap((item) => {
    if (item.kind !== 'file') return []
    const file = item.getAsFile()
    return isBrowserFile(file) ? [file] : []
  })

  return [...new Set([...files, ...itemFiles])]
}

export function canUploadComposerFiles(services: ComposerServices) {
  return services.canUploadFiles()
}

export async function uploadComposerFilesAsAttachments(files: File[], services: ComposerServices) {
  if (files.length === 0 || !canUploadComposerFiles(services)) {
    return []
  }

  return services.uploadFiles(files)
}

export async function uploadTransferFilesAsAttachments(
  transfer: DataTransfer | null,
  services: ComposerServices,
) {
  return uploadComposerFilesAsAttachments(getUploadableFilesFromTransfer(transfer), services)
}
