/**
 * Evidence graph primitives.  A graph makes the provenance from intent to
 * rollback explicit instead of trusting a model-generated summary.
 */

export type EvidenceNodeType = 'intent' | 'tool_call' | 'observation' | 'state_diff' | 'policy' | 'approval' | 'artifact' | 'rollback'
export type EvidenceRelation = 'supports' | 'causes' | 'contradicts' | 'supersedes'

export interface EvidenceNode {
  readonly id: string
  readonly type: EvidenceNodeType
  readonly contentHash: string
  readonly source: string
  readonly observedAt: string
}

export interface EvidenceEdge {
  readonly from: string
  readonly to: string
  readonly relation: EvidenceRelation
}

export interface EvidenceGraph {
  readonly nodes: readonly EvidenceNode[]
  readonly edges: readonly EvidenceEdge[]
}

export interface EvidenceGraphValidation {
  readonly complete: boolean
  readonly missingTypes: readonly EvidenceNodeType[]
  readonly brokenLinks: readonly string[]
  readonly nodeIds: readonly string[]
}

export function createEvidenceGraph(): EvidenceGraph {
  return { nodes: [], edges: [] }
}

export function addEvidenceNode(graph: EvidenceGraph, node: EvidenceNode): EvidenceGraph {
  if (graph.nodes.some((existing) => existing.id === node.id)) return graph
  return { ...graph, nodes: [...graph.nodes, node] }
}

export function linkEvidence(graph: EvidenceGraph, edge: EvidenceEdge): EvidenceGraph {
  const known = graph.nodes.some((node) => node.id === edge.from) && graph.nodes.some((node) => node.id === edge.to)
  if (!known || graph.edges.some((existing) => existing.from === edge.from && existing.to === edge.to && existing.relation === edge.relation)) {
    return graph
  }
  return { ...graph, edges: [...graph.edges, edge] }
}

function hasReachablePath(graph: EvidenceGraph, fromType: EvidenceNodeType, toType: EvidenceNodeType): boolean {
  const starts = graph.nodes.filter((node) => node.type === fromType).map((node) => node.id)
  const targets = new Set(graph.nodes.filter((node) => node.type === toType).map((node) => node.id))
  const visited = new Set<string>()
  const pending = [...starts]
  while (pending.length > 0) {
    const current = pending.pop() as string
    if (targets.has(current)) return true
    if (visited.has(current)) continue
    visited.add(current)
    for (const edge of graph.edges) {
      if (edge.from === current && edge.relation !== 'contradicts' && !visited.has(edge.to)) pending.push(edge.to)
    }
  }
  return false
}

/**
 * Validate the minimum provenance chain.  Artifact and rollback nodes are
 * required by default because a promotion must be reversible and auditable.
 */
export function validateEvidenceGraph(
  graph: EvidenceGraph,
  options: { readonly requireApproval?: boolean; readonly requireArtifact?: boolean; readonly requireRollback?: boolean } = {},
): EvidenceGraphValidation {
  const required: EvidenceNodeType[] = ['intent', 'tool_call', 'state_diff', 'policy']
  if (options.requireApproval !== false) required.push('approval')
  if (options.requireArtifact !== false) required.push('artifact')
  if (options.requireRollback !== false) required.push('rollback')
  const missingTypes = required.filter((type) => !graph.nodes.some((node) => node.type === type))
  const chain: Array<[EvidenceNodeType, EvidenceNodeType]> = [
    ['intent', 'tool_call'],
    ['tool_call', 'state_diff'],
    ['state_diff', 'policy'],
  ]
  if (options.requireApproval !== false) chain.push(['policy', 'approval'])
  if (options.requireArtifact !== false) chain.push(['policy', 'artifact'])
  if (options.requireRollback !== false) chain.push(['artifact', 'rollback'])
  const brokenLinks = chain
    .filter(([from, to]) => !hasReachablePath(graph, from, to))
    .map(([from, to]) => `${from}->${to}`)
  return {
    complete: missingTypes.length === 0 && brokenLinks.length === 0,
    missingTypes,
    brokenLinks,
    nodeIds: graph.nodes.map((node) => node.id),
  }
}

