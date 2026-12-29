import { expect, test } from 'vitest'
import { renderTemplate } from '@calepin/shared'
import { templateExample, templatePlaceholders } from './template_syntax'

const words = {
  title: 'Meeting',
  tag: 'team "A"',
  notebook: 'Work',
  agent: 'list the attendees',
  heading: 'Agenda',
}

test('writes an example template that renders as documented', () => {
  const rendered = renderTemplate(templateExample(words), { now: new Date(2026, 11, 8), locale: 'en' })

  expect(rendered).toEqual({
    title: 'Meeting Dec 8, 2026',
    body: '# Meeting Dec 8, 2026\n\n## Agenda\n\n- ',
    tags: ['team "A"'],
    notebook: ['Work'],
    status: 'active',
  })
})

test('documents one token per placeholder', () => {
  expect(templatePlaceholders.map(({ key }) => key)).toEqual([
    'date',
    'time',
    'datetime',
    'pattern',
    'title',
    'escaped',
  ])
})
