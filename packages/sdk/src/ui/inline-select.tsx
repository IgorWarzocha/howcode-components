import type { ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'
import { PopoverPanel, PopoverRoot } from '../common/popover.js'
import { cn } from '../utils/cn.js'
import { Button, Input } from './controls.js'

export type InlineSelectOption = {
  value: string
  label: string
  description?: string | undefined
  disabled?: boolean | undefined
}

// The host may control visibility alongside its other menus; otherwise the control owns it.
type Visibility =
  | { open: boolean; onOpenChange: (open: boolean) => void }
  | { open?: never; onOpenChange?: never }

export function InlineSelect({
  id,
  value,
  options,
  className,
  menuAlign = 'left',
  onChange,
  disabled,
  label,
  ...visibility
}: {
  id: string
  value: string
  options: readonly InlineSelectOption[]
  className?: string | undefined
  menuAlign?: 'left' | 'right' | undefined
  onChange: (value: string) => void
  disabled?: boolean | undefined
  label?: string | undefined
} & Visibility) {
  const [localOpen, setLocalOpen] = useState(false)
  const open = visibility.open ?? localOpen
  const changeOpen = visibility.onOpenChange ?? setLocalOpen
  const [search, setSearch] = useState('')
  const root = useRef<HTMLSpanElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const searchInput = useRef<HTMLInputElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const selected = options.find((option) => option.value === value)
  const showSearch = options.length > 12
  const query = search.trim().toLowerCase()
  const visible = options.filter((option) =>
    `${option.label} ${option.value} ${option.description ?? ''}`.toLowerCase().includes(query),
  )
  useEffect(() => {
    if (!open) return
    if (showSearch) searchInput.current?.focus()
    else {
      const selectedButton = menu.current?.querySelector<HTMLButtonElement>(
        '[aria-checked="true"]:enabled',
      )
      const firstButton = menu.current?.querySelector<HTMLButtonElement>('button:enabled')
      ;(selectedButton ?? firstButton)?.focus()
    }
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) changeOpen(false)
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      changeOpen(false)
      trigger.current?.focus()
    }
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('keydown', closeOnEscape, true)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('keydown', closeOnEscape, true)
    }
  }, [open, showSearch, changeOpen])
  return (
    <PopoverRoot ref={root} open={open} className={cn('hc-inline-select', className)}>
      <Button
        ref={trigger}
        className="hc-inline-select__trigger"
        disabled={disabled}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={`${id}-menu`}
        onClick={() => {
          setSearch('')
          changeOpen(!open)
        }}
      >
        <span>{selected?.label ?? 'Select'}</span>
        <span aria-hidden="true">⌄</span>
      </Button>
      {open ? (
        <PopoverPanel surface={false} className="hc-inline-select__panel" data-align={menuAlign}>
          {showSearch ? (
            <Input
              ref={searchInput}
              value={search}
              onChange={(event) => setSearch(event.currentTarget.value)}
              placeholder={`Search ${options.length} options…`}
              aria-label="Search options"
              onKeyDown={(event) => {
                if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
                event.preventDefault()
                const buttons = menu.current?.querySelectorAll<HTMLButtonElement>('button:enabled')
                if (!buttons?.length) return
                const index = event.key === 'ArrowDown' ? 0 : buttons.length - 1
                buttons[index]?.focus()
              }}
            />
          ) : null}
          <div
            ref={menu}
            id={`${id}-menu`}
            role="menu"
            aria-label={label}
            onKeyDown={(event) => {
              if (event.key === 'Tab') {
                changeOpen(false)
                return
              }
              if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
              event.preventDefault()
              const buttons = Array.from(
                event.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled'),
              )
              if (buttons.length === 0) return
              const active = document.activeElement
              const index = active instanceof HTMLButtonElement ? buttons.indexOf(active) : -1
              let next = 0
              switch (event.key) {
                case 'End':
                  next = buttons.length - 1
                  break
                case 'ArrowDown':
                  next = (index + 1) % buttons.length
                  break
                case 'ArrowUp':
                  next = (index - 1 + buttons.length) % buttons.length
                  break
                default:
                  break
              }
              buttons[next]?.focus()
            }}
          >
            {visible.map((option) => (
              <Button
                key={option.value}
                variant="ghost"
                role="menuitemradio"
                aria-checked={option.value === value}
                disabled={option.disabled}
                className="hc-inline-select__option"
                onClick={() => {
                  onChange(option.value)
                  setSearch('')
                  changeOpen(false)
                  trigger.current?.focus()
                }}
              >
                <span>{option.label}</span>
                {option.description ? <small>{option.description}</small> : null}
              </Button>
            ))}
          </div>
          {visible.length === 0 ? <p className="hc-inline-select__empty">No matches</p> : null}
        </PopoverPanel>
      ) : null}
    </PopoverRoot>
  )
}

export function SegmentedControl<Value extends string>({
  options,
  value,
  onChange,
  className,
  buttonClassName,
  columnsClassName,
}: {
  options: readonly { value: Value; label: ReactNode }[]
  value: Value
  onChange: (value: Value) => void
  className?: string | undefined
  buttonClassName?: string | undefined
  columnsClassName?: string | undefined
}) {
  return (
    <div className={cn('hc-segmented', columnsClassName, className)}>
      {options.map((option) => (
        <Button
          key={option.value}
          variant="ghost"
          aria-pressed={value === option.value}
          className={buttonClassName}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </Button>
      ))}
    </div>
  )
}
