import type { Camera, MapNode, Point, Size } from '../model/types'
export type Rect = Readonly<Point & Size>
export const intersects = (a: Rect, b: Rect): boolean =>
  a.x <= b.x + b.width &&
  a.x + a.width >= b.x &&
  a.y <= b.y + b.height &&
  a.y + a.height >= b.y
export const nodeBounds = (
  node: MapNode,
  position: Point = node.position,
): Rect => ({ ...position, ...node.size })
export const rectFromPoints = (a: Point, b: Point): Rect => ({
  x: Math.min(a.x, b.x),
  y: Math.min(a.y, b.y),
  width: Math.abs(a.x - b.x),
  height: Math.abs(a.y - b.y),
})
export function enclosingRect(rects: readonly Rect[]): Rect {
  if (!rects.length) return { x: 0, y: 0, width: 220, height: 72 }
  const x = Math.min(...rects.map((r) => r.x)),
    y = Math.min(...rects.map((r) => r.y))
  return {
    x,
    y,
    width: Math.max(...rects.map((r) => r.x + r.width)) - x,
    height: Math.max(...rects.map((r) => r.y + r.height)) - y,
  }
}
export function viewportBounds(camera: Camera, size: Size, overscan = 0): Rect {
  return {
    x: (-camera.pan.x - overscan) / camera.zoom,
    y: (-camera.pan.y - overscan) / camera.zoom,
    width: (size.width + overscan * 2) / camera.zoom,
    height: (size.height + overscan * 2) / camera.zoom,
  }
}
