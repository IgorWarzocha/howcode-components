import { Worker } from 'node:worker_threads'
import type { CompileResult } from './contracts.js'

/** A worker owns esbuild's native service; compilation joins its exit before retirement. */
export function compileReactArtifact(source: string): Promise<CompileResult> {
  return new Promise((resolve) => {
    let result: CompileResult | null = null
    const worker = new Worker(new URL('./compiler-worker.js', import.meta.url), {
      workerData: source,
    })
    worker.on('message', (value: CompileResult) => {
      result = value
    })
    worker.on('error', (error: Error) => {
      result = { ok: false, error: error.message, warnings: [] }
    })
    worker.on('exit', (code) => {
      resolve(
        result ?? {
          ok: false,
          error: `React compiler exited without a result (${code}).`,
          warnings: [],
        },
      )
    })
  })
}
