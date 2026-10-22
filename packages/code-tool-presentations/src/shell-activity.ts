import { parse, quote } from 'shell-quote'

type Activity = { title: string; exploring: boolean }
const scriptSyntax = /[\n\r`]/

function describeCommand(words: readonly string[]): Activity {
  const [executable, ...args] = words
  const command = executable?.split('/').at(-1) ?? ''
  const detail = quote(args)
  switch (command) {
    case 'cat':
    case 'head':
    case 'tail':
      return { title: `Read ${detail || 'input'}`, exploring: true }
    case 'ls':
    case 'tree':
    case 'pwd':
      return {
        title: `List ${detail || (command === 'pwd' ? 'working directory' : 'files')}`,
        exploring: true,
      }
    case 'rg':
      if (args.includes('--files'))
        return {
          title: `List ${quote(args.filter((arg) => arg !== '--files')) || 'files'}`,
          exploring: true,
        }
      return { title: `Search ${detail || 'input'}`, exploring: true }
    case 'grep':
      return { title: `Search ${detail || 'input'}`, exploring: true }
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
export function describeShellActivity(command: string): string {
  // shell-quote is an argv lexer, not a shell AST. Leave scripts/substitution literal.
  const commands = scriptSyntax.test(command) ? null : parseCommands(command)
  if (!commands) return 'Ran shell command'
  const activities = commands.map(describeCommand)
  if (activities.length === 1) return activities[0]?.title ?? 'Ran shell command'
  return activities.every((activity) => activity.exploring)
    ? 'Explored files'
    : 'Ran shell commands'
}
