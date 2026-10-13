export type DictationHost = {
  /** Seed feature preferences once from existing user data, not a second authority. */
  initialSettings: () => {
    modelId: 'tiny.en' | 'base.en' | 'small.en' | null
    maxDurationSeconds: number
    showButton: boolean
  }
}
