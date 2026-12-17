import { expect, test, type Page, type Locator } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.route('**/api/v1/mind-maps?*', (route) =>
    route.fulfill({ status: 401, json: { message: 'Unauthenticated.' } }),
  )
})

async function box(locator: Locator) {
  await expect(locator).toBeVisible()
  const value = await locator.boundingBox()
  if (!value) throw new Error('Element has no geometry')
  return value
}
async function createChild(page: Page, label: string) {
  await page.getByRole('button', { name: 'Add child', exact: true }).click()
  await page.getByLabel('Topic name', { exact: true }).fill(label)
  await page.getByRole('button', { name: 'Save name', exact: true }).click()
  return page.getByRole('button', { name: `Topic: ${label}`, exact: true })
}
async function drag(page: Page, target: Locator, dx: number, dy: number) {
  const rect = await box(target)
  await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2)
  await page.mouse.down()
  await page.mouse.move(
    rect.x + rect.width / 2 + dx,
    rect.y + rect.height / 2 + dy,
    { steps: 5 },
  )
  await page.mouse.up()
}

test('multi-node drag is one history command and marquee selects rectangle intersections', async ({
  page,
}) => {
  await page.goto('/maps/demo')
  const child = await createChild(page, 'Branch')
  await page.getByRole('button', { name: 'Fit map', exact: true }).click()
  const root = page.getByRole('button', { name: 'Topic: Your first idea' })
  await root.click()
  await child.click({ modifiers: ['Shift'] })
  await expect(page.getByTestId('selection-status')).toContainText('2 selected')
  const rootBefore = await box(root),
    childBefore = await box(child)
  await drag(page, child, 80, 60)
  await expect
    .poll(async () => (await box(root)).x)
    .toBeCloseTo(rootBefore.x + 80, 1)
  expect((await box(child)).y).toBeCloseTo(childBefore.y + 60, 1)
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  expect((await box(root)).x).toBeCloseTo(rootBefore.x, 1)
  expect((await box(child)).y).toBeCloseTo(childBefore.y, 1)
  await page.getByRole('button', { name: 'Redo', exact: true }).click()
  expect((await box(root)).x).toBeCloseTo(rootBefore.x + 80, 1)

  const a = await box(root),
    b = await box(child)
  await page.mouse.move(a.x - 20, a.y - 20)
  await page.mouse.down()
  await page.mouse.move(b.x + b.width + 20, b.y + b.height + 20)
  await expect(page.getByTestId('selection-marquee')).toBeVisible()
  await page.mouse.up()
  await expect(page.getByTestId('selection-status')).toContainText('2 selected')
  await expect(page.getByTestId('selection-marquee')).toBeHidden()
})

test('create, rename and subtree deletion undo correctly and protect the root', async ({
  page,
}) => {
  await page.goto('/maps/demo')
  const root = page.getByRole('button', { name: 'Topic: Your first idea' })
  await root.click()
  await expect(
    page.getByRole('button', { name: 'Delete selected subtrees' }),
  ).toBeDisabled()
  await createChild(page, 'Parent')
  await createChild(page, 'Leaf')
  await page.getByText('Topics (3)', { exact: true }).click()
  await page
    .getByRole('navigation', { name: 'Topic outline' })
    .getByRole('button', { name: 'Parent', exact: true })
    .click()
  await page.getByText('Topics (3)', { exact: true }).click()
  await page.getByRole('button', { name: 'Rename topic' }).click()
  await page.getByLabel('Topic name', { exact: true }).fill('Renamed parent')
  await page.getByRole('button', { name: 'Save name' }).click()
  await page.getByRole('button', { name: 'Delete selected subtrees' }).click()
  await expect(page.getByTestId('selection-status')).toContainText('1 topics')
  await expect(page.locator('[data-edge-id]')).toHaveCount(0)
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await page.getByRole('button', { name: 'Fit map' }).click()
  await expect(
    page.getByRole('button', { name: 'Topic: Renamed parent' }),
  ).toBeVisible()
  await expect(page.getByRole('button', { name: 'Topic: Leaf' })).toBeVisible()
  await expect(page.locator('[data-edge-id]')).toHaveCount(2)
})

test('anchored zoom and dragging respect scale; Escape and pointercancel roll back previews', async ({
  page,
}) => {
  await page.goto('/maps/demo')
  const root = page.getByRole('button', { name: 'Topic: Your first idea' })
  const before = await box(root),
    cx = before.x + before.width / 2,
    cy = before.y + before.height / 2
  await root.dispatchEvent('wheel', {
    clientX: cx,
    clientY: cy,
    deltaY: -Math.log(2) / 0.002,
    ctrlKey: true,
    bubbles: true,
  })
  await expect.poll(async () => (await box(root)).width).toBeCloseTo(440, 1)
  expect((await box(root)).x + 220).toBeCloseTo(cx, 1)
  await drag(page, root, 100, 0)
  await expect(root).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 50, 0)')
  const moved = await box(root)
  await page.mouse.move(moved.x + 100, moved.y + 30)
  await page.mouse.down()
  await page.mouse.move(moved.x + 250, moved.y + 100)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  expect((await box(root)).x).toBeCloseTo(moved.x, 1)
  await page.mouse.move(moved.x + 100, moved.y + 30)
  await page.mouse.down()
  await page.mouse.move(moved.x + 200, moved.y + 70)
  await page
    .getByTestId('canvas-viewport')
    .dispatchEvent('pointercancel', { pointerId: 1 })
  await page.mouse.up()
  expect((await box(root)).x).toBeCloseTo(moved.x, 1)
  await page.mouse.move(moved.x + 100, moved.y + 30)
  await page.mouse.down()
  await page.mouse.move(moved.x + 250, moved.y + 80)
  await root.evaluate((element) => {
    if (element.hasPointerCapture(1)) element.releasePointerCapture(1)
  })
  await page.mouse.move(moved.x + 260, moved.y + 90)
  await page.mouse.up()
  expect((await box(root)).x).toBeCloseTo(moved.x, 1)
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(root).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)')
  await expect(
    page.getByRole('button', { name: 'Undo', exact: true }),
  ).toBeDisabled()
})

test('pointerup commits final coordinates even before a scheduled frame executes', async ({
  page,
}) => {
  await page.goto('/maps/demo')
  const root = page.getByRole('button', { name: 'Topic: Your first idea' }),
    start = await box(root)
  await page.mouse.move(start.x + 50, start.y + 30)
  await page.mouse.down()
  await page.getByTestId('canvas-viewport').evaluate(
    (element, point) => {
      element.dispatchEvent(
        new PointerEvent('pointermove', {
          pointerId: 1,
          clientX: point.x + 50,
          clientY: point.y,
          bubbles: true,
        }),
      )
      element.dispatchEvent(
        new PointerEvent('pointerup', {
          pointerId: 1,
          clientX: point.x + 110,
          clientY: point.y + 40,
          bubbles: true,
        }),
      )
    },
    { x: start.x + 50, y: start.y + 30 },
  )
  await page.mouse.up()
  await expect(root).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 110, 40)')
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(root).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)')
})

test('edges follow drag previews and offscreen crossings remain visible', async ({
  page,
}) => {
  await page.goto('/maps/demo')
  const child = await createChild(page, 'Edge target')
  await page.getByRole('button', { name: 'Fit map' }).click()
  const edge = page.locator('[data-edge-id]'),
    oldPath = await edge.getAttribute('d')
  const childBox = await box(child)
  await page.mouse.move(childBox.x + 50, childBox.y + 25)
  await page.mouse.down()
  await page.mouse.move(childBox.x + 130, childBox.y + 85)
  await expect.poll(() => edge.getAttribute('d')).not.toBe(oldPath)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect(edge).toHaveAttribute('d', oldPath!)
  await page.goto('/maps/crossing')
  const canvas = page.getByTestId('canvas-viewport')
  await expect(page.getByRole('button', { name: 'Topic: left' })).toBeVisible()
  await canvas.dispatchEvent('wheel', {
    deltaX: 2000,
    deltaY: 0,
    bubbles: true,
  })
  await expect(page.locator('[data-node-id]')).toHaveCount(0)
  await expect(page.locator('[data-edge-id="bridge"]')).toHaveCount(1)
})

test('500-node culling stays independent of selection and sessions do not leak', async ({
  page,
}) => {
  await page.goto('/maps/large')
  const canvas = page.getByTestId('canvas-viewport')
  await expect(page.getByText('Topics (500)', { exact: true })).toBeVisible()
  await expect
    .poll(() => page.locator('[data-node-id]').count())
    .toBeGreaterThan(0)
  expect(await page.locator('[data-node-id]').count()).toBeLessThan(100)
  await canvas.focus()
  await page.keyboard.press('ControlOrMeta+a')
  await expect(page.getByTestId('selection-status')).toContainText(
    '500 selected',
  )
  expect(await page.locator('[data-node-id]').count()).toBeLessThan(100)
  await page.getByText('Topics (500)', { exact: true }).click()
  await page
    .getByRole('navigation', { name: 'Topic outline' })
    .getByRole('button', { name: 'Topic 499', exact: true })
    .click()
  await expect(
    page.getByRole('button', { name: 'Topic: Topic 499' }),
  ).toBeVisible()
  for (let index = 0; index < 2; index++) {
    await page.getByRole('link', { name: 'Back to maps' }).click()
    await page.getByRole('link', { name: 'Try the local demo' }).click()
    await expect(
      page.getByRole('button', { name: 'Undo', exact: true }),
    ).toBeDisabled()
    const root = page.getByRole('button', { name: 'Topic: Your first idea' })
    await drag(page, root, 30, 0)
    await page.getByRole('button', { name: 'Undo', exact: true }).click()
    await expect(root).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)')
    await expect(
      page.getByRole('button', { name: 'Undo', exact: true }),
    ).toBeDisabled()
  }
})

test('pan and touch pinch change only the camera; a second touch cancels an uncommitted node drag', async ({
  page,
}) => {
  await page.goto('/maps/demo')
  const root = page.getByRole('button', { name: 'Topic: Your first idea' })
  const original = await box(root)
  const canvas = page.getByTestId('canvas-viewport')
  await canvas.focus()
  await page.keyboard.down('Space')
  await page.mouse.move(original.x - 60, original.y + 30)
  await page.mouse.down()
  await page.mouse.move(original.x + 20, original.y + 80)
  await page.mouse.up()
  await page.keyboard.up('Space')
  await expect
    .poll(async () => (await box(root)).x)
    .toBeCloseTo(original.x + 80, 1)
  await expect(root).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)')
  await expect(
    page.getByRole('button', { name: 'Undo', exact: true }),
  ).toBeDisabled()

  const node = await box(root),
    x = Math.round(node.x + node.width / 2),
    y = Math.round(node.y + node.height / 2)
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x, y, id: 1 }],
  })
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ x: x + 40, y, id: 1 }],
  })
  await expect(root).not.toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)')
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [
      { x: x + 40, y, id: 1 },
      { x: x + 140, y, id: 2 },
    ],
  })
  await expect(root).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)')
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [
      { x: x + 10, y, id: 1 },
      { x: x + 170, y, id: 2 },
    ],
  })
  await expect.poll(async () => (await box(root)).width).toBeCloseTo(352, 0)
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  })
  await expect(
    page.getByRole('button', { name: 'Undo', exact: true }),
  ).toBeDisabled()
  await cdp.detach()
})

test('keyboard edits, IME composition and context menus preserve focus and history', async ({
  page,
}) => {
  await page.goto('/maps/demo')
  const root = page.getByRole('button', { name: 'Topic: Your first idea' })
  await root.click()
  await page.keyboard.press('Tab')
  const input = page.getByLabel('Topic name', { exact: true })
  await expect(input).toBeFocused()
  await input.fill('Keyboard child')
  await input.dispatchEvent('keydown', {
    key: 'Enter',
    code: 'Enter',
    isComposing: true,
    bubbles: true,
  })
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByRole('button', { name: 'Save name' }).click()
  await expect(page.getByTestId('canvas-viewport')).toBeFocused()
  const child = page.getByRole('button', { name: 'Topic: Keyboard child' })
  const before = await child.getAttribute('style')
  await page.keyboard.press('ControlOrMeta+ArrowRight')
  expect(await child.getAttribute('style')).not.toBe(before)
  await page.keyboard.press('ControlOrMeta+z')
  await expect(child).toHaveAttribute('style', before!)
  await child.click({ button: 'right' })
  await expect(page.getByRole('menu', { name: 'Topic actions' })).toBeVisible()
  await page.getByRole('menuitem', { name: 'Rename', exact: true }).click()
  await expect(input).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page.getByTestId('canvas-viewport')).toBeFocused()
})

test('double-click opens the clicked node editor without bubbling or changing geometry', async ({
  page,
}) => {
  await page.goto('/maps/demo')
  const root = page.getByRole('button', { name: 'Topic: Your first idea' })
  await createChild(page, 'Double-click target')
  await page.getByRole('button', { name: 'Fit map' }).click()
  const child = page.getByRole('button', { name: 'Topic: Double-click target' })
  await root.click()
  const before = await child.getAttribute('style')
  // A real pointer sequence catches click retargeting caused by pointer capture.
  await page.evaluate(() => {
    document.addEventListener('dblclick', () => {
      document.body.dataset.doubleClickBubbled = 'true'
    })
  })
  await child.dblclick()
  await expect(page.getByRole('dialog')).toHaveCount(1)
  await expect(page.getByLabel('Topic name', { exact: true })).toHaveValue(
    'Double-click target',
  )
  await expect(page.getByLabel('Topic name', { exact: true })).toBeFocused()
  await expect(page.locator('body')).not.toHaveAttribute(
    'data-double-click-bubbled',
    'true',
  )
  await page
    .getByLabel('Topic name', { exact: true })
    .fill('Edited by double-click')
  await page.getByRole('button', { name: 'Save name', exact: true }).click()
  const edited = page.getByRole('button', {
    name: 'Topic: Edited by double-click',
  })
  await expect(edited).toHaveAttribute('style', before!)
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(child).toBeVisible()
  await root.dblclick()
  await expect(page.getByLabel('Topic name', { exact: true })).toHaveValue(
    'Your first idea',
  )
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await page
    .getByTestId('canvas-viewport')
    .dblclick({ position: { x: 30, y: 220 } })
  await expect(page.getByRole('dialog')).toHaveCount(0)
})
