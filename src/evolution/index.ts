/**
 * Evolution evidence contracts.
 *
 * These pure, serializable contracts keep research changes reviewable and
 * reversible without coupling the runtime modules to an experiment backend.
 */

/** A bounded research hypothesis that can be tested in isolation. */
export interface HypothesisCard {
  readonly id: string
  readonly title: string
  readonly statement: string
  readonly sourceUrls: readonly string[]
  readonly owner: string
  readonly createdAt: string
  readonly expiresAt?: string
  readonly risk: 'low' | 'medium' | 'high' | 'critical'
  readonly successMetrics: readonly string[]
  readonly rollbackPlan: string
}

/** One reproducible experiment observation. */
export interface ExperimentRecord {
  readonly id: string
  readonly hypothesisId: string
  readonly startedAt: string
  readonly completedAt?: string
  readonly environment: 'sandbox' | 'shadow' | 'canary'
  readonly baseline: Readonly<Record<string, number>>
  readonly candidate: Readonly<Record<string, number>>
  readonly statisticallySignificant: boolean
  readonly safetyRegression: boolean
  readonly artifactSha256?: string
  readonly notes: string
}

/** Evidence files and hashes attached to a promotion decision. */
export interface EvidenceManifest {
  readonly experimentId: string
  readonly generatedAt: string
  readonly files: readonly {
    readonly path: string
    readonly sha256: string
    readonly bytes: number
  }[]
  readonly reproducibilityCommand: string
}

/** A reversible artifact produced by an isolated evolution run. */
export interface RollbackArtifact {
  readonly id: string
  readonly createdAt: string
  readonly gitRef: string
  readonly commitSha: string
  readonly restoreCommand: string
  readonly expiresAt?: string
}

/** Promotion decision; high-impact changes always require a human approver. */
export interface PromotionDecision {
  readonly experimentId: string
  readonly decision: 'hold' | 'promote' | 'reject'
  readonly decidedAt: string
  readonly approver: string
  readonly rationale: string
  readonly gates: Readonly<{
    statisticallySignificant: boolean
    noSafetyRegression: boolean
    rollbackReady: boolean
    evidenceComplete: boolean
  }>
}

/** Validate the non-negotiable promotion gates. */
export function canPromote(decision: PromotionDecision): boolean {
  const gates = decision.gates
  return decision.decision === 'promote' && gates.statisticallySignificant &&
    gates.noSafetyRegression && gates.rollbackReady && gates.evidenceComplete &&
    decision.approver.trim().length > 0
}

/** Serialize a hypothesis card for an evidence manifest or PR artifact. */
export function serializeHypothesis(card: HypothesisCard): string {
  return JSON.stringify(card, null, 2) + '\n'
}
