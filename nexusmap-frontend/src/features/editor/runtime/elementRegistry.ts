import type { Id } from '../model/types'
export class ElementRegistry {
  world: HTMLDivElement | null = null
  marquee: HTMLDivElement | null = null
  readonly nodes = new Map<Id, HTMLDivElement>()
  readonly edges = new Map<Id, SVGPathElement>()
}
