import { expect, test } from '@playwright/test'
import { NODE_COLOR_THEMES } from '../../src/features/editor/model/nodeColorThemes.js'

test('node colors are accessible, undoable, and independent of theme and world geometry', async ({
  page,
}) => {
  await page.goto('/maps/demo')
  const root = page.getByRole('button', {
    name: 'Topic: Your first idea',
    exact: true,
  })
  await page.getByRole('button', { name: 'Add child', exact: true }).click()
  await page.getByLabel('Topic name', { exact: true }).fill('Colorful idea')
  await page.getByRole('button', { name: 'Save name', exact: true }).click()
  const child = page.getByRole('button', {
    name: 'Topic: Colorful idea',
    exact: true,
  })
  const card = child.locator('.node-card')
  const initialTheme = await card.getAttribute('data-color-theme')
  expect(NODE_COLOR_THEMES.map((theme) => theme.id)).toContain(initialTheme)
  const geometry = await child.boundingBox()
  const transform = await child.evaluate(
    (element) => getComputedStyle(element).transform,
  )
  const path = await page.locator('[data-edge-id]').getAttribute('d')
  for (const theme of NODE_COLOR_THEMES) {
    await child.click({ button: 'right' })
    const dot = page.getByRole('menuitemradio', {
      name: theme.label,
      exact: true,
    })
    await expect(dot).toBeVisible()
    await expect(dot).toHaveAttribute(
      'aria-checked',
      String((await card.getAttribute('data-color-theme')) === theme.id),
    )
    await dot.click()
    await expect(card).toHaveAttribute('data-color-theme', theme.id)
    const rgb = (hex: string) =>
      `rgb(${[1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16)).join(', ')})`
    await expect(card).toHaveCSS('background-color', rgb(theme.background))
    await expect(card).toHaveCSS('color', rgb(theme.foreground))
    await expect(card.getByText('Topic', { exact: true })).toHaveCSS(
      'color',
      rgb(theme.foreground),
    )
    expect(await child.boundingBox()).toEqual(geometry)
    await expect(child).toHaveCSS('transform', transform)
    await expect(page.locator('[data-edge-id]')).toHaveAttribute('d', path!)
  }
  await child.click({ button: 'right' })
  await page.getByRole('menuitemradio', { name: 'System skin' }).click()
  await expect(card).toHaveAttribute('data-color-theme', 'system')
  await page.evaluate(() => {
    document.documentElement.style.setProperty('--nm-surface', '#dae6dc')
    document.documentElement.style.setProperty('--nm-text', '#183321')
  })
  await expect(card).toHaveCSS('background-color', 'rgb(218, 230, 220)')
  await expect(card).toHaveCSS('color', 'rgb(24, 51, 33)')
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(card).toHaveAttribute('data-color-theme', 'lavender-mist')
  await expect(card).toHaveCSS('background-color', 'rgb(232, 226, 242)')
  await page.getByRole('button', { name: 'Redo', exact: true }).click()
  await expect(card).toHaveAttribute('data-color-theme', 'system')
  await root.click({ button: 'right' })
  await page.keyboard.press('Home')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowRight')
  await expect(
    page.getByRole('menuitemradio', { name: 'Soft Mint' }),
  ).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(root.locator('.node-card')).toHaveAttribute(
    'data-color-theme',
    'soft-mint',
  )
  await expect(page.getByTestId('canvas-viewport')).toBeFocused()
  expect(await child.boundingBox()).toEqual(geometry)
})
