import type { Id } from '../model/types'
import type { InteractionStore } from '../state/createInteractionStore'
const equal = (a: readonly Id[], b: readonly Id[]) =>
  a.length === b.length && a.every((id, index) => id === b[index])
export function publishVisibility(
  store: InteractionStore,
  nodes: readonly Id[],
  edges: readonly Id[],
): void {
  const state = store.getState()
  if (
    !equal(nodes, state.visibleNodeIds) ||
    !equal(edges, state.visibleEdgeIds)
  )
    store.setState({
      visibleNodeIds: equal(nodes, state.visibleNodeIds)
        ? state.visibleNodeIds
        : nodes,
      visibleEdgeIds: equal(edges, state.visibleEdgeIds)
        ? state.visibleEdgeIds
        : edges,
    })
}
