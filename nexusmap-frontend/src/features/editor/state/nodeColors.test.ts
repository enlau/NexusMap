import { describe, expect, it, vi } from 'vitest'
import { NODE_COLOR_THEMES } from '../model/nodeColorThemes'
import { colorThemeCommand, createChildCommand } from '../model/commands'
import { createDocumentStore } from './createDocumentStore'
import { demoDocument } from '../fixtures/demoMap'

// W3C relative luminance and contrast; guard both the small caption and body text.
function luminance(hex: string): number {
  const channels = [1, 3, 5].map((index) => {
    const value = Number.parseInt(hex.slice(index, index + 2), 16) / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return channels[0]! * 0.2126 + channels[1]! * 0.7152 + channels[2]! * 0.0722
}

describe('accessible node colors', () => {
  it.each(NODE_COLOR_THEMES)(
    '$label preserves at least 7:1 text contrast',
    (theme) => {
      const light = luminance(theme.background),
        dark = luminance(theme.foreground)
      expect(
        (Math.max(light, dark) + 0.05) / (Math.min(light, dark) + 0.05),
      ).toBeGreaterThanOrEqual(7)
    },
  )
  it('samples a new color once, keeps it on redo, and changes/reset colors without moving nodes', () => {
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.65)
    try {
      const store = createDocumentStore(demoDocument)
      store
        .getState()
        .execute(createChildCommand(store.getState().document, 'root', 'child'))
      const original = store.getState().document.nodesById.child!
      expect(original.colorTheme).toBe('rose-dust')
      store.getState().undo()
      store.getState().redo()
      expect(store.getState().document.nodesById.child).toBe(original)
      expect(random).toHaveBeenCalledTimes(1)
      store
        .getState()
        .execute(
          colorThemeCommand(store.getState().document, 'child', 'soft-mint'),
        )
      const tinted = store.getState().document.nodesById.child!
      expect(tinted.colorTheme).toBe('soft-mint')
      expect(tinted.position).toBe(original.position)
      expect(tinted.size).toBe(original.size)
      store
        .getState()
        .execute(colorThemeCommand(store.getState().document, 'child', null))
      expect(store.getState().document.nodesById.child).not.toHaveProperty(
        'colorTheme',
      )
      store.getState().undo()
      expect(store.getState().document.nodesById.child).toBe(tinted)
      const sequence = store.getState().sequence
      store
        .getState()
        .execute(
          colorThemeCommand(store.getState().document, 'child', 'soft-mint'),
        )
      expect(store.getState().sequence).toBe(sequence)
    } finally {
      random.mockRestore()
    }
  })
})
