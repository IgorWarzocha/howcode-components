/** Host transport for the installed Notebook's public storage policy. */
export type NotebookStoragePolicy = {
  journals?: 'off' | 'week' | 'on'
  checkpointCleanup?: 'never' | 'month' | 'week'
}

export type NotebookStorageHost = {
  available: () => Promise<boolean>
  /** Await maintenance of all live and retained Notebook instances; reject failures. */
  maintainStorage: () => Promise<void>
}
