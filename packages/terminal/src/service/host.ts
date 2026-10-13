export type TerminalServiceHost = {
  dataDirectory: string
  withDirectoryActivity: <T>(directoryId: string, operation: () => Promise<T>) => Promise<T>
}
