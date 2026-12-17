import { describe, expect, it } from 'vitest'
import {
  clientToWorld,
  screenToWorld,
  worldToScreen,
  zoomAt,
} from './coordinates'
import { cubicPath } from './edges'
import { intersects, viewportBounds } from './bounds'
import { LinearAABBIndex } from './spatialIndex'
import type { MapNode } from '../model/types'

describe('pure canvas geometry', () => {
  it('round-trips negative pan and min/max zoom with a client origin', () => {
    for (const zoom of [0.1, 0.5, 1, 2, 4]) {
      const camera = { zoom, pan: { x: -350, y: 125 } },
        world = { x: -123.5, y: 900.25 }
      const screen = worldToScreen(world, camera),
        result = screenToWorld(screen, camera)
      expect(result.x).toBeCloseTo(world.x, 8)
      expect(result.y).toBeCloseTo(world.y, 8)
      const fromClient = clientToWorld(
        { x: screen.x + 10, y: screen.y + 72 },
        { x: 10, y: 72 },
        camera,
      )
      expect(fromClient.x).toBeCloseTo(result.x, 8)
      expect(fromClient.y).toBeCloseTo(result.y, 8)
    }
  })
  it('preserves an off-center pointer anchor while clamping zoom', () => {
    const camera = { pan: { x: -80, y: 300 }, zoom: 0.8 },
      pointer = { x: 231, y: 99 }
    const world = screenToWorld(pointer, camera),
      result = zoomAt(camera, pointer, 10)
    expect(result.zoom).toBe(4)
    expect(worldToScreen(world, result)).toEqual(pointer)
    expect(
      screenToWorld({ x: 100, y: 0 }, { pan: { x: 0, y: 0 }, zoom: 2 }).x,
    ).toBe(50)
  })
  it('bounds every cubic sample, including reversed endpoints', () => {
    const node = (id: string, x: number, y: number): MapNode => ({
      id,
      label: id,
      position: { x, y },
      size: { width: 220, height: 72 },
      kind: 'topic',
    })
    for (const direction of [-1, 1]) {
      const path = cubicPath(
        node('a', 0, 300),
        node('b', direction * 1000, -200),
      )
      for (let index = 0; index <= 100; index++) {
        const t = index / 100,
          k = 1 - t
        const x =
          k ** 3 * path.start.x +
          3 * k ** 2 * t * path.control1.x +
          3 * k * t ** 2 * path.control2.x +
          t ** 3 * path.end.x
        const y =
          k ** 3 * path.start.y +
          3 * k ** 2 * t * path.control1.y +
          3 * k * t ** 2 * path.control2.y +
          t ** 3 * path.end.y
        expect(intersects(path.bounds, { x, y, width: 0, height: 0 })).toBe(
          true,
        )
      }
    }
  })
  it('queries overlapping rectangles and independent crossing-edge bounds', () => {
    const index = new LinearAABBIndex()
    index.set('left', { x: -2000, y: 0, width: 220, height: 72 })
    index.set('right', { x: 2000, y: 0, width: 220, height: 72 })
    const viewport = viewportBounds(
      { pan: { x: 0, y: 0 }, zoom: 1 },
      { width: 1000, height: 700 },
    )
    expect(index.query(viewport)).toEqual([])
    index.set('crossing', { x: -1780, y: 36, width: 3780, height: 0 })
    expect(index.query(viewport)).toEqual(['crossing'])
    index.set('overlap', { x: 999, y: 699, width: 220, height: 72 })
    expect(index.query(viewport)).toContain('overlap')
    index.delete('crossing')
    expect(index.query(viewport)).not.toContain('crossing')
  })
})
