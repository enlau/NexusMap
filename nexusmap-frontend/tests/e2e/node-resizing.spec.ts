import { expect, test } from '@playwright/test'

const paragraph =
  'Capture the full idea without losing the details. A paragraph can contain several sentences and deliberate line breaks.\n\nNext steps stay readable as the canvas grows around the content.'

test('paragraph editing grows and shrinks, reroutes edges, and restores geometry through history and culling', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/maps/demo')
  await page.getByRole('button', { name: 'Add child', exact: true }).click()
  await page.getByLabel('Topic name', { exact: true }).fill('Details')
  await page.getByRole('button', { name: 'Save name', exact: true }).click()
  const node = page.getByRole('button', { name: 'Topic: Details', exact: true })
  const edge = page.locator('[data-edge-id]')
  const initialPath = await edge.getAttribute('d')
  const initialTransform = await node.evaluate(
    (element) => element.style.transform,
  )
  await node.click()
  await page.getByRole('button', { name: 'Rename topic', exact: true }).click()
  const body = page.getByLabel('Paragraph text (optional)', { exact: true })
  const emptyHeight = await body.evaluate(
    (element) => element.getBoundingClientRect().height,
  )
  await body.fill(paragraph)
  await expect
    .poll(() =>
      body.evaluate((element) => element.getBoundingClientRect().height),
    )
    .toBeGreaterThan(emptyHeight)
  await expect
    .poll(() =>
      body.evaluate((element) => element.scrollHeight <= element.clientHeight),
    )
    .toBe(true)
  await page.getByRole('button', { name: 'Save name', exact: true }).click()
  await expect
    .poll(() =>
      node.evaluate((element) =>
        Number.parseFloat(getComputedStyle(element).height),
      ),
    )
    .toBeGreaterThan(200)
  const expandedHeight = await node.evaluate((element) =>
    Number.parseFloat(getComputedStyle(element).height),
  )
  await expect(node).toHaveCSS('width', '220px')
  expect(await node.evaluate((element) => element.style.transform)).toBe(
    initialTransform,
  )
  await expect.poll(() => edge.getAttribute('d')).not.toBe(initialPath)
  expect(
    await node
      .locator('.node-card')
      .evaluate((element) => element.scrollHeight <= element.clientHeight),
  ).toBe(true)
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(node).toHaveCSS('height', '72px')
  await expect(edge).toHaveAttribute('d', initialPath!)
  await page.getByRole('button', { name: 'Redo', exact: true }).click()
  await expect
    .poll(() =>
      node.evaluate((element) =>
        Number.parseFloat(getComputedStyle(element).height),
      ),
    )
    .toBe(expandedHeight)
  // Focus another node, then cull this card completely and remount it.
  await page.getByRole('button', { name: 'Topic: Your first idea' }).click()
  const canvas = page.getByTestId('canvas-viewport')
  await canvas.dispatchEvent('wheel', {
    deltaX: 5000,
    deltaY: 0,
    bubbles: true,
  })
  await expect(node).toHaveCount(0)
  await canvas.dispatchEvent('wheel', {
    deltaX: -5000,
    deltaY: 0,
    bubbles: true,
  })
  await expect(node).toBeVisible()
  await expect
    .poll(() =>
      node.evaluate((element) =>
        Number.parseFloat(getComputedStyle(element).height),
      ),
    )
    .toBe(expandedHeight)
  await node.dispatchEvent('wheel', {
    clientX: 600,
    clientY: 300,
    deltaY: -Math.log(2) / 0.002,
    ctrlKey: true,
    bubbles: true,
  })
  await expect
    .poll(async () => (await node.boundingBox())?.width)
    .toBeCloseTo(440, 1)
  expect(
    await node.evaluate((element) =>
      Number.parseFloat(getComputedStyle(element).height),
    ),
  ).toBe(expandedHeight)
  await page.getByRole('button', { name: 'Fit map', exact: true }).click()
  await node.click()
  await page.getByRole('button', { name: 'Rename topic', exact: true }).click()
  await body.fill('Short.')
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  expect(
    await node.evaluate((element) =>
      Number.parseFloat(getComputedStyle(element).height),
    ),
  ).toBe(expandedHeight)
  await node.click()
  await page.getByRole('button', { name: 'Rename topic', exact: true }).click()
  await body.fill('')
  await page.getByRole('button', { name: 'Save name', exact: true }).click()
  await expect(node).toHaveCSS('height', '72px')
  expect(errors).toEqual([])
})

test('long unbroken text wraps within the card without horizontal clipping', async ({
  page,
}) => {
  await page.goto('/maps/demo')
  const root = page.getByRole('button', { name: 'Topic: Your first idea' })
  await root.click()
  await page.getByRole('button', { name: 'Rename topic', exact: true }).click()
  await page.getByLabel('Paragraph text (optional)').fill('Readable'.repeat(80))
  await page.getByRole('button', { name: 'Save name', exact: true }).click()
  await expect
    .poll(() =>
      root.evaluate((element) =>
        Number.parseFloat(getComputedStyle(element).height),
      ),
    )
    .toBeGreaterThan(300)
  expect(
    await root
      .locator('p')
      .evaluate((element) => element.scrollWidth <= element.clientWidth),
  ).toBe(true)
  expect(
    await root
      .locator('.node-card')
      .evaluate((element) => element.scrollHeight <= element.clientHeight),
  ).toBe(true)
})
