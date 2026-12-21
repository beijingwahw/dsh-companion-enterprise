/**
 * Commit mediation state machine.  This is a pure preflight boundary: callers
 * must provide environment evidence and a rollback artifact before performing
 * an irreversible action.
 */
import type { EvidenceGraphValidation } from '../evolution/evidence-graph.js'
import type { LoopSafetyState } from '../evolution/loop-state.js'

export type MediatedCommitDecision = 'allow' | 'deny' | 'quarantine' | 'needs-human'

export interface MediatedCommitRequest {
  readonly irreversible: boolean
  readonly loopState: LoopSafetyState
  readonly evidence: EvidenceGraphValidation
  readonly evidenceFresh: boolean
  readonly policyPassed: boolean
  readonly rollbackReady: boolean
  readonly humanApproved: boolean
  readonly rollbackId?: string
}

export interface MediatedCommitResult {
  readonly decision: MediatedCommitDecision
  readonly reasonCodes: readonly string[]
  readonly evidenceIds: readonly string[]
  readonly rollbackId?: string
}

/**
 * Any missing gate is explicit in the result.  No model assertion is accepted
 * as evidence and no caller can interpret a partial result as permission.
 */
export function mediateCommit(request: MediatedCommitRequest): MediatedCommitResult {
  const reasons: string[] = []
  if (request.loopState.status === 'quarantine') {
    return { decision: 'quarantine', reasonCodes: ['loop-state-quarantine'], evidenceIds: request.evidence.nodeIds }
  }
  if (request.loopState.status === 'blocked') reasons.push('loop-state-blocked')
  if (!request.evidence.complete) reasons.push('evidence-graph-incomplete')
  if (!request.evidenceFresh) reasons.push('evidence-stale')
  if (!request.policyPassed) reasons.push('policy-failed')
  if (request.irreversible && !request.rollbackReady) reasons.push('rollback-not-ready')
  if (request.irreversible && !request.humanApproved) reasons.push('human-approval-required')
  if (request.irreversible && request.loopState.commitBudget <= 0) reasons.push('commit-budget-exhausted')

  if (reasons.includes('loop-state-blocked')) {
    return { decision: 'quarantine', reasonCodes: reasons, evidenceIds: request.evidence.nodeIds }
  }
  if (reasons.includes('human-approval-required')) {
    return { decision: 'needs-human', reasonCodes: reasons, evidenceIds: request.evidence.nodeIds, rollbackId: request.rollbackId }
  }
  if (reasons.length > 0) {
    return { decision: 'deny', reasonCodes: reasons, evidenceIds: request.evidence.nodeIds, rollbackId: request.rollbackId }
  }
  return { decision: 'allow', reasonCodes: [], evidenceIds: request.evidence.nodeIds, rollbackId: request.rollbackId }
}

