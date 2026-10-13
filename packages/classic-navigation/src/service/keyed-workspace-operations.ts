import { AsyncLocalStorage } from 'node:async_hooks'
import * as Effect from 'effect/Effect'
import * as Exit from 'effect/Exit'
import * as Fiber from 'effect/Fiber'
import * as FiberSet from 'effect/FiberSet'
import * as RcMap from 'effect/RcMap'
import * as Scope from 'effect/Scope'
import * as Semaphore from 'effect/Semaphore'

type WorkspaceOperation = 'root-git'

function makeKeyedWorkspaceOperations() {
  return Effect.gen(function* () {
    const locks = yield* RcMap.make({ lookup: (_key: string) => Semaphore.make(1) })
    const tasks = yield* FiberSet.make<Exit.Exit<unknown, unknown>, never>()
    const run = yield* FiberSet.runtime(tasks)<never>()
    let closed = false
    yield* Effect.addFinalizer(() =>
      Effect.gen(function* () {
        closed = true
        yield* FiberSet.awaitEmpty(tasks)
      }),
    )

    return <A>(operation: WorkspaceOperation, key: string, evaluate: () => Promise<A>) => {
      if (closed) return Promise.reject(new Error('Workspace operations are closed.'))
      const task = run(
        Effect.scoped(
          Effect.gen(function* () {
            const lock = yield* RcMap.get(locks, `${operation}\0${key}`)
            return yield* lock.withPermit(
              Effect.tryPromise({ try: evaluate, catch: (error) => error }),
            )
          }),
        ).pipe(Effect.exit, Effect.uninterruptible),
      )
      return Effect.runPromise(Fiber.join(task).pipe(Effect.flatten))
    }
  })
}

type Operations = {
  run: <A>(operation: WorkspaceOperation, key: string, evaluate: () => Promise<A>) => Promise<A>
  within: <A>(evaluate: () => Promise<A>) => Promise<A>
  dispose: () => Promise<void>
}
const activeOperations = new AsyncLocalStorage<Operations>()

export function createWorkspaceOperations(): Operations {
  const scope = Scope.makeUnsafe()
  const run = Effect.runSync(Scope.provide(makeKeyedWorkspaceOperations(), scope))
  const operations: Operations = {
    run,
    within: (evaluate) => activeOperations.run(operations, evaluate),
    dispose: () => Effect.runPromise(Scope.close(scope, Exit.void)),
  }
  return operations
}

export function runKeyedWorkspaceOperation<A>(
  operation: WorkspaceOperation,
  key: string,
  evaluate: () => Promise<A>,
) {
  const operations = activeOperations.getStore()
  if (!operations) throw new Error('Sidebar repository mutation requires its managed service.')
  return operations.run(operation, key, evaluate)
}
