import { expect, test } from 'vitest'
import type { Notebook } from '@calepin/shared'
import { buildNotebook } from './entities'
import { planTemplateNotebook } from './template_notebook'

function notebook(id: string, parentId: string | null, name = id): Notebook {
  return buildNotebook({ userId: 'u', id, now: '2026-01-01T00:00:00.000Z' }, { name, parentId, position: 1 })
}

const notebooks = [
  notebook('work', null, 'Work'),
  notebook('clients', 'work', 'Clients'),
  notebook('home', null, 'Home'),
  notebook('recipes', 'home', 'Recipes'),
]
const homeScope = new Set(['home', 'recipes'])

test('uses an existing notebook outside any workspace', () => {
  expect(planTemplateNotebook(notebooks, ['work', 'clients'], null)).toEqual({
    kind: 'existing',
    id: 'clients',
  })
})

test('uses an existing notebook inside the workspace', () => {
  expect(planTemplateNotebook(notebooks, ['Recipes'], homeScope)).toEqual({ kind: 'existing', id: 'recipes' })
})

test('keeps the caller notebook when the named one lies outside the workspace', () => {
  expect(planTemplateNotebook(notebooks, ['Work'], homeScope)).toBeNull()
})

test('keeps the caller notebook without a path or with blank names', () => {
  expect(planTemplateNotebook(notebooks, [], null)).toBeNull()
  expect(planTemplateNotebook(notebooks, ['  '], null)).toBeNull()
})

test('creates a missing top-level notebook outside any workspace', () => {
  expect(planTemplateNotebook(notebooks, [' Travail '], null)).toEqual({
    kind: 'create',
    parentId: null,
    names: ['Travail'],
  })
})

test('creates only the missing part of a path below its deepest existing notebook', () => {
  expect(planTemplateNotebook(notebooks, ['Work', 'Clients', 'Acme', '2026'], null)).toEqual({
    kind: 'create',
    parentId: 'clients',
    names: ['Acme', '2026'],
  })
})

test('creates a missing path inside the workspace below its existing part', () => {
  expect(planTemplateNotebook(notebooks, ['Home', 'Garden'], homeScope)).toEqual({
    kind: 'create',
    parentId: 'home',
    names: ['Garden'],
  })
})

test('creates a missing notebook under the workspace root', () => {
  expect(planTemplateNotebook(notebooks, ['Garden'], homeScope)).toEqual({
    kind: 'create',
    parentId: 'home',
    names: ['Garden'],
  })
})

test('resolves a path from a nested workspace root, its own name optional', () => {
  const scope = new Set(['clients'])

  expect(planTemplateNotebook(notebooks, ['Clients', 'Acme'], scope)).toEqual({
    kind: 'create',
    parentId: 'clients',
    names: ['Acme'],
  })
  expect(planTemplateNotebook(notebooks, ['Acme'], scope)).toEqual({
    kind: 'create',
    parentId: 'clients',
    names: ['Acme'],
  })
})

test('keeps the caller notebook when the existing part of the path lies outside the workspace', () => {
  expect(planTemplateNotebook(notebooks, ['Work', 'New'], homeScope)).toBeNull()
})

test('keeps the caller notebook when the workspace root is unknown', () => {
  expect(planTemplateNotebook(notebooks, ['Garden'], new Set(['gone']))).toBeNull()
})

test('uses the existing path below the workspace root when the template is applied again', () => {
  const grown = [...notebooks, notebook('garden', 'home', 'Garden'), notebook('herbs', 'garden', 'Herbs')]

  expect(planTemplateNotebook(grown, ['Garden', 'Herbs'], homeScope)).toEqual({
    kind: 'existing',
    id: 'herbs',
  })
})

test('uses the existing path below a nested workspace root, its own name included', () => {
  const grown = [...notebooks, notebook('acme', 'clients', 'Acme')]

  expect(planTemplateNotebook(grown, ['Clients', 'Acme'], new Set(['clients', 'acme']))).toEqual({
    kind: 'existing',
    id: 'acme',
  })
})

test('prefers the same-name notebook of the workspace over a top-level one', () => {
  const twins = [notebook('other-recipes', null, 'Recipes'), ...notebooks]

  expect(planTemplateNotebook(twins, ['Recipes'], homeScope)).toEqual({ kind: 'existing', id: 'recipes' })
})

test('finds a single name deep inside the workspace before one outside it', () => {
  const twins = [
    notebook('top-ideas', null, 'Ideas'),
    ...notebooks,
    notebook('home-ideas', 'recipes', 'Ideas'),
  ]
  const scope = new Set([...homeScope, 'home-ideas'])

  expect(planTemplateNotebook(twins, ['Ideas'], scope)).toEqual({ kind: 'existing', id: 'home-ideas' })
})
