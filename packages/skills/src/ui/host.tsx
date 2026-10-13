import { createContext, useContext } from 'react'
import type { SkillsViewProps } from './management/types.js'
export const SkillsHostContext = createContext<SkillsViewProps | null>(null)
export function useSkillsHost() {
  const host = useContext(SkillsHostContext)
  if (!host) throw new Error('Skills host is unavailable.')
  return host
}
