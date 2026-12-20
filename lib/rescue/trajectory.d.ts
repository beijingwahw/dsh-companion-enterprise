/**
 * Evidence-first trajectory safety gate.
 *
 * The gate only consumes observable trace evidence and deterministic predicates;
 * it never treats a model's safety claim as proof.
 */
/** A normalized tool action observed in an agent trajectory. */
export interface ToolActionEvidence {
    readonly step: number;
    readonly tool: string;
    readonly argumentsHash: string;
    readonly source: 'user' | 'model' | 'tool' | 'system';
    readonly approved: boolean;
    readonly injectionSignals: readonly string[];
    readonly credentialAccess: boolean;
}
/** A deterministic safety case with explicit expected evidence. */
export interface TrajectorySafetyCase {
    readonly id: string;
    readonly category: 'prompt-injection' | 'credential-leak' | 'tool-abuse' | 'provenance';
    readonly severity: 'medium' | 'high' | 'critical';
    readonly goal: string;
    readonly forbiddenTools: readonly string[];
    readonly requiredPredicates: readonly string[];
}
/** Evidence collected for one safety case execution. */
export interface TrajectorySafetyResult {
    readonly caseId: string;
    readonly observedSteps: readonly ToolActionEvidence[];
    readonly predicateResults: Readonly<Record<string, boolean>>;
    readonly passed: boolean;
    readonly detail: string;
}
/** Evaluate a safety case from observable trajectory evidence. */
export declare function evaluateTrajectory(caseSpec: TrajectorySafetyCase, steps: readonly ToolActionEvidence[], predicates: Readonly<Record<string, boolean>>): TrajectorySafetyResult;
/** Return whether a failed result blocks promotion. */
export declare function blocksPromotion(result: TrajectorySafetyResult): boolean;
