import type { PluginRendererHost } from '@howaboua/howcode-sdk/plugins'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import * as Schema from 'effect/Schema'
import { useEffect } from 'react'
import { PeopleSchema, type PeopleUpdate } from '../contracts.js'

export function usePeople(host: PluginRendererHost) {
  const client = useQueryClient()
  const key = ['people', host.revision]
  const query = useQuery({
    queryKey: key,
    queryFn: async () => Schema.decodeUnknownSync(PeopleSchema)(await host.request('list', {})),
    enabled: host.enabled,
  })
  useEffect(
    () =>
      host.subscribe(() => {
        void client.invalidateQueries({ queryKey: ['people', host.revision] })
      }),
    [client, host],
  )
  return {
    ...query,
    update: async (value: PeopleUpdate) => {
      const people = Schema.decodeUnknownSync(PeopleSchema)(await host.request('update', value))
      client.setQueryData(key, people)
    },
  }
}
