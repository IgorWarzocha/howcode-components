import { mkdir } from 'node:fs/promises'
import { isAbsolute } from 'node:path'
import type { FixedInitiativeState } from '@howaboua/howcode-sdk/fixed-initiative'
import type { InitiativeConfiguration } from '@howaboua/howcode-sdk/initiative-configuration'
import type { PluginServiceHost } from '@howaboua/howcode-sdk/plugins'
import { object, string } from './contracts.js'
import {
  decodeInitiative,
  decodeLaunch,
  decodeSetupModel,
  type InitiativeChoice,
  type Resident,
  type SetupModel,
} from './resident-contracts.js'

function verifyAdaptive(choice: InitiativeChoice, actual: InitiativeConfiguration) {
  if (!actual.operational) throw new Error(actual.detail || 'Initiative is not operational.')
  if (choice.mode === 'adaptive') {
    if (actual.mode !== 'adaptive' || actual.level !== choice.level)
      throw new Error('Configure the selected adaptive initiative level before completing setup.')
  } else if (actual.mode !== 'off')
    throw new Error('Turn generic adaptive initiative off for the selected mode.')
}
function verifyFixed(resident: Resident, choice: InitiativeChoice, fixed: FixedInitiativeState) {
  if (fixed.workspaceId !== resident.homeWorkspaceId)
    throw new Error('Fixed initiative resolves a different assistant home.')
  if (choice.mode === 'fixed') {
    if (
      !(
        fixed.managed &&
        fixed.enabled &&
        fixed.target === 'resident' &&
        fixed.everyMinutes === choice.everyMinutes
      )
    )
      throw new Error(
        'Configure the selected fixed cadence targeting the continuing assistant before completing setup.',
      )
  } else if (fixed.enabled)
    throw new Error('Disable the managed fixed initiative cadence for the selected mode.')
}

/** Setup choices are configuration; the narrative and verification evidence live on Board. */
export function residentSetup(
  host: PluginServiceHost,
  save: (resident: Resident) => Promise<Resident>,
  workspaceOccupied: (workspaceId: string) => Promise<boolean>,
) {
  async function home(payload: unknown) {
    const input = object(payload)
    const path = string(input.homeDirectory, 'assistant home folder').trim()
    if (!isAbsolute(path)) throw new Error('Choose an absolute assistant home folder path.')
    if (!host.workspaces) throw new Error('Workspace creation is unavailable.')
    // This is an explicit user-selected home, never an inferred profile/app directory.
    await mkdir(path, { recursive: true })
    const workspace = await host.workspaces.enrol({ path })
    if (await workspaceOccupied(workspace.id))
      throw new Error(
        'That workspace already has a resident. Choose another assistant home or explicitly remove its resident first.',
      )
    return workspace
  }
  async function models() {
    if (!host.setup) throw new Error('Model setup is unavailable.')
    return host.setup.models()
  }
  async function model(payload: unknown): Promise<SetupModel> {
    const selected = decodeSetupModel(object(payload).model)
    const available = (await models()).find(
      (entry) => entry.provider === selected.provider && entry.modelId === selected.modelId,
    )
    if (!available) throw new Error('Choose an available model after setting up model access.')
    if (
      selected.thinkingLevel === undefined ||
      !available.thinkingLevels.includes(selected.thinkingLevel)
    )
      throw new Error('Choose a supported reasoning level before starting the assistant.')
    return selected
  }
  async function family(resident: Resident): Promise<Resident> {
    if (!host.board)
      throw new Error('Board is unavailable. Restore Board before completing assistant setup.')
    const current = await host.board.family(resident.currentConversationId)
    if (!current)
      throw new Error(
        'The assistant’s existing Board family could not be resolved. Its conversations have been preserved; restore the missing family before continuing.',
      )
    const anchor = resident.familyAnchorConversationId ?? current.anchorConversationId
    if (anchor !== current.anchorConversationId)
      throw new Error(
        'The current assistant conversation is bound to a different Board. Restore its continuing family before retrying.',
      )
    await host.board.designateResident({
      anchorConversationId: anchor,
      conversationId: resident.currentConversationId,
    })
    const thread = await host.board.ensureSetupThread({
      conversationId: resident.currentConversationId,
    })
    if (!resident.setup) throw new Error('Choose launch and initiative settings first.')
    if (
      resident.setup.thread &&
      (resident.setup.thread.boardId !== thread.boardId ||
        resident.setup.thread.threadId !== thread.threadId)
    )
      throw new Error(
        'The canonical setup thread changed. Restore the existing setup Board reference before continuing.',
      )
    await host.board.recordSetup({
      conversationId: resident.currentConversationId,
      updateId: `choices:${resident.revision}`,
      body: `Assistant setup choices\nHome workspace: ${resident.homeWorkspaceId}\nLaunch: ${JSON.stringify(resident.setup.launch)}\nInitiative: ${JSON.stringify(resident.setup.initiative)}\nLaunch and initiative remain incomplete until independently established.\nHost launch facts: ${JSON.stringify(await launchFacts())}`,
    })
    return save({
      ...resident,
      familyAnchorConversationId: anchor,
      setup: { ...resident.setup, thread },
    })
  }
  async function inspectInitiative(resident: Resident) {
    if (!resident.homeWorkspaceId) throw new Error('Choose an assistant home first.')
    if (!host.initiativeConfiguration)
      throw new Error('Initiative is unavailable; the selected policy is not established.')
    const actual = await host.initiativeConfiguration.inspect({
      workspaceId: resident.homeWorkspaceId,
    })
    if (!host.fixedInitiative)
      throw new Error('Pulses is unavailable; fixed initiative could not be inspected.')
    const fixed = await host.fixedInitiative.inspect()
    return { actual, fixed }
  }
  async function verifyInitiative(
    resident: Resident,
    inspection: { actual: InitiativeConfiguration; fixed: FixedInitiativeState } | undefined,
  ) {
    if (!resident.setup) throw new Error('Choose initiative settings first.')
    if (!inspection)
      throw new Error('Inspect the current initiative configuration before completing setup.')
    const { actual, fixed } = inspection
    const choice = resident.setup.initiative
    verifyAdaptive(choice, actual)
    verifyFixed(resident, choice, fixed)
    if (!host.board)
      throw new Error('Board is unavailable; actual initiative configuration was not recorded.')
    await host.board.recordSetup({
      conversationId: resident.currentConversationId,
      updateId: `initiative:${resident.revision}`,
      body: `Initiative configured\nSelected: ${JSON.stringify(choice)}\nActual policy: ${JSON.stringify(actual)}\nManaged cadence: ${JSON.stringify(fixed)}`,
    })
    return save({
      ...resident,
      setup: {
        ...resident.setup,
        initiativeStatus: 'complete',
        blocker: resident.setup.launchStatus === 'blocked' ? resident.setup.blocker : null,
      },
      revision: resident.revision + 1,
    })
  }
  async function launchFacts() {
    if (!host.setup) throw new Error('Launch facts are unavailable.')
    return host.setup.launchFacts()
  }
  async function recordLaunch(resident: Resident, payload: Record<string, unknown>) {
    if (!resident.setup) throw new Error('Choose launch settings first.')
    const evidence = string(payload.evidence, 'actual launch verification evidence')
    if (!host.board)
      throw new Error('Board is unavailable; configuration evidence was not recorded.')
    await host.board.recordSetup({
      conversationId: resident.currentConversationId,
      updateId: `launch:${resident.revision}`,
      body: `Launch configuration verified\nSelected: ${JSON.stringify(resident.setup.launch)}\nEvidence: ${evidence}\nFacts: ${JSON.stringify(await launchFacts())}`,
    })
    return save({
      ...resident,
      setup: {
        ...resident.setup,
        launchStatus: 'complete',
        blocker: resident.setup.initiativeStatus === 'blocked' ? resident.setup.blocker : null,
      },
      revision: resident.revision + 1,
    })
  }
  async function recordBlocker(resident: Resident, payload: Record<string, unknown>) {
    if (!resident.setup) throw new Error('Choose setup preferences first.')
    if (payload.part !== 'launch' && payload.part !== 'initiative')
      throw new Error('Choose launch or initiative as the blocked part.')
    const reason = string(payload.reason, 'blocker and required user action')
    if (!host.board) throw new Error('Board is unavailable; the setup blocker was not recorded.')
    await host.board.recordSetup({
      conversationId: resident.currentConversationId,
      updateId: `blocked:${resident.revision}`,
      body: `Setup blocked (${payload.part}): ${reason}`,
    })
    return save({
      ...resident,
      setup: {
        ...resident.setup,
        [payload.part === 'launch' ? 'launchStatus' : 'initiativeStatus']: 'blocked',
        blocker: reason,
      },
      revision: resident.revision + 1,
    })
  }
  async function action(
    resident: Resident,
    payload: unknown,
    inspection?: { actual: InitiativeConfiguration; fixed: FixedInitiativeState },
  ) {
    if (!resident.setup?.thread) throw new Error('Complete the assistant home wizard first.')
    const input = object(payload)
    switch (input.action) {
      case 'inspect':
        return {
          homeWorkspaceId: resident.homeWorkspaceId,
          setup: resident.setup,
          launchFacts: await launchFacts(),
        }
      case 'verify-initiative':
        return (await verifyInitiative(resident, inspection)).setup
      case 'record-launch':
        return (await recordLaunch(resident, input)).setup
      case 'blocked':
        return (await recordBlocker(resident, input)).setup
      default:
        throw new Error('Expected inspect, record-launch, verify-initiative or blocked.')
    }
  }
  return {
    home,
    models,
    model,
    family,
    inspectInitiative,
    launchFacts,
    action,
    choices(payload: unknown) {
      const input = object(payload)
      return { launch: decodeLaunch(input.launch), initiative: decodeInitiative(input.initiative) }
    },
  }
}
