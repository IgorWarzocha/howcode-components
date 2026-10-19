import { createHash } from 'node:crypto'
import type { Agent, ContextView } from '@earendil-works/pi-durable'
import type {
  ContentPage,
  contentRequest,
  InspectionEntry,
  InspectionSnapshot,
} from './contracts.js'

type Part = Omit<InspectionEntry, 'revision' | 'estimatedTokens'> & { text: string }
const json = (value: unknown) => JSON.stringify(value, null, 2) ?? 'null'
export const revision = (text: string) => createHash('sha256').update(text).digest('hex')
const estimate = (text: string) => Math.ceil(text.length / 4)

/** Native committed context, not a reconstruction of any provider's wire format. */
export function* inspectionParts(view: ContextView, agent: Agent): Generator<Part> {
  yield {
    id: 'context',
    parentId: null,
    label: 'Committed model context',
    category: 'messages',
    text: json(view.messages),
  }
  for (const [index, message] of view.messages.entries()) {
    yield* messageParts(message, index)
  }
  yield {
    id: 'tools',
    parentId: null,
    label: 'Currently offered tools',
    category: 'tool schemas',
    text: json(agent.tools),
  }
  for (const [index, tool] of agent.tools.entries()) {
    yield {
      id: `tool:${index}`,
      parentId: 'tools',
      label: tool.name,
      category: 'tool schemas',
      text: json(tool),
    }
  }
  yield {
    id: 'configuration',
    parentId: null,
    label: 'Resolved agent configuration',
    category: 'configuration',
    text: json({
      model: agent.model,
      thinkingLevel: agent.thinkingLevel,
      extensions: agent.extensions.map((extension) => extension.name),
      sectionKeys: agent.sections.map((section) => section.key),
      instructions: agent.instructions,
      cwd: agent.cwd,
      deferredTools: agent.deferred.map((tool) => tool.name),
    }),
  }
}

function* messageParts(message: ContextView['messages'][number], index: number): Generator<Part> {
  const id = `message:${index}`
  const category = message.role === 'system' ? 'instructions' : 'messages'
  yield {
    id,
    parentId: 'context',
    category,
    label: `${index + 1}. ${message.role === 'toolResult' ? `${message.toolName} result` : message.role}`,
    text: json(message),
  }
  if (Array.isArray(message.content)) {
    for (const [blockIndex, block] of message.content.entries()) {
      yield {
        id: `${id}:block:${blockIndex}`,
        parentId: id,
        category,
        label: block.type === 'toolCall' ? block.name : block.type,
        text: json(block),
      }
    }
  }
  if (message.role !== 'system') return
  for (const [key, text] of Object.entries(message.sections ?? {})) {
    yield {
      id: `${id}:section:${key}`,
      parentId: id,
      label: key,
      category: 'instructions',
      text: text ?? '(Section removed)',
    }
  }
  for (const [toolIndex, tool] of (message.toolsAdded ?? []).entries()) {
    yield {
      id: `${id}:tool:${toolIndex}`,
      parentId: id,
      label: tool.name,
      category: 'tool schemas',
      text: json(tool),
    }
  }
}

export function inspect(view: ContextView, agent: Agent): InspectionSnapshot {
  return {
    estimatedTokens: estimate(json(view.messages)),
    capacity: null,
    entries: Array.from(inspectionParts(view, agent), ({ text, ...entry }) => ({
      ...entry,
      revision: revision(text),
      estimatedTokens: estimate(text),
    })),
  }
}

export function readContent(
  view: ContextView,
  agent: Agent,
  request: ReturnType<typeof contentRequest>,
): ContentPage {
  let part: Part | undefined
  for (const candidate of inspectionParts(view, agent)) {
    if (candidate.id !== request.id) continue
    part = candidate
    break
  }
  if (!part || revision(part.text) !== request.revision)
    throw new Error('Context changed. Refresh the inspector to read this item.')
  if (request.offset > part.text.length) throw new Error('Content offset is past the end.')
  const end = Math.min(part.text.length, request.offset + 64 * 1024)
  return {
    text: part.text.slice(request.offset, end),
    offset: request.offset,
    nextOffset: end < part.text.length ? end : null,
    characters: part.text.length,
  }
}
