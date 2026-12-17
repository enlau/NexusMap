import type { Camera, Point, Size } from '../model/types'
import { GEOMETRY } from './geometryConfig'

export const worldToScreen = (point: Point, camera: Camera): Point => ({
  x: point.x * camera.zoom + camera.pan.x,
  y: point.y * camera.zoom + camera.pan.y,
})
export const screenToWorld = (point: Point, camera: Camera): Point => ({
  x: (point.x - camera.pan.x) / camera.zoom,
  y: (point.y - camera.pan.y) / camera.zoom,
})
export const clientToWorld = (
  point: Point,
  origin: Point,
  camera: Camera,
): Point =>
  screenToWorld({ x: point.x - origin.x, y: point.y - origin.y }, camera)
export const clampZoom = (zoom: number): number =>
  Math.min(
    GEOMETRY.maxZoom,
    Math.max(GEOMETRY.minZoom, Number.isFinite(zoom) ? zoom : 1),
  )
export function zoomAt(camera: Camera, anchor: Point, zoom: number): Camera {
  const world = screenToWorld(anchor, camera)
  const next = clampZoom(zoom)
  return {
    zoom: next,
    pan: { x: anchor.x - world.x * next, y: anchor.y - world.y * next },
  }
}
export function normalizeWheel(
  delta: number,
  mode: number,
  viewportHeight: number,
): number {
  return delta * (mode === 1 ? 16 : mode === 2 ? viewportHeight : 1)
}
export function fitBounds(
  bounds: Readonly<{ x: number; y: number; width: number; height: number }>,
  size: Size,
  padding = 80,
): Camera {
  const zoom = clampZoom(
    Math.min(
      Math.max(1, size.width - padding * 2) / Math.max(1, bounds.width),
      Math.max(1, size.height - padding * 2) / Math.max(1, bounds.height),
      1,
    ),
  )
  return {
    zoom,
    pan: {
      x: size.width / 2 - (bounds.x + bounds.width / 2) * zoom,
      y: size.height / 2 - (bounds.y + bounds.height / 2) * zoom,
    },
  }
}
