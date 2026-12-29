import { afterEach, describe, expect, test, vi } from 'vitest'
import { createI18n } from 'vue-i18n'
import { mount, type VueWrapper } from '@vue/test-utils'
import { activityWeeks } from '@calepin/shared'
import { messages } from '@/locales'
import { stubScreen } from '@/test/media'
import { activityStats, type ActivitySeries } from '@/helpers/activity_stats'
import ActivityHeatmap from './ActivityHeatmap.vue'

// A Thursday.
const today = '2026-12-10'
let wrapper: VueWrapper

afterEach(() => {
  wrapper?.unmount()
  vi.unstubAllGlobals()
})

interface Options {
  notes?: [string, number][]
  tasks?: [string, number][]
  series?: ActivitySeries
  locale?: 'en' | 'fr'
  day?: string
}

function mountHeatmap({ notes = [], tasks = [], series = 'all', locale = 'en', day = today }: Options = {}) {
  const { weeks } = activityStats({
    noteCounts: new Map(notes),
    taskCounts: new Map(tasks),
    today: day,
    weekStart: locale === 'fr' ? 1 : 0,
  })
  wrapper = mount(ActivityHeatmap, {
    props: { weeks, series, today: day },
    global: { plugins: [createI18n({ legacy: false, locale, messages })] },
    attachTo: document.body,
  })
  return wrapper
}

const cell = (day: string) => wrapper.get<HTMLElement>(`td[data-day="${day}"]`)
const detail = () => wrapper.get('[data-testid="activity-heatmap-detail"]').text()

test('draws a grid of 52 weeks by 7 days, even with no activity', () => {
  mountHeatmap()

  const table = wrapper.get('table')
  expect(table.attributes('role')).toBe('grid')
  expect(table.get('caption').text()).toBe('Activity per day over the last 52 weeks, one column per week')
  expect(table.findAll('tbody tr')).toHaveLength(7)
  expect(table.findAll('tbody tr').every((row) => row.findAll('td').length === activityWeeks)).toBe(true)
  expect(wrapper.findAll('td[data-day]').every((day) => day.attributes('data-level') === '0')).toBe(true)
})

test('leaves the days after today empty and out of reach', () => {
  mountHeatmap()

  // Sunday-first week of Thursday 10: Friday and Saturday are still to come.
  expect(wrapper.findAll('td[data-day]')).toHaveLength(activityWeeks * 7 - 2)
  expect(wrapper.find('td[data-day="2026-12-11"]').exists()).toBe(false)
  expect(
    wrapper.findAll('td:not([data-day])').every((empty) => empty.attributes('tabindex') === undefined)
  ).toBe(true)
})

test('names each day with its date and both counts', () => {
  mountHeatmap({
    notes: [
      ['2026-12-10', 3],
      ['2026-12-09', 1],
    ],
    tasks: [['2026-12-10', 2]],
  })

  expect(cell('2026-12-10').text()).toBe('December 10, 2026: 3 notes created, 2 tasks checked')
  expect(cell('2026-12-09').text()).toBe('December 9, 2026: 1 note created, no task checked')
  expect(cell('2026-12-08').text()).toBe('December 8, 2026: no note created, no task checked')
})

test('names the days in French with weeks starting on Monday', () => {
  mountHeatmap({ notes: [['2026-12-10', 1]], locale: 'fr' })

  expect(cell('2026-12-10').text()).toBe('10 décembre 2026 : 1 note créée, aucune tâche cochée')
  const headers = wrapper.findAll('tbody th').map((header) => header.get('.sr-only').text())
  expect(headers).toEqual(['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'])
})

test('heads the rows with the weekdays and the columns with the months', () => {
  mountHeatmap()

  const rows = wrapper.findAll('tbody th')
  expect(rows.map((header) => header.get('.sr-only').text())).toEqual([
    'Sunday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
  ])
  expect(rows[1]?.get('[aria-hidden="true"]').text()).toBe('Mon')
  const months = wrapper.findAll('thead th[scope="colgroup"]')
  expect(months.reduce((total, month) => total + Number(month.attributes('colspan')), 0)).toBe(activityWeeks)
  expect(months.at(-1)?.get('.sr-only').text()).toBe('December')
  expect(months.at(-2)?.get('[aria-hidden="true"]').text()).toBe('Nov')
})

test('a month spanning too few columns keeps its name for screen readers only', () => {
  // The grid then starts on Sunday, December 28, 2025: one column for that month.
  mountHeatmap({ day: '2026-12-24' })

  const [first] = wrapper.findAll('thead th[scope="colgroup"]')
  expect(first?.attributes('colspan')).toBe('1')
  expect(first?.find('[aria-hidden="true"]').exists()).toBe(false)
  expect(first?.get('.sr-only').text()).toBe('December')
})

test('the current month always shows its name', () => {
  mountHeatmap()

  const current = wrapper.findAll('thead th[scope="colgroup"]').at(-1)
  expect(Number(current?.attributes('colspan'))).toBeLessThan(3)
  expect(current?.get('[aria-hidden="true"]').text()).toBe('Dec')
})

test('levels follow the chosen series', async () => {
  mountHeatmap({ notes: [['2026-12-10', 4]], tasks: [['2026-12-09', 8]] })
  expect(cell('2026-12-10').attributes('data-level')).toBe('2')
  expect(cell('2026-12-09').attributes('data-level')).toBe('4')

  await wrapper.setProps({ series: 'notes' })
  expect(cell('2026-12-10').attributes('data-level')).toBe('4')
  expect(cell('2026-12-09').attributes('data-level')).toBe('0')

  await wrapper.setProps({ series: 'tasks' })
  expect(cell('2026-12-10').attributes('data-level')).toBe('0')
  expect(cell('2026-12-09').attributes('data-level')).toBe('4')
})

test('today is the only tab stop at first', () => {
  mountHeatmap()

  expect(wrapper.findAll('td[tabindex="0"]')).toHaveLength(1)
  expect(cell(today).attributes('tabindex')).toBe('0')
})

test('arrow keys move the tab stop and the focus, and never past today', async () => {
  mountHeatmap()
  cell(today).element.focus()

  await cell(today).trigger('keydown', { key: 'ArrowLeft' })
  expect(document.activeElement).toBe(cell('2026-12-03').element)
  expect(cell('2026-12-03').attributes('tabindex')).toBe('0')
  expect(cell(today).attributes('tabindex')).toBe('-1')

  await cell('2026-12-03').trigger('keydown', { key: 'ArrowUp' })
  expect(document.activeElement).toBe(cell('2026-12-02').element)

  await cell('2026-12-02').trigger('keydown', { key: 'End' })
  expect(document.activeElement).toBe(cell('2026-12-09').element)

  await cell('2026-12-09').trigger('keydown', { key: 'ArrowDown' })
  await cell(today).trigger('keydown', { key: 'ArrowDown' })
  expect(document.activeElement).toBe(cell(today).element)
})

test('other keys are left alone', async () => {
  mountHeatmap()
  const event = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })

  cell(today).element.dispatchEvent(event)

  expect(event.defaultPrevented).toBe(false)
  expect(cell(today).attributes('tabindex')).toBe('0')
})

test('spells out the focused day under the grid, and a hint otherwise', async () => {
  mountHeatmap({ notes: [['2026-12-10', 1]] })
  expect(detail()).toBe('Point at a day, or move with the arrow keys, to see its details.')

  await cell(today).trigger('focusin')
  expect(detail()).toBe('December 10, 2026: 1 note created, no task checked')

  await cell(today).trigger('focusout')
  expect(detail()).toContain('Point at a day')
})

test('spells out the day under the pointer, and a click makes it the tab stop', async () => {
  mountHeatmap({ tasks: [['2026-12-01', 5]] })

  await cell('2026-12-01').trigger('mouseenter')
  expect(detail()).toBe('December 1, 2026: no note created, 5 tasks checked')

  await cell('2026-12-01').trigger('click')
  expect(cell('2026-12-01').attributes('tabindex')).toBe('0')

  await wrapper.get('table').trigger('mouseleave')
  expect(detail()).toContain('Point at a day')
})

test('shows a legend of the five levels, hidden from screen readers', () => {
  mountHeatmap()

  const legend = wrapper.get('[data-testid="activity-heatmap-legend"]')
  expect(legend.attributes('aria-hidden')).toBe('true')
  expect(legend.findAll('.activity-cell').map((swatch) => swatch.attributes('data-level'))).toEqual([
    '0',
    '1',
    '2',
    '3',
    '4',
  ])
  expect(legend.text()).toContain('Less')
  expect(legend.text()).toContain('More')
})

test('starts scrolled to the latest weeks', () => {
  mountHeatmap()

  const scroller = wrapper.get('[data-testid="activity-heatmap-scroller"]').element
  expect(scroller.scrollLeft).toBe(scroller.scrollWidth)
})

test('draws nothing but the frame without weeks', () => {
  wrapper = mount(ActivityHeatmap, {
    props: { weeks: [], series: 'all', today },
    global: { plugins: [createI18n({ legacy: false, locale: 'en', messages })] },
  })

  expect(wrapper.findAll('tbody tr')).toHaveLength(0)
  expect(wrapper.find('td').exists()).toBe(false)
})

// Regression (issue #127): at midnight the grid moves by a week, not the day chosen.
test('the chosen day stays the same when a new week shifts the grid', async () => {
  mountHeatmap({ day: '2026-12-12' })
  await cell('2026-12-02').trigger('click')

  const { weeks } = activityStats({
    noteCounts: new Map(),
    taskCounts: new Map(),
    today: '2026-12-13',
    weekStart: 0,
  })
  await wrapper.setProps({ weeks, today: '2026-12-13' })

  expect(wrapper.findAll('td[tabindex="0"]').map((day) => day.attributes('data-day'))).toEqual(['2026-12-02'])
})

describe('on a touch screen', () => {
  const button = (name: string) => wrapper.get<HTMLButtonElement>(`button[aria-label="${name}"]`)
  const scrolled = vi.fn()

  function mountTouch(options: Options = {}) {
    stubScreen(390, { coarse: true })
    Element.prototype.scrollIntoView = scrolled
    return mountHeatmap(options)
  }

  test('today is spelled out at once, and marked in the grid', () => {
    mountTouch({ notes: [['2026-12-10', 1]] })

    expect(detail()).toBe('December 10, 2026: 1 note created, no task checked')
    expect(cell(today).attributes('data-shown')).toBe('true')
    expect(button('Next day').element.disabled).toBe(true)
  })

  test('the buttons step day by day from the one tapped, across weeks', async () => {
    mountTouch({ tasks: [['2026-12-05', 2]] })

    await cell('2026-12-06').trigger('click')
    await button('Previous day').trigger('click')

    expect(detail()).toBe('December 5, 2026: no note created, 2 tasks checked')
    expect(cell('2026-12-05').attributes('data-shown')).toBe('true')
    expect(scrolled).toHaveBeenCalled()
    await button('Next day').trigger('click')
    expect(detail()).toContain('December 6, 2026')
  })

  test('the first day of the grid has none before it', async () => {
    mountTouch()

    await wrapper.get('td[data-day]').trigger('click')

    expect(button('Previous day').element.disabled).toBe(true)
  })
})

test('with a mouse, there are no step buttons', () => {
  mountHeatmap()

  expect(wrapper.find('[data-testid="heatmap-stepper"]').exists()).toBe(false)
})
