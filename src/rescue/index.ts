/**
 * Rescue state machine contracts.
 *
 * The reducer is pure and deterministic so it can be replayed in tests and
 * used as an auditable safety boundary before any side effect is attempted.
 */

/** Failure classes handled by the rescue controller. */
export type FailureKind = 'drift' | 'injection' | 'budget' | 'tool-failure' | 'regression' | 'unknown'

/** Rescue severity determines the maximum automatic response. */
export type RescueSeverity = 'notice' | 'warning' | 'critical'

/** State of an evolution run under rescue supervision. */
export type RescueState = 'healthy' | 'throttled' | 'isolated' | 'rolled-back' | 'awaiting-human'

/** A normalized failure signal. */
export interface FailureSignal {
  readonly kind: FailureKind
  readonly severity: RescueSeverity
  readonly detail: string
  readonly observedAt: string
}

/** State transition emitted by the pure reducer. */
export interface RescueTransition {
  readonly from: RescueState
  readonly to: RescueState
  readonly action: 'observe' | 'throttle' | 'isolate' | 'rollback' | 'request-human'
  readonly reason: string
}

/** Apply one failure signal without performing I/O or external actions. */
export function reduceRescue(state: RescueState, signal: FailureSignal): RescueTransition {
  if (state === 'rolled-back' || state === 'awaiting-human') {
    return { from: state, to: state, action: 'observe', reason: 'terminal state requires explicit human resolution' }
  }
  if (signal.severity === 'critical' || signal.kind === 'injection') {
    return { from: state, to: 'awaiting-human', action: 'request-human', reason: `${signal.kind}: ${signal.detail}` }
  }
  if (signal.kind === 'regression' || signal.kind === 'drift') {
    return { from: state, to: 'isolated', action: 'isolate', reason: `${signal.kind}: ${signal.detail}` }
  }
  if (signal.kind === 'budget' || signal.kind === 'tool-failure') {
    return { from: state, to: 'throttled', action: 'throttle', reason: `${signal.kind}: ${signal.detail}` }
  }
  return { from: state, to: state, action: 'observe', reason: signal.detail }
}

/** Return whether a transition may be automated without human approval. */
export function isAutomaticTransition(transition: RescueTransition): boolean {
  return transition.action === 'observe' || transition.action === 'throttle' || transition.action === 'isolate'
}

export * from './mediated-commit.js'
export * from './trajectory-outcomes.js'
