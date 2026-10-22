import type { DictationServiceOptions } from '@howaboua/pi-durable-dictation'

export function getLocalRuntimeOptions(): Pick<
  DictationServiceOptions,
  'modelSearchDirectories' | 'language' | 'numThreads' | 'provider'
> {
  const modelSearchDirectories = [
    process.env.PI_SHERPA_ONNX_MODEL_DIR,
    process.env.PI_DICTATION_MODEL_DIR,
    process.env.HOWCODE_SHERPA_ONNX_MODEL_DIR,
    process.env.HOWCODE_DICTATION_MODEL_DIR,
  ]
    .map((directory) => directory?.trim())
    .filter((directory): directory is string => Boolean(directory))
  // Resolve before trimming: an explicitly blank PI value suppresses the legacy alias.
  const language = process.env.PI_SHERPA_ONNX_LANGUAGE ?? process.env.HOWCODE_SHERPA_ONNX_LANGUAGE
  const provider = process.env.PI_SHERPA_ONNX_PROVIDER ?? process.env.HOWCODE_SHERPA_ONNX_PROVIDER
  const numThreads = Number.parseInt(
    process.env.PI_SHERPA_ONNX_NUM_THREADS ?? process.env.HOWCODE_SHERPA_ONNX_NUM_THREADS ?? '',
    10,
  )
  return {
    modelSearchDirectories,
    ...(language === undefined ? {} : { language }),
    ...(provider === undefined ? {} : { provider }),
    ...(Number.isFinite(numThreads) && numThreads > 0 ? { numThreads } : {}),
  }
}
