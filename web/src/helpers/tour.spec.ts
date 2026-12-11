import { afterEach, expect, test, vi } from 'vitest'
import { findTourAnchor, moveTourStep, tourAnchors, tourStepIds, tourSteps } from './tour'

afterEach(() => {
  document.body.innerHTML = ''
})

test('the wide tour has the eight steps of the issue, in order', () => {
  expect(tourSteps('wide').map((step) => step.id)).toEqual([
    'newNote',
    'newNotebook',
    'search',
    'statuses',
    'tags',
    'sync',
    'agents',
    'settings',
  ])
  expect(tourSteps('wide').map((step) => step.id)).toEqual([...tourStepIds])
})

test('the AI agents step points to the Settings link', () => {
  expect(tourSteps('wide').find((step) => step.id === 'agents')?.anchor).toBe('settings')
})

test('the phone tour is shorter and changes column once, from the sidebar to the list', () => {
  const phone = tourSteps('phone')

  expect(phone.length).toBeLessThan(tourSteps('wide').length)
  expect(phone.map((step) => step.pane)).toEqual(['sidebar', 'sidebar', 'sidebar', 'list', 'list'])
  expect(phone.every((step) => step.pane !== 'editor')).toBe(true)
})

test('every step uses a known anchor', () => {
  expect(tourSteps('wide').every((step) => tourAnchors.includes(step.anchor))).toBe(true)
})

test('moves inside the tour only', () => {
  expect(moveTourStep(0, 1, 8)).toBe(1)
  expect(moveTourStep(0, -1, 8)).toBe(0)
  expect(moveTourStep(7, 1, 8)).toBe(7)
  expect(moveTourStep(0, 1, 0)).toBe(0)
})

test('finds the control of an anchor, null when it is missing', () => {
  document.body.innerHTML = '<button data-tour="search">Search</button>'

  expect(findTourAnchor(document, 'search')?.textContent).toBe('Search')
  expect(findTourAnchor(document, 'tags')).toBeNull()
})

test('prefers the control that is on screen', () => {
  document.body.innerHTML =
    '<span data-tour="sync" id="hidden"></span><span data-tour="sync" id="shown"></span>'
  const shown = document.getElementById('shown') as HTMLElement
  vi.spyOn(shown, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 10, 10))

  expect(findTourAnchor(document, 'sync')?.id).toBe('shown')
})
