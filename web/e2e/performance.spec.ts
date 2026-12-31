import { expect, test, type Page } from '@playwright/test'
import { seedNotes, type SeedNote } from './seed'
import { signUp } from './session'

/**
 * SPEC §12: « La frappe reste fluide dans une note de 10 000 lignes, et la
 * liste reste fluide avec 5 000 notes. » Measured in the browser, with
 * budgets generous enough for a loaded CI machine yet far below what the
 * full-list rendering or the body re-reads they guard against would cost.
 * Each measure is recorded as a test annotation (`measure`), visible in the
 * HTML or JSON report.
 *
 * Budgets:
 * - list of 5,000 notes: at most `maxRenderedRows` rows in the page; while
 *   scrolling from the top to the end (two viewports per frame), 95 % of
 *   the frames under `maxScrollP95Ms` and none over `maxScrollFrameMs` (a
 *   garbage collection may cost one frame); opening the last note within
 *   `maxOpenNoteMs`;
 * - note of 10,000 lines: from a keystroke to the next frame after it,
 *   `maxAverageKeyMs` on average and `maxKeyMs` at worst, typing in bursts
 *   so that draft saves run in between; the same budget whether the note has
 *   sections or is one single paragraph (issue #52: seconds per key before).
 */
const listSize = 5000
const maxRenderedRows = 60
const maxScrollP95Ms = 50
const maxScrollFrameMs = 500
const maxOpenNoteMs = 2000
const longNoteLines = 10_000
const maxAverageKeyMs = 100
const maxKeyMs = 400

test.describe.configure({ timeout: 180_000 })

const noteList = (page: Page) => page.getByTestId('note-list')
const panel = (page: Page) => page.getByTestId('note-panel')
const rows = (page: Page) => noteList(page).getByTestId('note-item')

function measure(name: string, value: number, unit = 'ms'): void {
  test.info().annotations.push({ type: 'measure', description: `${name}: ${Math.round(value)} ${unit}` })
}

function numbered(index: number): string {
  return String(index).padStart(4, '0')
}

/** Notes "Perf note 0000"… with one minute between them: "0000" is the oldest, listed last. */
function manyNotes(count: number): SeedNote[] {
  const start = Date.UTC(2026, 0, 1)
  return Array.from({ length: count }, (_, index) => ({
    title: `Perf note ${numbered(index)}`,
    body: `Body of note ${index}\n\nA second paragraph with a few words.`,
    updatedAt: new Date(start + index * 60_000).toISOString(),
  }))
}

async function waitForSynced(page: Page): Promise<void> {
  await expect(page.getByTestId('sync-state')).toHaveText('Synced', { timeout: 90_000 })
}

/** Scrolls the list to its end, two viewports per frame; returns the frame durations' figures. */
function scrollToEnd(page: Page): Promise<{ maxFrame: number; p95Frame: number; frames: number }> {
  return page.evaluate(async () => {
    const scroller = document.querySelector<HTMLElement>('[data-testid="note-list-scroller"]')
    if (!scroller) throw new Error('no list scroller')
    const nextFrame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve))
    const durations: number[] = []
    let last = await nextFrame()
    // The total height grows or shrinks as rows are measured: scroll until it stays at the end.
    for (let settled = 0; settled < 3;) {
      const atEnd = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1
      settled = atEnd ? settled + 1 : 0
      scroller.scrollTop += scroller.clientHeight * 2
      const now = await nextFrame()
      durations.push(now - last)
      last = now
    }
    const sorted = durations.toSorted((a, b) => a - b)
    const p95Frame = sorted[Math.floor(sorted.length * 0.95)] ?? 0
    return { maxFrame: sorted.at(-1) ?? 0, p95Frame, frames: durations.length }
  })
}

test('a list of 5,000 notes renders a few rows, scrolls fluidly, opens the last note and is kept after a reload', async ({
  page,
}) => {
  await signUp(page, 'perf-list')
  await waitForSynced(page)
  await seedNotes(page, 'Perf', manyNotes(listSize))

  const loadStart = Date.now()
  await page.reload()
  await expect(page.getByTestId('list-count')).toHaveText(`${listSize} notes`, { timeout: 90_000 })
  measure('first load of 5,000 notes (pull and list)', Date.now() - loadStart)
  await waitForSynced(page)

  const rendered = await rows(page).count()
  measure('rendered rows', rendered, 'rows')
  expect(rendered).toBeGreaterThan(0)
  expect(rendered).toBeLessThanOrEqual(maxRenderedRows)
  await expect(rows(page).first()).toContainText(`Perf note ${numbered(listSize - 1)}`)
  await expect(rows(page).first()).toHaveAttribute('aria-setsize', String(listSize))

  const scroll = await scrollToEnd(page)
  measure('frames to scroll to the end', scroll.frames, 'frames')
  measure('95th percentile frame while scrolling', scroll.p95Frame)
  measure('longest frame while scrolling', scroll.maxFrame)
  expect(scroll.p95Frame).toBeLessThan(maxScrollP95Ms)
  expect(scroll.maxFrame).toBeLessThan(maxScrollFrameMs)
  expect(await rows(page).count()).toBeLessThanOrEqual(maxRenderedRows)

  const last = noteList(page).getByRole('button', { name: 'Perf note 0000' })
  const openStart = Date.now()
  await last.click()
  await expect(panel(page).getByRole('textbox', { name: 'Title' })).toHaveValue('Perf note 0000')
  const openMs = Date.now() - openStart
  measure('opening the last note', openMs)
  expect(openMs).toBeLessThan(maxOpenNoteMs)
  await expect(last).toHaveAttribute('aria-current', 'true')

  // Keyboard: Home goes back to the first note of the whole list.
  await last.press('Home')
  await expect(
    noteList(page).getByRole('button', { name: `Perf note ${numbered(listSize - 1)}` })
  ).toBeFocused()

  // Everything comes from the local database after a full reload.
  await page.reload()
  await expect(page.getByTestId('list-count')).toHaveText(`${listSize} notes`, { timeout: 30_000 })
  await expect(rows(page).first()).toContainText(`Perf note ${numbered(listSize - 1)}`)
  expect(await rows(page).count()).toBeLessThanOrEqual(maxRenderedRows)
})

/**
 * A long note shaped like a real one: sections with a heading, a short
 * paragraph and a list, ten lines each.
 */
function longBody(lineCount: number): string {
  const section = (index: number) => [
    `## Section ${index + 1}`,
    '',
    `Line ${index * 10 + 3} of the long note, with a few words and some *emphasis*.`,
    `Line ${index * 10 + 4} goes on with \`code\` and a [link](https://example.com).`,
    '',
    `- item one of section ${index + 1}`,
    '- [ ] a task',
    '- item three',
    '',
    `Closing line of section ${index + 1}.`,
  ]
  return Array.from({ length: lineCount / 10 }, (_, index) => section(index))
    .flat()
    .join('\n')
}

/** One paragraph: no blank line, inline Markdown on each line (`src/editor/long_paragraph.ts`). */
function singleParagraph(lineCount: number): string {
  return Array.from(
    { length: lineCount },
    (_, index) => `Line ${index + 1} of it, with *emphasis*, \`code\` and a [link](https://example.com).`
  ).join('\n')
}

/** Records, for each keystroke, the time from the key event to the frame after it. */
async function probeKeyLatency(page: Page): Promise<void> {
  await page.evaluate(() => {
    const latencies: number[] = []
    Object.assign(window, { e2eKeyLatencies: latencies })
    document.addEventListener(
      'keydown',
      (event) => {
        const start = event.timeStamp
        requestAnimationFrame(() => setTimeout(() => latencies.push(performance.now() - start)))
      },
      true
    )
  })
}

function keyLatencies(page: Page): Promise<number[]> {
  return page.evaluate(() => (window as unknown as { e2eKeyLatencies: number[] }).e2eKeyLatencies)
}

/** Opens a note of this text in a new account, types at its start and holds the keys to the budget. */
async function typeInLongNote(page: Page, account: string, body: string): Promise<void> {
  await signUp(page, account)
  await waitForSynced(page)
  await seedNotes(page, 'Long', [{ title: 'Long note', body, updatedAt: new Date().toISOString() }])
  await page.reload()
  await waitForSynced(page)

  const firstLine = body.slice(0, body.indexOf('\n'))
  await noteList(page).getByRole('button', { name: 'Long note' }).click()
  const content = panel(page).getByRole('textbox', { name: 'Content' })
  await expect(content).toContainText(firstLine)
  await content.click()
  await page.keyboard.press('ControlOrMeta+Home')
  await probeKeyLatency(page)

  // Bursts with pauses: each pause saves the draft (400 ms) while typing goes on.
  const bursts = ['Fluid ', 'typing ', 'check ']
  for (const burst of bursts) {
    await page.keyboard.type(burst, { delay: 40 })
    await page.waitForTimeout(600)
  }

  const latencies = await keyLatencies(page)
  const average = latencies.reduce((sum, value) => sum + value, 0) / latencies.length
  const worst = Math.max(...latencies)
  measure('keystrokes measured', latencies.length, 'keys')
  measure('average key to next frame', average)
  measure('worst key to next frame', worst)
  expect(latencies).toHaveLength(bursts.join('').length)
  expect(average).toBeLessThan(maxAverageKeyMs)
  expect(worst).toBeLessThan(maxKeyMs)

  await expect(panel(page)).toHaveAttribute('data-saved', 'true')
  await page.reload()
  await noteList(page).getByRole('button', { name: 'Long note' }).click()
  await expect(panel(page).getByRole('textbox', { name: 'Content' })).toContainText(
    `Fluid typing check ${firstLine}`
  )
}

test('typing in a note of 10,000 lines stays fluid and the text is kept after a reload', async ({ page }) => {
  await typeInLongNote(page, 'perf-editor', longBody(longNoteLines))
})

test('typing in one paragraph of 10,000 lines stays fluid too, with its Markdown highlighted', async ({
  page,
}) => {
  await typeInLongNote(page, 'perf-paragraph', singleParagraph(longNoteLines))

  // At the end too, far after the last blank line: there is none.
  const content = panel(page).getByRole('textbox', { name: 'Content' })
  await content.click()
  await page.keyboard.press('ControlOrMeta+End')
  const lastLine = content.locator('.cm-line').last()
  await expect(lastLine).toContainText(`Line ${longNoteLines} of it`)
  await expect(lastLine.getByText('emphasis', { exact: true })).toHaveCSS('font-style', 'italic')
})
