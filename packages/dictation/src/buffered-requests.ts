import * as Schema from 'effect/Schema'
import { DICTATION_ENGINES } from './contracts.js'

const MetadataSchema = Schema.Struct({
  requestId: Schema.String,
  preferredEngine: Schema.Literals(DICTATION_ENGINES),
  grokAccess: Schema.Literals(['api_key', 'oauth']),
  maxDurationSeconds: Schema.Literals([60, 180, 300, 600]),
  modelId: Schema.NullOr(Schema.Literals(['tiny.en', 'base.en', 'small.en'])),
  sampleRate: Schema.Literals([16_000]),
  language: Schema.optional(Schema.NullOr(Schema.String)),
})
const ChunkSchema = Schema.Struct({
  requestId: Schema.String,
  index: Schema.Number,
  audioBase64: Schema.String,
})
const IdSchema = Schema.Struct({ requestId: Schema.String })
const MAX_BYTES = 600 * 16_000 * 2
const MAX_CHUNK_BYTES = 196_608

type Upload = {
  metadata: Schema.Schema.Type<typeof MetadataSchema>
  controller: AbortController
  chunks: Buffer[] | null
  bytes: number
  timer: ReturnType<typeof setTimeout> | null
}

/** One bounded browser recording per request. Uploads never invoke a provider. */
export function createBufferedRequests() {
  const requests = new Map<string, Upload>()
  const cancel = (requestId: string) => {
    const entry = requests.get(requestId)
    if (!entry) return
    entry.controller.abort()
    if (entry.timer) clearTimeout(entry.timer)
    requests.delete(requestId)
  }
  const armExpiry = (entry: Upload) => {
    if (entry.timer) clearTimeout(entry.timer)
    entry.timer = setTimeout(() => cancel(entry.metadata.requestId), 30_000)
    entry.timer.unref()
  }
  return {
    begin(payload: unknown) {
      const metadata = Schema.decodeUnknownSync(MetadataSchema)(payload)
      if (
        !metadata.requestId ||
        metadata.requestId.length > 128 ||
        requests.has(metadata.requestId)
      )
        throw new Error('Invalid or duplicate dictation request ID.')
      if (requests.size >= 2) throw new Error('Too many pending dictation recordings.')
      const entry: Upload = {
        metadata,
        controller: new AbortController(),
        chunks: [],
        bytes: 0,
        timer: null,
      }
      requests.set(metadata.requestId, entry)
      armExpiry(entry)
      return metadata
    },
    append(payload: unknown) {
      const chunk = Schema.decodeUnknownSync(ChunkSchema)(payload)
      const entry = requests.get(chunk.requestId)
      if (!entry?.chunks) throw new Error('Dictation upload is no longer active.')
      try {
        if (
          chunk.index !== entry.chunks.length ||
          chunk.index >= Math.ceil(MAX_BYTES / MAX_CHUNK_BYTES) ||
          (chunk.index > 0 && entry.chunks[chunk.index - 1]?.length !== MAX_CHUNK_BYTES) ||
          !chunk.audioBase64 ||
          chunk.audioBase64.length > (MAX_CHUNK_BYTES / 3) * 4
        )
          throw new Error('Invalid dictation audio chunk.')
        const bytes = Buffer.from(chunk.audioBase64, 'base64')
        if (
          bytes.toString('base64') !== chunk.audioBase64 ||
          bytes.length % 2 !== 0 ||
          bytes.length + entry.bytes >
            Math.min(MAX_BYTES, entry.metadata.maxDurationSeconds * 16_000 * 2)
        )
          throw new Error('Invalid or oversized dictation recording.')
        entry.bytes += bytes.length
        entry.chunks.push(bytes)
        armExpiry(entry)
      } catch (error) {
        cancel(chunk.requestId)
        throw error
      }
    },
    take(payload: unknown) {
      const { requestId } = Schema.decodeUnknownSync(IdSchema)(payload)
      const entry = requests.get(requestId)
      if (!entry?.chunks || entry.bytes === 0)
        throw new Error('Dictation upload is missing or empty.')
      const audio = Buffer.concat(entry.chunks, entry.bytes)
      entry.chunks = null
      if (entry.timer) clearTimeout(entry.timer)
      entry.timer = null
      return {
        ...entry.metadata,
        audio,
        signal: entry.controller.signal,
      }
    },
    cancel(payload: unknown) {
      cancel(Schema.decodeUnknownSync(IdSchema)(payload).requestId)
    },
    complete(requestId: string) {
      cancel(requestId)
    },
    abortAll() {
      for (const id of requests.keys()) cancel(id)
    },
  }
}
