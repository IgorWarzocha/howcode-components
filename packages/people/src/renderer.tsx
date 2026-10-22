import type { PluginRendererContribution, PluginRendererHost } from '@howaboua/howcode-sdk/plugins'
import { useEffect } from 'react'
import { usePeople } from './ui/directory.js'
import { PeopleSettings } from './ui/people-settings.js'
import { getSelectedPersonId, selectedPersonId, selectPerson } from './ui/speaker-selection.js'
import { SpeakerSelector } from './ui/speaker-selector.js'

function Settings({ host }: { host: PluginRendererHost }) {
  const directory = usePeople(host)
  if (directory.error) return <p role="alert">{directory.error.message}</p>
  if (!directory.data) return <p role="status">Loading people…</p>
  return <PeopleSettings people={directory.data} update={directory.update} />
}

function ComposerControl({ host, onManage }: { host: PluginRendererHost; onManage: () => void }) {
  const directory = usePeople(host)
  // The composer has always initially selected the first person. Persist that
  // visible selection so admission never depends on a renderer-owned directory.
  useEffect(() => {
    if (!directory.data) return
    const id = getSelectedPersonId(directory.data)
    if (id !== selectedPersonId()) selectPerson(id)
  }, [directory.data])
  if (directory.error) return <p role="alert">{directory.error.message}</p>
  return <SpeakerSelector people={directory.data ?? []} onManage={onManage} />
}

export default {
  people: { ComposerControl, selectedPersonId },
  settings: {
    label: 'People',
    description:
      'Names and short descriptions the agent can see. With multiple people, choose who is speaking in the composer toolbar.',
    placement: 'general',
    keywords: 'humans person speaker identity',
    Content: Settings,
  },
} satisfies PluginRendererContribution
