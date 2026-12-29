import { expect, test } from 'vitest'
import { closesFence, fencedLines, fenceRoles, openingFence } from './code_fences.js'

/** One letter per line: `o`pening, `c`ontent, `e`nd (closing), `.` outside. */
const letters = { opening: 'o', content: 'c', closing: 'e' }
const rolesOf = (...lines: string[]) =>
  fenceRoles(lines)
    .map((role) => (role ? letters[role] : '.'))
    .join('')

test('flags the fences and the lines they enclose', () => {
  expect(fencedLines(['a', '```', 'b', '```', 'c'])).toEqual([false, true, true, true, false])
})

test('reads the character and length of an opening fence', () => {
  expect(openingFence('```ts')).toEqual({ char: '`', length: 3 })
  expect(openingFence('~~~~ js `x`')).toEqual({ char: '~', length: 4 })
  expect(openingFence('text')).toBeNull()
  // Backticks in the info string: inline code, not a fence.
  expect(openingFence('```a` b')).toBeNull()
})

test('closes a fence only with the same character, at least as long, without info string', () => {
  const open = { char: '`', length: 4 }

  expect(closesFence('````', open)).toBe(true)
  expect(closesFence('`````  ', open)).toBe(true)
  expect(closesFence('```', open)).toBe(false)
  expect(closesFence('~~~~', open)).toBe(false)
  expect(closesFence('````ts', open)).toBe(false)
})

test('a tilde line inside a backtick block does not close it, nor the reverse', () => {
  expect(rolesOf('```', '~~~', '- [x] a', '```', '- [x] b')).toBe('occe.')
  expect(rolesOf('~~~', '```', 'x', '~~~', 'y')).toBe('occe.')
})

test('a shorter fence or one with an info string does not close the block', () => {
  expect(rolesOf('````', '```', 'x', '```js', '````', 'y')).toBe('occce.')
})

test('an unclosed fence runs to the end of the body', () => {
  expect(rolesOf('a', '~~~', 'b')).toBe('.oc')
})

test('takes up to three spaces before a fence, four make indented code', () => {
  expect(rolesOf('   ```', 'x', '   ```', 'y')).toBe('oce.')
  expect(rolesOf('    ```', 'x')).toBe('..')
  expect(rolesOf('```', '    ```', '```')).toBe('oce')
})

test('measures the indentation of a fence from the item that holds it', () => {
  const nested = ['1. a', '   - b', '     - c']

  expect(rolesOf(...nested, '', '       ```', '       x', '       ```', 'y')).toBe('....oce.')
  expect(rolesOf(...nested, '          ```', '       x', '          ```', 'y')).toBe('...oce.')
  // Four characters past the content: indented code.
  expect(rolesOf(...nested, '', '           ```', '       x')).toBe('......')
  expect(rolesOf('- a', '- b', '', '      ```', 'x')).toBe('.....')
})

test('a closing fence is measured from the same item', () => {
  expect(rolesOf('- a', '  - b', '    ```', '        ```', '    ```', '    x')).toBe('..oce.')
})

test('the code of an item ends with the item, blank lines aside', () => {
  expect(rolesOf('- a', '  ```', '', '  x', '- b', '  text')).toBe('.occ..')
  expect(rolesOf('- a', '  ```', '  x', 'text', '', '- [ ] b')).toBe('.oc...')
})

test('finds the code that starts on the line of an item', () => {
  expect(rolesOf('- ```js', '  x', '  ```', '- b')).toBe('oce.')
  expect(rolesOf('- 1. ```', '     x', '     ```', 'y')).toBe('oce.')
})

test('tells two blocks in a row apart', () => {
  expect(rolesOf('```', 'x', '```', '```', 'y', '```')).toBe('oceoce')
})

test('reads tabs as CommonMark does', () => {
  expect(rolesOf('- a', '\t```', '\tx', '\t```', 'y')).toBe('.oce.')
  expect(rolesOf('-\ta', '\t-\tb', '\t\t```', '\t\tx', '\t\t```', 'y')).toBe('..oce.')
  expect(rolesOf('\t```', 'x')).toBe('..')
})

test('a separator starts no item, nor does an item holding indented code open a fence', () => {
  expect(rolesOf('* * *', '  ```', 'x', '```', 'y')).toBe('.oce.')
  expect(rolesOf('-     ```', '  x')).toBe('..')
})

test('an empty item takes the lines indented under it', () => {
  expect(rolesOf('- a', '  -', '    ```', '    x', '    ```', 'y')).toBe('..oce.')
})

test('reads Windows line endings', () => {
  expect(rolesOf('- a\r', '  ```\r', '\r', '  x\r', '  ```\r', 'y\r')).toBe('.occe.')
})
