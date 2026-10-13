import type { ComposerServices } from '@howaboua/howcode-sdk/composer-renderer'
import { createContext, useContext } from 'react'

export const ComposerServicesContext = createContext<ComposerServices | null>(null)

export function useComposerServices() {
  const services = useContext(ComposerServicesContext)
  if (!services) throw new Error('Composer requires its admitted host services.')
  return services
}
