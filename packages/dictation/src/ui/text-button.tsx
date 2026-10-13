import { appToneMutedClass, appTypeControlClass } from '@howaboua/howcode-sdk/ui/typography-scale'

const ghostButtonClass = `rounded-[10px] border border-transparent px-2 py-1 ${appTypeControlClass} ${appToneMutedClass} transition-colors duration-150 ease-out hover:bg-[color:var(--surface-hover)] hover:text-[color:var(--text)]`

import { cn } from '@howaboua/howcode-sdk/utils/cn'
import type { ButtonHTMLAttributes, PropsWithChildren, Ref } from 'react'

type TextButtonProps = PropsWithChildren<
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
    className?: string
    ref?: Ref<HTMLButtonElement> | undefined
  }
>

export function TextButton({
  onClick,
  className,
  children,
  type = 'button',
  title,
  ref,
  ...buttonProps
}: TextButtonProps) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(ghostButtonClass, className)}
      onClick={onClick}
      data-tooltip={typeof title === 'string' ? title : undefined}
      {...buttonProps}
    >
      {children}
    </button>
  )
}
