import { expect, test, type Page } from '@playwright/test'
const mapId = '10000000-0000-4000-8000-000000000000'
const rootId = '20000000-0000-4000-8000-000000000000'
const api = 'http://127.0.0.1:8000'
const snapshot = () => ({
  id: mapId,
  title: 'Saved map',
  description: null,
  revision: 1,
  nodes: [
    {
      id: rootId,
      mind_map_id: mapId,
      parent_id: null,
      title: 'Server topic',
      content: null,
      x: 0,
      y: 0,
      sort_order: 0,
      style: {},
    },
  ],
})
async function rename(page: Page, label: string) {
  await page.locator('[data-node-id]').first().click()
  await page.getByRole('button', { name: 'Rename topic' }).click()
  await page.getByLabel('Topic name', { exact: true }).fill(label)
  await page.getByRole('button', { name: 'Save name', exact: true }).click()
}
test('snapshot save reloads durably and a stale writer keeps its local draft', async ({
  page,
  context,
}) => {
  let server = snapshot()
  await context.addCookies([{ name: 'XSRF-TOKEN', value: 'test%3D', url: api }])
  await page.route(`${api}/api/v1/mind-maps/${mapId}`, (route) =>
    route.fulfill({ json: { data: server } }),
  )
  await page.route(
    `${api}/api/v1/mind-maps/${mapId}/snapshot`,
    async (route) => {
      const body = route.request().postDataJSON()
      expect(route.request().headers()['x-xsrf-token']).toBe('test=')
      if (body.expected_revision !== server.revision)
        return route.fulfill({
          status: 409,
          json: { message: 'The map has changed.' },
        })
      server = {
        ...server,
        revision: server.revision + 1,
        nodes: body.nodes.map((node: object) => ({
          ...node,
          mind_map_id: mapId,
        })),
      }
      await route.fulfill({
        json: { data: { id: mapId, revision: server.revision } },
      })
    },
  )
  await page.goto(`/maps/${mapId}`)
  await rename(page, 'Saved through repository')
  await expect(
    page.getByText('All changes saved', { exact: true }),
  ).toBeVisible()
  expect(server.nodes[0]?.title).toBe('Saved through repository')
  await page.reload()
  await expect(
    page.getByRole('button', { name: 'Topic: Saved through repository' }),
  ).toBeVisible()
  server = {
    ...server,
    revision: server.revision + 1,
    nodes: [{ ...server.nodes[0]!, title: 'Another writer' }],
  }
  await rename(page, 'My retained draft')
  await expect(page.getByText('Save conflict', { exact: true })).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Topic: My retained draft' }),
  ).toBeVisible()
  await page.getByRole('link', { name: 'Back to maps' }).click()
  await expect(
    page.getByRole('dialog', { name: 'Unsaved changes' }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Stay on canvas' }).click()
  await expect(page).toHaveURL(new RegExp(mapId))
  const download = page.waitForEvent('download')
  await page
    .getByRole('button', { name: 'Download draft & load server copy' })
    .click()
  expect((await download).suggestedFilename()).toContain('draft.json')
  await expect(
    page.getByRole('button', { name: 'Topic: Another writer' }),
  ).toBeVisible()
  await expect(
    page.getByText('All changes saved', { exact: true }),
  ).toBeVisible()
})

test('connection failure retains the draft and retry reconciles before saving', async ({
  page,
  context,
}) => {
  const server = snapshot()
  let fail = true
  await context.addCookies([{ name: 'XSRF-TOKEN', value: 'test', url: api }])
  await page.route(`${api}/api/v1/mind-maps/${mapId}`, (route) =>
    route.fulfill({ json: { data: server } }),
  )
  await page.route(`${api}/api/v1/mind-maps/${mapId}/snapshot`, (route) =>
    fail
      ? route.abort('failed')
      : route.fulfill({ json: { data: { id: mapId, revision: 2 } } }),
  )
  await page.goto(`/maps/${mapId}`)
  await rename(page, 'Offline draft')
  await expect(
    page.getByText('Changes not saved', { exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Topic: Offline draft' }),
  ).toBeVisible()
  let dismissed = false
  page.once('dialog', async (dialog) => {
    expect(dialog.type()).toBe('beforeunload')
    dismissed = true
    await dialog.dismiss()
  })
  await page.reload({ timeout: 2000 }).catch(() => undefined)
  expect(dismissed).toBe(true)
  fail = false
  await page.getByRole('button', { name: 'Retry save' }).click()
  await expect(
    page.getByText('All changes saved', { exact: true }),
  ).toBeVisible()
})

test('session expiry can be recovered inline without replacing the document or history', async ({
  page,
  context,
}) => {
  let authenticated = false
  await context.addCookies([{ name: 'XSRF-TOKEN', value: 'test', url: api }])
  await page.route(`${api}/api/v1/mind-maps/${mapId}`, (route) =>
    route.fulfill({ json: { data: snapshot() } }),
  )
  await page.route(`${api}/sanctum/csrf-cookie`, (route) =>
    route.fulfill({ status: 204 }),
  )
  await page.route(`${api}/api/v1/auth/login`, async (route) => {
    authenticated = true
    await route.fulfill({
      json: { data: { id: 1, name: 'Test user', email: 'user@example.test' } },
    })
  })
  await page.route(`${api}/api/v1/mind-maps/${mapId}/snapshot`, (route) =>
    authenticated
      ? route.fulfill({ json: { data: { id: mapId, revision: 2 } } })
      : route.fulfill({ status: 401, json: { message: 'Session expired.' } }),
  )
  await page.goto(`/maps/${mapId}`)
  await rename(page, 'Draft survives sign-in')
  await expect(
    page.getByRole('heading', { name: 'Sign in to your maps' }),
  ).toBeVisible()
  await page.getByLabel('Email', { exact: true }).fill('user@example.test')
  await page.getByLabel('Password', { exact: true }).fill('Example-password1!')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(
    page.getByText('All changes saved', { exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Topic: Draft survives sign-in' }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Undo', exact: true }),
  ).toBeEnabled()
})
