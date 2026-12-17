import type { MapNode, Point } from '../model/types'
import type { Rect } from './bounds'
export type CubicPath = Readonly<{
  start: Point
  control1: Point
  control2: Point
  end: Point
  d: string
  bounds: Rect
}>
/** Control-point hull is conservative: no curve can escape these bounds. */
export function cubicPath(
  source: MapNode,
  target: MapNode,
  sourcePosition = source.position,
  targetPosition = target.position,
): CubicPath {
  const forward =
    targetPosition.x + target.size.width / 2 >=
    sourcePosition.x + source.size.width / 2
  const sign = forward ? 1 : -1
  const start = {
    x: sourcePosition.x + (forward ? source.size.width : 0),
    y: sourcePosition.y + source.size.height / 2,
  }
  const end = {
    x: targetPosition.x + (forward ? 0 : target.size.width),
    y: targetPosition.y + target.size.height / 2,
  }
  const reach = Math.max(48, Math.abs(end.x - start.x) / 2)
  const control1 = { x: start.x + sign * reach, y: start.y }
  const control2 = { x: end.x - sign * reach, y: end.y }
  const points = [start, control1, control2, end]
  const x = Math.min(...points.map((p) => p.x)),
    y = Math.min(...points.map((p) => p.y))
  return {
    start,
    control1,
    control2,
    end,
    d: `M ${start.x} ${start.y} C ${control1.x} ${control1.y}, ${control2.x} ${control2.y}, ${end.x} ${end.y}`,
    bounds: {
      x,
      y,
      width: Math.max(...points.map((p) => p.x)) - x,
      height: Math.max(...points.map((p) => p.y)) - y,
    },
  }
}
