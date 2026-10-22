import type {
  ToolActivityGroup,
  ToolPresentationSummary,
} from '@howaboua/howcode-sdk/tool-renderer'
import { parse, quote } from 'shell-quote'
import { describeReadTargets } from './read-activity'

type Activity = {
  title: string
  exploring: boolean
  group?: ToolActivityGroup
}
const scriptSyntax = /[\n\r`]/
const catFlags = /^-[AbenstuvET]+$/
const readFlags = /^-[qv]+$/
const readCountFlag = /^-(?:[nc][+-]?\d+|\d+)$/
const catLongFlags = new Set([
  '--show-all',
  '--number-nonblank',
  '--show-ends',
  '--number',
  '--squeeze-blank',
  '--show-tabs',
  '--show-nonprinting',
])

function readOptionArguments(command: string, arg: string): 0 | 1 | null {
  if (command === 'cat') return catFlags.test(arg) || catLongFlags.has(arg) ? 0 : null
  if (['-n', '-c', '--lines', '--bytes'].includes(arg)) return 1
  return readFlags.test(arg) ||
    readCountFlag.test(arg) ||
    arg.startsWith('--lines=') ||
    arg.startsWith('--bytes=') ||
    ['--quiet', '--silent', '--verbose'].includes(arg)
    ? 0
    : null
}

function readOperands(command: string, args: readonly string[]): string[] | null {
  const paths: string[] = []
  let literal = false
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]
    if (arg === undefined || arg === '-') return null
    if (!literal && arg === '--') {
      literal = true
      continue
    }
    if (literal || !arg.startsWith('-')) {
      paths.push(arg)
      continue
    }
    const consumed = readOptionArguments(command, arg)
    if (consumed === null || index + consumed >= args.length) return null
    index += consumed
  }
  return paths.length > 0 ? paths : null
}

function explorationGroup(count: number): ToolActivityGroup {
  return { key: 'exploration', verb: 'Explored in', pluralNoun: 'steps', count }
}

function describeReadCommand(command: string, args: readonly string[], detail: string): Activity {
  const paths = readOperands(command, args)
  const read = paths ? describeReadTargets(paths) : undefined
  return {
    title: read?.activityTitle ?? `Read ${detail || 'input'}`,
    exploring: true,
    ...(read?.activityGroup ? { group: read.activityGroup } : {}),
  }
}

function describeCommand(words: readonly string[]): Activity {
  const [executable, ...args] = words
  const command = executable?.split('/').at(-1) ?? ''
  const detail = quote(args)
  switch (command) {
    case 'cat':
    case 'head':
    case 'tail':
      return describeReadCommand(command, args, detail)
    case 'ls':
    case 'tree':
    case 'pwd':
      return {
        title: `List ${detail || (command === 'pwd' ? 'working directory' : 'files')}`,
        exploring: true,
        group: explorationGroup(1),
      }
    case 'rg':
      if (args.includes('--files'))
        return {
          title: `List ${quote(args.filter((arg) => arg !== '--files')) || 'files'}`,
          exploring: true,
          group: explorationGroup(1),
        }
      return { title: `Search ${detail || 'input'}`, exploring: true, group: explorationGroup(1) }
    case 'grep':
      return { title: `Search ${detail || 'input'}`, exploring: true, group: explorationGroup(1) }
    default:
      return { title: command ? `Ran ${command}` : 'Ran shell command', exploring: false }
  }
}

function parseCommands(command: string): string[][] | null {
  try {
    const tokens = parse(command, () => ({ unresolvedVariable: true }))
    let current: string[] = []
    const commands = [current]
    for (const token of tokens) {
      if (typeof token === 'string') {
        current.push(token)
      } else if ('op' in token && ['&&', ';', '|'].includes(token.op)) {
        if (current.length === 0) return null
        current = []
        commands.push(current)
      } else {
        return null
      }
    }
    return current.length > 0 ? commands : null
  } catch {
    return null
  }
}

/** Labels only: never execute, expand the environment, or replace the retained command. */
export function describeShellActivity(
  command: string,
): Pick<ToolPresentationSummary, 'activityTitle' | 'activityGroup'> {
  // shell-quote is an argv lexer, not a shell AST. Leave scripts/substitution literal.
  const commands = scriptSyntax.test(command) ? null : parseCommands(command)
  if (!commands) return { activityTitle: 'Ran shell command' }
  const activities = commands.map(describeCommand)
  const first = activities[0]
  if (activities.length === 1 && first)
    return {
      activityTitle: first.title,
      ...(first.group ? { activityGroup: first.group } : {}),
    }
  return activities.every((activity) => activity.exploring)
    ? { activityTitle: 'Explored files', activityGroup: explorationGroup(activities.length) }
    : { activityTitle: 'Ran shell commands' }
}
