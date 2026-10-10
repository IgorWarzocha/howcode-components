import type { ComponentProps } from 'react'
import { cn } from '../utils/cn.js'
import './controls.css'

export const buttonClass = 'hc-button'
export const inputClass = 'hc-input'
export const selectClass = 'hc-select'
export const checkboxClass = 'hc-checkbox'
export const fieldClass = 'hc-field'

export function Button({
  className,
  variant = 'default',
  type = 'button',
  ...props
}: ComponentProps<'button'> & { variant?: 'default' | 'ghost' }) {
  return (
    <button
      {...props}
      type={type}
      className={cn(buttonClass, `hc-button--${variant}`, className)}
    />
  )
}

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input {...props} className={cn(inputClass, className)} />
}

export function Select({ className, ...props }: ComponentProps<'select'>) {
  return <select {...props} className={cn(selectClass, className)} />
}

export function Checkbox({ className, ...props }: Omit<ComponentProps<'input'>, 'type'>) {
  return <input {...props} type="checkbox" className={cn(checkboxClass, className)} />
}

export function Field({ className, children, htmlFor, ...props }: ComponentProps<'label'>) {
  return (
    <label {...props} htmlFor={htmlFor} className={cn(fieldClass, className)}>
      {children}
    </label>
  )
}
