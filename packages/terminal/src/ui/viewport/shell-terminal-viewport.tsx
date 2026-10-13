import { type SharedTerminalViewportProps, TerminalViewportBase } from './terminal-viewport-base.js'

type ShellTerminalViewportProps = SharedTerminalViewportProps & {
  hoverToFocus?: boolean
  hoverToBlur?: boolean
}

export function ShellTerminalViewport({
  hoverToFocus = true,
  hoverToBlur = false,
  ...props
}: ShellTerminalViewportProps) {
  return <TerminalViewportBase {...props} hoverToFocus={hoverToFocus} hoverToBlur={hoverToBlur} />
}
