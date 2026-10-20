import type {
  SettledSubmissionRecord,
  SubmissionRecord,
  TaskId,
  Tx,
  UserInput,
} from '@earendil-works/pi-durable'
import * as Schema from 'effect/Schema'

/** Data only. The host derives this at the transport boundary, never from message arguments. */
export const InputOriginSchema = Schema.Union([
  Schema.Struct({ kind: Schema.Literal('human-composer') }),
  Schema.Struct({
    kind: Schema.Literal('human-action'),
    action: Schema.Literals(['assistant-setup', 'component-request']),
  }),
  Schema.Struct({
    kind: Schema.Literal('agent'),
    conversationId: Schema.String.check(Schema.isMinLength(1)),
    taskId: Schema.optionalKey(Schema.String.check(Schema.isMinLength(1))),
  }),
  Schema.Struct({ kind: Schema.Literal('mcp') }),
  Schema.Struct({
    kind: Schema.Literal('scheduled'),
    source: Schema.String.check(Schema.isMinLength(1)),
  }),
])
export type InputOrigin = typeof InputOriginSchema.Type

/** Producer-owned meaning, independent of the trusted trigger and model message role. */
export const InputSemanticsSchema = Schema.Struct({
  kind: Schema.Literals(['conversation', 'operational']),
  label: Schema.optionalKey(Schema.String.check(Schema.isMinLength(1))),
})
export type InputSemantics = typeof InputSemanticsSchema.Type

export type InputAdmission = {
  readonly source: string
  readonly scopeId: string
  readonly occurrenceId: string
  readonly conversationId: string
  readonly kind: 'generic' | 'explicit' | 'reminder'
  readonly origin?: Extract<InputOrigin, { kind: 'agent' | 'mcp' | 'scheduled' }>
}
export type InputAdmissionDecision =
  | { readonly status: 'accepted' }
  | { readonly status: 'blocked'; readonly reason: string; readonly retryAt?: number }

export type InputPolicyRequest = Omit<InputAdmission, 'origin'> & {
  readonly origin: InputOrigin
  readonly now: number
  readonly residentBusy: boolean
  readonly explicitReady: boolean
}

/** Initiative owns policy. These hooks run on the Session line; read through tx, never Harness. */
export type InputAdmissionPolicy = {
  evaluate: (tx: Tx, request: InputPolicyRequest) => Promise<InputAdmissionDecision>
  accepted: (tx: Tx, request: InputPolicyRequest & { readonly taskId: TaskId }) => Promise<void>
  humanPrompt: (
    tx: Tx,
    prompt: { readonly conversationId: string; readonly at: number },
  ) => Promise<void>
}

/** A native accepted task, not an input receipt. Sources persist this with their own outcome state. */
export type AcceptedWork = {
  readonly taskId: string
  readonly conversationId: string
}

/** Process-local host grant. Serialised or fabricated lookalikes confer no authority. */
export type InputTaskAuthorization = { readonly kind: 'host-input-task-authorization' }

export type InputDeliveryRequest = {
  readonly source: string
  readonly conversationId: string
  readonly requestId: string
  readonly content: UserInput
  readonly semantics?: InputSemantics
  readonly acceptedWork: AcceptedWork
  readonly mode: 'continuation' | 'passive'
  readonly whenBusy?: 'steer' | 'followUp' | 'reject'
  readonly signal?: AbortSignal
}

/** Thin native delivery boundary. Sources own occurrences, deadlines, cursors and reconciliation. */
export type InputDelivery = {
  /** Reconcile source-owned due work after a restriction changes; never call on the Session line. */
  reconcileSources: () => Promise<void>
  /**
   * Call inside the SAME commit that creates the native task. A blocked result MUST roll back that
   * entire commit. No table reads after createTask: the policy and readiness hooks read docs only.
   * Acceptance is the native task responsibility; an input receipt does not exist until delivery.
   */
  acceptTask: (
    tx: Tx,
    request: InputAdmission & { readonly taskId: TaskId },
    authorization?: InputTaskAuthorization,
  ) => Promise<InputAdmissionDecision>
  /** Passive feature-state transitions obey restrictions, but earn no proactive execution credit. */
  admitPassive: (tx: Tx, request: InputAdmission) => Promise<InputAdmissionDecision>
  /** Host validates the actual native tool/run ownership before retaining accepted-work lineage. */
  captureAcceptedWork: (caller: {
    readonly conversationId: string
    readonly taskId: string
  }) => Promise<AcceptedWork>
  /** Call the supplied authorizer after source receipt rejoin and before native table writes. */
  withTaskAuthorization: <T>(
    caller: {
      readonly conversationId: string
      readonly taskId: string
      readonly signal?: AbortSignal
    },
    operation: (authorize: () => Promise<InputTaskAuthorization>) => Promise<T>,
  ) => Promise<T>
  /** Acquire the actual native receipt without holding a source activation/retirement lease until its answer. */
  submit: (request: InputDeliveryRequest) => Promise<SubmissionRecord>
  /** Rejoin the native request receipt BEFORE checking lineage, policy or current source availability. */
  deliver: (request: InputDeliveryRequest) => Promise<SettledSubmissionRecord>
  /** Admit a fresh source occurrence as one native delivery task, atomically with policy and credit. */
  start: (
    request: InputAdmission & {
      readonly content: UserInput
      readonly semantics?: InputSemantics
      readonly whenBusy?: 'steer' | 'followUp' | 'reject'
    },
  ) => Promise<
    | { readonly status: 'accepted'; readonly acceptedWork: AcceptedWork }
    | Extract<InputAdmissionDecision, { status: 'blocked' }>
  >
}

/** Due explicit work takes precedence over generic wakes; observers own no timers or occurrence ledger. */
export type InputDeliverySource = {
  explicitReady: (tx: Tx, scopeId: string, now: number) => Promise<boolean>
  reconcile?: () => Promise<void>
}
