import { expect, test } from '@playwright/test'

// Explicit opt-in: creates an isolated local test account and deletes its test map.
test('live Laravel: register, create, edit, save, reload, stale revision, delete', async ({
  page,
}) => {
  test.skip(
    process.env.NEXUSMAP_LIVE_API !== '1',
    'Requires the local Laravel API and its development database.',
  )
  const api = 'http://127.0.0.1:8000'
  const email = `nexusmap-check-${crypto.randomUUID()}@example.test`
  const password = `Nm!${crypto.randomUUID()}9aZ`
  await page.goto('/maps')
  await page
    .getByRole('button', { name: 'Create an account', exact: true })
    .click()
  await page
    .getByLabel('Name', { exact: true })
    .fill('NexusMap integration check')
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page
    .getByRole('button', { name: 'Create account', exact: true })
    .click()
  await expect(
    page.getByRole('heading', { name: 'Ideas begin here.' }),
  ).toBeVisible()
  await page.getByLabel('New map title').fill('Persistence verification')
  await page.getByRole('button', { name: 'Create map', exact: true }).click()
  await expect(
    page.getByRole('button', { name: 'Topic: Persistence verification' }),
  ).toBeVisible()
  const mapId = new URL(page.url()).pathname.split('/').at(-1)!
  try {
    await page.getByRole('button', { name: 'Add child', exact: true }).click()
    await page
      .getByLabel('Topic name', { exact: true })
      .fill('Saved to Laravel')
    await page
      .getByLabel('Paragraph text (optional)')
      .fill(
        'A persistent paragraph with enough detail to expand the card beyond its original height.\n\nThe measured geometry survives a fresh Laravel snapshot and browser reload.',
      )
    await page.getByRole('button', { name: 'Save name', exact: true }).click()
    await expect(
      page.getByText('All changes saved', { exact: true }),
    ).toBeVisible()
    await page.reload()
    await expect(
      page.getByRole('button', { name: 'Topic: Saved to Laravel' }),
    ).toBeVisible()
    const result = await page.evaluate(
      async ({ api, mapId }) => {
        const headers = {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'X-XSRF-TOKEN': decodeURIComponent(
            document.cookie
              .split('; ')
              .find((s) => s.startsWith('XSRF-TOKEN='))!
              .slice(11),
          ),
        }
        const current = await fetch(`${api}/api/v1/mind-maps/${mapId}`, {
          credentials: 'include',
          headers,
        }).then((r) => r.json())
        const response = await fetch(
          `${api}/api/v1/mind-maps/${mapId}/snapshot`,
          {
            method: 'PATCH',
            credentials: 'include',
            headers,
            body: JSON.stringify({
              expected_revision: current.data.revision - 1,
              nodes: current.data.nodes.map(
                ({
                  id,
                  parent_id,
                  title,
                  content,
                  x,
                  y,
                  sort_order,
                  style,
                }: Record<string, unknown>) => ({
                  id,
                  parent_id,
                  title,
                  content,
                  x,
                  y,
                  sort_order,
                  style,
                }),
              ),
            }),
          },
        )
        return {
          revision: current.data.revision,
          count: current.data.nodes.length,
          staleStatus: response.status,
          child: current.data.nodes.find(
            (node: { title: string }) => node.title === 'Saved to Laravel',
          ),
        }
      },
      { api, mapId },
    )
    expect(result.count).toBe(2)
    expect(result.revision).toBeGreaterThan(1)
    expect(result.staleStatus).toBe(409)
    expect(result.child.style.width).toBe(220)
    expect(result.child.style.height).toBeGreaterThan(200)
    expect(result.child.content).toContain('measured geometry')
    await expect(
      page.getByRole('button', { name: 'Topic: Saved to Laravel' }),
    ).toHaveCSS('height', `${result.child.style.height}px`)
    await page.screenshot({
      path: 'test-results/live-laravel.png',
      fullPage: true,
    })
  } finally {
    const status = await page.evaluate(
      async ({ api, mapId }) => {
        const headers = {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'X-XSRF-TOKEN': decodeURIComponent(
            document.cookie
              .split('; ')
              .find((s) => s.startsWith('XSRF-TOKEN='))!
              .slice(11),
          ),
        }
        const current = await fetch(`${api}/api/v1/mind-maps/${mapId}`, {
          credentials: 'include',
          headers,
        }).then((r) => r.json())
        return (
          await fetch(`${api}/api/v1/mind-maps/${mapId}`, {
            method: 'DELETE',
            credentials: 'include',
            headers,
            body: JSON.stringify({ expected_revision: current.data.revision }),
          })
        ).status
      },
      { api, mapId },
    )
    expect(status).toBe(204)
  }
})
