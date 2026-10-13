import { parentPort, workerData } from 'node:worker_threads'
import { stop } from 'esbuild'
import { compileReactArtifact } from './compiler-build.js'
import { text } from './contracts.js'

try {
  parentPort?.postMessage(await compileReactArtifact(text(workerData, 'content')))
} finally {
  await stop()
  parentPort?.close()
}
