import { expect, test } from 'vitest'
import type { RenderedTemplate } from '@calepin/shared'
import { buildNotebook, buildTemplate } from './entities'
import { newNoteFields, resolveNotebook } from './local_api_library'
import { LocalApiError } from './local_api_routes'

const context = (id: string) => ({ userId: 'user-1', id, now: '2026-01-15T10:00:00.000Z' })
const inbox = buildNotebook(context('nb-inbox'), {
  name: 'Inbox',
  parentId: null,
  position: 2,
  isDefault: true,
})
const work = buildNotebook(context('nb-work'), { name: 'Work', parentId: null, position: 1 })
const otherWork = buildNotebook(context('nb-work-2'), { name: ' work ', parentId: inbox.id, position: 1 })

function refusal(read: () => unknown): LocalApiError {
  try {
    read()
  } catch (error) {
    if (error instanceof LocalApiError) return error
  }
  throw new Error('expected a refusal')
}

test('no reference gives the default notebook', () => {
  expect(resolveNotebook([work, inbox], undefined)).toBe(inbox)
})

test('finds a notebook by id or by name', () => {
  expect(resolveNotebook([work, inbox], 'nb-inbox')).toBe(inbox)
  expect(resolveNotebook([work, inbox], 'WORK')).toBe(work)
})

test('a missing notebook answers 404', () => {
  expect(refusal(() => resolveNotebook([work], 'Home'))).toMatchObject({
    status: 404,
    code: 'notebook_not_found',
  })
})

test('two notebooks with the name answer 422 with their ids', () => {
  const error = refusal(() => resolveNotebook([work, otherWork], 'work'))

  expect(error).toMatchObject({ status: 422, code: 'ambiguous_notebook' })
  expect(error.details).toEqual({ candidates: ['nb-work', 'nb-work-2'] })
})

test('no notebook at all answers 422', () => {
  expect(refusal(() => resolveNotebook([], undefined)).code).toBe('no_notebook')
})

const template = buildTemplate(context('tpl'), { title: 'Daily' })
const rendered: RenderedTemplate = {
  title: '',
  body: 'From template',
  tags: ['daily'],
  notebook: ['Journal'],
  status: 'active',
}

test('a note without template takes the request fields', () => {
  expect(newNoteFields({ title: 'T', tags: ['a'] }, null, null)).toEqual({
    title: 'T',
    body: '',
    tags: ['a'],
    status: null,
    notebook: null,
  })
})

test('a template fills what the request leaves out, its title falling back to the template name', () => {
  expect(newNoteFields({ body: 'Mine' }, template, rendered)).toEqual({
    title: 'Daily',
    body: 'Mine',
    tags: ['daily'],
    status: 'active',
    notebook: ['Journal'],
  })
})

test('a notebook in the request replaces the template notebook', () => {
  expect(newNoteFields({ notebook: 'Work' }, template, rendered).notebook).toBeNull()
})
