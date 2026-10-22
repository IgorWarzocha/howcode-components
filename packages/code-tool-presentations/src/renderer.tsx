import type {
  BashToolInput,
  EditToolDetails,
  ReadToolInput,
  WriteToolInput,
} from '@earendil-works/pi-durable/tools'
import type { ToolResultMessage } from '@howaboua/howcode-sdk/chat-renderer'
import type { PluginRendererContribution } from '@howaboua/howcode-sdk/plugins'
import type {
  ToolPresentationContribution,
  ToolPresentationContributions,
  ToolPresentationProps,
} from '@howaboua/howcode-sdk/tool-renderer'
import './style.css'
import { forwardExecutionCalls } from './forwarded-calls'
import { describeShellActivity } from './shell-activity'

const pathSeparator = /[\\/]/

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function commandInput(message: ToolResultMessage): Pick<BashToolInput, 'command'> | null {
  const input = message.rawArgs
  if (!isRecord(input)) return null
  const command = message.toolName === 'exec_command' ? input.cmd : input.command
  return typeof command === 'string' ? { command } : null
}

function fileInput(message: ToolResultMessage): Pick<ReadToolInput, 'path'> | null {
  const input = message.rawArgs
  return isRecord(input) && typeof input.path === 'string' ? { path: input.path } : null
}

function writeInput(message: ToolResultMessage): WriteToolInput | null {
  const input = message.rawArgs
  return isRecord(input) && typeof input.path === 'string' && typeof input.content === 'string'
    ? { path: input.path, content: input.content }
    : null
}

function editDiff(message: ToolResultMessage): Pick<EditToolDetails, 'diff'> | null {
  return isRecord(message.details) && typeof message.details.diff === 'string'
    ? { diff: message.details.diff }
    : null
}

function codeInput(message: ToolResultMessage): string | null {
  const input = message.rawArgs
  if (typeof input === 'string') return input
  return isRecord(input) && typeof input.code === 'string' ? input.code : null
}

function CodeResult({ message }: ToolPresentationProps) {
  const code = codeInput(message)
  return (
    <div className="code-tool-result">
      {code === null ? null : <pre className="code-tool-source">{code}</pre>}
      <Output message={message} />
    </div>
  )
}

function ShellSessionResult({ message }: ToolPresentationProps) {
  const input = message.rawArgs
  return (
    <div className="code-tool-result">
      {isRecord(input) && typeof input.chars === 'string' && input.chars ? (
        <pre className="code-tool-source">{input.chars}</pre>
      ) : null}
      <Output message={message} />
    </div>
  )
}

function Output({ message }: { message: ToolResultMessage }) {
  return message.content.length > 0 ? (
    <pre className="code-tool-output">{message.content.join('\n\n')}</pre>
  ) : null
}

function ShellResult({ message, mode, labelStyle }: ToolPresentationProps) {
  const input = commandInput(message)
  if (!input) return null
  return (
    <div className="code-tool-result">
      {mode === 'detail' || labelStyle === 'activity' || input.command.includes('\n') ? (
        <pre className="code-tool-command">
          <span aria-hidden="true">$ </span>
          {input.command}
        </pre>
      ) : null}
      <Output message={message} />
    </div>
  )
}

function ReadResult({ message }: ToolPresentationProps) {
  return (
    <div className="code-tool-result">
      <Output message={message} />
      {message.images?.map((image) => (
        <img key={image.src} src={image.src} alt={image.alt} className="code-tool-image" />
      ))}
    </div>
  )
}

function WriteResult({ message }: ToolPresentationProps) {
  const input = writeInput(message)
  if (!input) return null
  return (
    <div className="code-tool-result">
      <pre className="code-tool-source">{input.content}</pre>
      <Output message={message} />
    </div>
  )
}

function EditResult({ message }: ToolPresentationProps) {
  const result = editDiff(message)
  return (
    <div className="code-tool-result">
      {result ? (
        <pre className="code-tool-diff">
          {result.diff.split('\n').map((line, index) => (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: A retained edit diff is immutable; repeated source lines need their position as identity.
              key={`${index}:${line}`}
              className={
                line.startsWith('+')
                  ? 'code-tool-added'
                  : line.startsWith('-')
                    ? 'code-tool-removed'
                    : undefined
              }
            >
              {line || ' '}
            </span>
          ))}
        </pre>
      ) : null}
      {message.isError || !result ? <Output message={message} /> : null}
    </div>
  )
}

const shellPresentation = {
  summarize(message) {
    const input = commandInput(message)
    return input
      ? {
          title: input.command.trim().split('\n', 1)[0] || 'Shell command',
          activityTitle: describeShellActivity(input.command),
        }
      : null
  },
  Content: ShellResult,
} satisfies ToolPresentationContribution

const toolPresentations = {
  bash: shellPresentation,
  exec_command: shellPresentation,
  write_stdin: {
    summarize(message) {
      const input = message.rawArgs
      if (!isRecord(input) || typeof input.session_id !== 'number') return null
      return {
        title: `${input.chars ? 'Send input to' : 'Poll'} shell session ${input.session_id}`,
      }
    },
    Content: ShellSessionResult,
  },
  exec: {
    summarize(message) {
      return codeInput(message) !== null ||
        (isRecord(message.details) && 'forwardedToolCalls' in message.details)
        ? { title: 'Code', activityTitle: 'Ran code' }
        : null
    },
    forwardCalls: forwardExecutionCalls,
    Content: CodeResult,
  },
  wait: {
    summarize(message) {
      const input = message.rawArgs
      return isRecord(input) && typeof input.cell_id === 'string'
        ? { title: `${input.terminate ? 'Stop' : 'Wait for'} code cell ${input.cell_id}` }
        : null
    },
    forwardCalls: forwardExecutionCalls,
    Content: CodeResult,
  },
  read: {
    summarize(message) {
      const input = fileInput(message)
      if (!input) return null
      const parts = input.path.split(pathSeparator)
      const skillName = parts.at(-1) === 'SKILL.md' ? parts.at(-2) : undefined
      return {
        title: `Read ${input.path}`,
        ...(skillName ? { activityTitle: `Read a skill · ${skillName}` } : {}),
      }
    },
    Content: ReadResult,
  },
  write: {
    summarize(message) {
      const input = writeInput(message)
      return input ? { title: `Write ${input.path}` } : null
    },
    Content: WriteResult,
  },
  edit: {
    summarize(message) {
      const input = fileInput(message)
      return input ? { title: `Edit ${input.path}` } : null
    },
    Content: EditResult,
  },
} satisfies ToolPresentationContributions

export default { toolPresentations } satisfies PluginRendererContribution
