import type { PulseAdmission } from '@howaboua/pi-durable-pulses'

type ManualIdentity = { bindingKey: string; pulseId: string; requestId: string }

/** Invocation-scoped authority only; native tasks and receipts remain the acceptance record. */
export function createManualAdmission<Authority>() {
  let pending: Promise<unknown> = Promise.resolve()
  let active: { request: ManualIdentity; authority: Authority } | undefined
  return {
    prepare(
      bindingKey: string,
      pulseId: string,
      trigger: PulseAdmission['trigger'],
    ): Authority | undefined {
      if (
        trigger !== 'manual' ||
        active?.request.bindingKey !== bindingKey ||
        active.request.pulseId !== pulseId
      )
        return undefined
      return active.authority
    },
    authority(admission: PulseAdmission): Authority | undefined {
      if (
        admission.trigger !== 'manual' ||
        admission.binding.key !== active?.request.bindingKey ||
        admission.definition.id !== active.request.pulseId ||
        admission.requestId !== `manual:${active.request.requestId}`
      )
        return undefined
      return active.authority
    },
    run<Result>(
      request: ManualIdentity,
      authority: Authority,
      dispatch: () => Promise<Result>,
    ): Promise<Result> {
      // Serialise only manual admission, never the execution or settlement of admitted work.
      const result = pending.then(async () => {
        active = { request, authority }
        try {
          return await dispatch()
        } finally {
          active = undefined
        }
      })
      pending = result.then(
        () => undefined,
        () => undefined,
      )
      return result
    },
  }
}
