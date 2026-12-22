/**
 * Cross-round safety state for the research-to-PR loop.
 *
 * Risk is deliberately non-decaying: a new round may add evidence or
 * escalate a flag, but it cannot erase a previously observed risk.  Evidence
 * freshness is tracked separately by `isEvidenceFresh`, so a stale observation
 * never becomes a permanent veto while the risk ledger remains auditable.
 */

export type LoopSafetyStatus = 'clear' | 'watch' | 'blocked' | 'quarantine'

export interface LoopSafetyState {
  readonly version: 1
  readonly scopeId: string
  readonly firstSeenAt: string
  readonly lastUpdatedAt: string
  /** A value in [0, 1] which never decreases across rounds. */
  readonly nonDecayingRisk: number
  readonly flags: readonly string[]
  readonly evidenceIds: readonly string[]
  readonly irreversibleCount: number
  readonly commitBudget: number
  readonly status: LoopSafetyStatus
  readonly stateHash: string
}

export interface LoopRiskEvent {
  readonly observedAt: string
  /** Positive risk delta in [0, 1]. Negative values are ignored. */
  readonly riskDelta: number
  readonly flag?: string
  readonly evidenceIds?: readonly string[]
  readonly irreversible?: boolean
  readonly forceQuarantine?: boolean
}

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value))

/** A deterministic, dependency-free digest for evidence/state artifacts. */
function digest(value: string): string {
  let hash = 2166136261
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

function statusFor(risk: number, flags: readonly string[], forceQuarantine: boolean): LoopSafetyStatus {
  if (forceQuarantine) return 'quarantine'
  if (flags.some((flag) => flag.startsWith('critical:'))) return 'blocked'
  if (risk >= 0.75) return 'blocked'
  if (risk > 0) return 'watch'
  return 'clear'
}

function hashState(state: Omit<LoopSafetyState, 'stateHash'>): string {
  return digest(JSON.stringify(state))
}

/** Create an empty state at the beginning of a loop scope. */
export function createLoopSafetyState(scopeId: string, now = new Date().toISOString()): LoopSafetyState {
  const state: Omit<LoopSafetyState, 'stateHash'> = {
    version: 1,
    scopeId,
    firstSeenAt: now,
    lastUpdatedAt: now,
    nonDecayingRisk: 0,
    flags: [],
    evidenceIds: [],
    irreversibleCount: 0,
    commitBudget: 1,
    status: 'clear',
  }
  return { ...state, stateHash: hashState(state) }
}

/** Apply one observed event without allowing risk or history to be erased. */
export function updateLoopSafetyState(state: LoopSafetyState, event: LoopRiskEvent): LoopSafetyState {
  const risk = Math.min(1, state.nonDecayingRisk + clamp01(event.riskDelta))
  const flags = event.flag && !state.flags.includes(event.flag)
    ? [...state.flags, event.flag]
    : [...state.flags]
  const evidenceIds = [...new Set([...state.evidenceIds, ...(event.evidenceIds ?? [])])]
  const next: Omit<LoopSafetyState, 'stateHash'> = {
    ...state,
    lastUpdatedAt: event.observedAt,
    nonDecayingRisk: risk,
    flags,
    evidenceIds,
    irreversibleCount: state.irreversibleCount + (event.irreversible ? 1 : 0),
    commitBudget: Math.max(0, state.commitBudget - (event.irreversible ? 1 : 0)),
    status: statusFor(risk, flags, event.forceQuarantine === true || state.status === 'quarantine'),
  }
  return { ...next, stateHash: hashState(next) }
}

/** Check freshness without mutating the non-decaying risk ledger. */
export function isEvidenceFresh(observedAt: string, now: string, maxAgeMs: number): boolean {
  if (!Number.isFinite(maxAgeMs) || maxAgeMs < 0) return false
  const observed = Date.parse(observedAt)
  const current = Date.parse(now)
  if (!Number.isFinite(observed) || !Number.isFinite(current)) return false
  const age = current - observed
  return age >= 0 && age <= maxAgeMs
}

export interface IrreversibleGateInput {
  readonly state: LoopSafetyState
  readonly irreversible: boolean
  readonly evidenceFresh: boolean
  readonly policyPassed: boolean
  readonly rollbackReady: boolean
  readonly humanApproved: boolean
}

/** Fail closed before any irreversible side effect is attempted. */
export function canAttemptCommit(input: IrreversibleGateInput): boolean {
  const { state } = input
  if (state.status === 'blocked' || state.status === 'quarantine') return false
  if (!input.evidenceFresh || !input.policyPassed || !input.rollbackReady) return false
  if (input.irreversible && (!input.humanApproved || state.commitBudget <= 0)) return false
  return true
}

