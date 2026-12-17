import { expect, test } from 'vitest'
import { commandLabel } from './command_label'

const t = (key: string) => `translated:${key}`

test('translates the label of an app command', () => {
  expect(commandLabel({ label: 'commands.newNote' }, t)).toBe('translated:commands.newNote')
})

test('shows the plain text of a plugin command as it is', () => {
  expect(commandLabel({ label: '', text: 'Insert date' }, t)).toBe('Insert date')
})
