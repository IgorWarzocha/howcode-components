import type { ToolResultMessage } from '@howaboua/howcode-sdk/chat-renderer'
import type { ForwardedToolMessage, ToolCallForwarding } from '@howaboua/howcode-sdk/tool-renderer'
import {
  type ForwardedToolCall,
  parseForwardedToolCalls,
} from '@howaboua/pi-durable-notebook/presentation'

function displayCall(cellId: string, call: ForwardedToolCall): ForwardedToolMessage {
  const result = call.result
  const content = result?.content ?? []
  const diagnostics = [...(result?.diagnostics ?? [])]
  for (const field of call.omittedFields) {
    diagnostics.push({
      severity: 'warn',
      code: 'forwarded_display_omitted',
      message: `Call ${field} omitted from this display receipt.`,
    })
  }
  return {
    id: `forwarded:${cellId}:${call.callId}`,
    role: 'toolResult',
    toolCallId: call.callId,
    toolName: call.name,
    executionStatus: call.status,
    running: call.status === 'pending' || call.status === 'running',
    isError: call.status === 'failed' || Boolean(result?.isError),
    rawArgs: call.arguments,
    args: call.arguments === undefined ? undefined : JSON.stringify(call.arguments, null, 2),
    content: content.flatMap((part) => (part.type === 'text' ? [part.text] : [])),
    images: content.flatMap((part) =>
      part.type === 'image'
        ? [
            {
              src: `data:${part.mimeType};base64,${part.data}`,
              mimeType: part.mimeType,
              alt: `${call.name} output`,
            },
          ]
        : [],
    ),
    details: result?.details,
    diagnostics,
  }
}

/** Portable wrappers provide call provenance; this adapter supplies the ordinary host view model. */
export function forwardExecutionCalls(message: ToolResultMessage): ToolCallForwarding | null {
  const forwarded = parseForwardedToolCalls(message.details)
  return forwarded
    ? {
        calls: forwarded.calls.map((call) => displayCall(forwarded.cellId, call)),
        omittedCalls: forwarded.omittedCalls,
      }
    : null
}
