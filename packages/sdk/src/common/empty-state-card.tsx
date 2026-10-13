import type { PropsWithChildren } from 'react'
import { quietEmptyStateClass } from '../ui/classes.js'
import { cn } from '../utils/cn.js'

type EmptyStateCardProps = PropsWithChildren<{
  className?: string
}>

export function EmptyStateCard({ children, className }: EmptyStateCardProps) {
  return <div className={cn(quietEmptyStateClass, className)}>{children}</div>
}
