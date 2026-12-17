import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.route('**/api/v1/mind-maps?*', (route) =>
    route.fulfill({ status: 401, json: { message: 'Unauthenticated.' } }),
  )
})

test('routes, direct editor refresh and absent maps have useful states', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/maps')
  await expect(
    page.getByRole('heading', { name: 'Sign in to your maps' }),
  ).toBeVisible()
  await page.getByRole('link', { name: 'Try the local demo' }).click()
  await expect(
    page.getByRole('region', { name: 'Mind map canvas' }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Topic: Your first idea' }),
  ).toBeVisible()
  await page.reload()
  await expect(
    page.getByRole('button', { name: 'Topic: Your first idea' }),
  ).toBeVisible()
  await page.goto('/maps/missing')
  await expect(
    page.getByRole('heading', { name: 'Map unavailable' }),
  ).toBeVisible()
  await page.goto('/unknown')
  await expect(
    page.getByRole('heading', { name: 'This page is off the map.' }),
  ).toBeVisible()
  expect(errors).toEqual([])
})

test('theme changes repaint the shell without changing canvas geometry', async ({
  page,
}) => {
  await page.goto('/maps/demo')
  const node = page.getByRole('button', { name: 'Topic: Your first idea' })
  await expect(node).toBeVisible()
  await page.getByLabel('Canvas help').click()
  await expect(page.getByTestId('preview-menu')).toBeVisible()
  const before = await node.boundingBox()
  expect(before?.width).toBe(220)
  expect(before?.height).toBe(72)
  await expect(page.getByRole('button', { name: 'Zoom in' })).toBeEnabled()
  await page.evaluate(() => {
    document.documentElement.style.setProperty('--nm-surface', '#dae6dc')
    document.documentElement.style.setProperty('--nm-text', '#183321')
    document.documentElement.style.setProperty('--nm-font-ui', 'Georgia, serif')
  })
  await expect(page.locator('.node-card')).toHaveCSS(
    'background-color',
    'rgb(218, 230, 220)',
  )
  await expect(page.getByTestId('preview-menu')).toHaveCSS(
    'background-color',
    'rgb(218, 230, 220)',
  )
  await expect(
    page.getByRole('group', {
      name: 'Canvas tools',
    }),
  ).toHaveCSS('background-color', 'rgb(218, 230, 220)')
  expect(await node.boundingBox()).toEqual(before)

  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport)
    await expect(page.getByTestId('canvas-viewport')).toBeVisible()
    await expect
      .poll(async () => {
        const canvas = await page.getByTestId('canvas-viewport').boundingBox()
        const topic = await node.boundingBox()
        if (!canvas || !topic) return Infinity
        return Math.abs(
          topic.x + topic.width / 2 - (canvas.x + canvas.width / 2),
        )
      })
      .toBeLessThan(1)
    expect(
      await page.evaluate(() => ({
        width: document.documentElement.scrollWidth,
        height: document.documentElement.scrollHeight,
      })),
    ).toEqual(viewport)
    const box = await node.boundingBox()
    expect(box?.width).toBe(220)
    expect(box?.height).toBe(72)
  }
})
