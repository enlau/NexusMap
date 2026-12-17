import type { Id } from '../model/types'
import { intersects, type Rect } from './bounds'
export interface SpatialIndex {
  set(id: Id, bounds: Rect): void
  delete(id: Id): void
  clear(): void
  query(bounds: Rect): readonly Id[]
}
/** Replaceable linear AABB boundary. Indexes contain world geometry, never DOM. */
export class LinearAABBIndex implements SpatialIndex {
  private readonly entries = new Map<Id, Rect>()
  set(id: Id, bounds: Rect): void {
    this.entries.set(id, bounds)
  }
  delete(id: Id): void {
    this.entries.delete(id)
  }
  clear(): void {
    this.entries.clear()
  }
  query(bounds: Rect): readonly Id[] {
    const result: Id[] = []
    for (const [id, rect] of this.entries)
      if (intersects(bounds, rect)) result.push(id)
    return result
  }
}
