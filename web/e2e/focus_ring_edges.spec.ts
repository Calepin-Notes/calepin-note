import { expect, test, type Locator, type Page } from '@playwright/test'
import { clippedRingSides } from './ring_sides'
import { signUp } from './session'

/**
 * The focus ring is drawn whole (issue #353): the columns that scroll cut
 * what goes past their edges, and a row may cover the ring of the control
 * above it. Every control of a column is checked on its pixels.
 */
async function writeNote(page: Page, title: string): Promise<void> {
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  await page.getByTestId('note-panel').getByRole('textbox', { name: 'Title' }).fill(title)
  await expect(page.getByTestId('note-list').getByRole('button', { name: title })).toBeVisible()
}

/** The controls of a column a keyboard reaches one by one (a tree row draws its ring inside). */
async function cutRings(page: Page, column: Locator): Promise<string[]> {
  const controls = await column
    .locator('a[href], button, input, select')
    .and(page.locator(':visible:not(:disabled, [tabindex="-1"])'))
    .all()
  expect(controls.length).toBeGreaterThan(3)
  const cut: string[] = []
  for (const control of controls) {
    const sides = await clippedRingSides(page, control)
    if (sides.length > 0) cut.push(`${await control.evaluate(nameOf)}: ${sides.join(', ')}`)
  }
  return cut
}

function nameOf(element: Element): string {
  return element.getAttribute('aria-label') ?? element.textContent?.trim() ?? element.tagName
}

for (const viewport of [
  { width: 1100, height: 700 },
  { width: 834, height: 1112 },
]) {
  test(`no ring is cut in the sidebar nor in the note list, ${viewport.width} px wide`, async ({ page }) => {
    test.setTimeout(60_000)
    await signUp(page, 'ring-edges')
    await page.setViewportSize(viewport)
    await writeNote(page, 'First')
    await writeNote(page, 'Second')
    const sidebar = page.getByTestId('sidebar-column')
    // The first notebook right under the heading's buttons, selected: its row is filled.
    await page.getByTestId('notebook-tree').getByText('Inbox').click()

    expect(await cutRings(page, sidebar)).toEqual([])
    expect(await cutRings(page, page.getByTestId('list-column'))).toEqual([])
  })
}

test('the room left for the rings adds no scrolling to the sidebar of a phone', async ({ page }) => {
  await signUp(page, 'ring-edges')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const sidebar = page.getByTestId('sidebar-column')
  await expect(sidebar).toBeVisible()

  const extra = await sidebar.evaluate((column) => ({
    down: column.scrollHeight - column.clientHeight,
    sideways: column.scrollWidth - column.clientWidth,
  }))
  expect(extra).toEqual({ down: 0, sideways: 0 })
})
