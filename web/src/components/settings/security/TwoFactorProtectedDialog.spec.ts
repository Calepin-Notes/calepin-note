import { beforeEach, expect, test, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import type { TwoFactorProtectedInput } from '@calepin/shared'
import { ApiError } from '@/api/errors'
import { dialogButton, mountWithStores } from '@/test/components'
import { expectAskedAgain } from '@/test/focus'
import TwoFactorProtectedDialog from './TwoFactorProtectedDialog.vue'

const action = vi.fn<(input: TwoFactorProtectedInput) => Promise<string[] | null>>()

beforeEach(() => {
  action.mockReset().mockResolvedValue(null)
})

/** The `open` model as the dialog last set it. */
let shown = true

function mountDialog() {
  shown = true
  const wrapper = mountWithStores(TwoFactorProtectedDialog, {
    open: true,
    title: 'Turn off two-factor authentication?',
    intro: 'Signing in will only ask for your password.',
    submitLabel: 'Turn off',
    action,
    'onUpdate:open': (value: boolean) => {
      shown = value
      return wrapper.setProps({ open: value })
    },
  })
  return wrapper
}

type Dialog = ReturnType<typeof mountDialog>

async function fill(wrapper: Dialog, password: string, code: string) {
  await wrapper.get('input[type="password"]').setValue(password)
  await wrapper.get('input[type="text"]').setValue(code)
  await dialogButton(wrapper, 'Turn off').trigger('click')
  await flushPromises()
}

test('says what will happen and waits for the password', () => {
  const wrapper = mountDialog()

  expect(wrapper.get('h2').text()).toBe('Turn off two-factor authentication?')
  expect(wrapper.text()).toContain('Signing in will only ask for your password.')
  expect(dialogButton(wrapper, 'Turn off').attributes('disabled')).toBeDefined()
})

test('runs the action with the password and the code, then closes', async () => {
  const wrapper = mountDialog()

  await fill(wrapper, 'secret-password', '123 456')

  expect(action).toHaveBeenCalledExactlyOnceWith({ password: 'secret-password', code: '123456' })
  expect(shown).toBe(false)
})

test('takes a recovery code instead of a code of the app', async () => {
  const wrapper = mountDialog()

  await dialogButton(wrapper, 'Use a recovery code').trigger('click')
  await fill(wrapper, 'secret-password', 'k7qmx-4tprd')

  expect(action).toHaveBeenCalledExactlyOnceWith({
    password: 'secret-password',
    recoveryCode: 'K7QMX-4TPRD',
  })
})

test('shows once the new recovery codes the action answers', async () => {
  action.mockResolvedValue(['AAAAA-BBBBB', 'CCCCC-DDDDD'])
  const wrapper = mountDialog()

  await fill(wrapper, 'secret-password', '123456')

  expect(shown).toBe(true)
  expect(wrapper.findAll('[data-testid="recovery-code"]').map((item) => item.text())).toEqual([
    'AAAAA-BBBBB',
    'CCCCC-DDDDD',
  ])
  expect(wrapper.find('input').exists()).toBe(false)
  expect(document.activeElement).toBe(wrapper.get('[data-testid="recovery-codes"]').element)

  await dialogButton(wrapper, 'I saved them').trigger('click')
  await wrapper.setProps({ open: true })

  expect(wrapper.find('[data-testid="recovery-code"]').exists()).toBe(false)
})

test('asks again for an incomplete code without running the action', async () => {
  const wrapper = mountDialog()

  await fill(wrapper, 'secret-password', '12')

  expect(action).not.toHaveBeenCalled()
  expect(wrapper.get('[role="alert"]').text()).toBe('Enter the 6 digits of the code.')
  expectAskedAgain(wrapper.get<HTMLInputElement>('input[type="text"]').element)
})

test('reports a wrong password as such and stays open', async () => {
  action.mockRejectedValue(new ApiError(400, 'E_INVALID_CREDENTIALS'))
  const wrapper = mountDialog()

  await fill(wrapper, 'wrong', '123456')

  expect(wrapper.get('[role="alert"]').text()).toBe('Incorrect password.')
  expectAskedAgain(wrapper.get<HTMLInputElement>('input[type="password"]').element)
  expect(shown).toBe(true)
})

test('reports a refused code and too many attempts', async () => {
  action.mockRejectedValueOnce(new ApiError(401, 'E_TWO_FACTOR_INVALID_CODE'))
  action.mockRejectedValueOnce(new ApiError(429, 'E_TOO_MANY_REQUESTS'))
  const wrapper = mountDialog()

  await fill(wrapper, 'secret-password', '000000')
  expect(wrapper.get('[role="alert"]').text()).toContain('This code is not valid')
  expectAskedAgain(wrapper.get<HTMLInputElement>('input[type="text"]').element)

  await dialogButton(wrapper, 'Turn off').trigger('click')
  await flushPromises()
  expect(wrapper.get('[role="alert"]').text()).toBe('Too many attempts. Try again later.')
})

test('cancelling runs nothing and empties the form', async () => {
  const wrapper = mountDialog()
  await wrapper.get('input[type="password"]').setValue('secret-password')

  await dialogButton(wrapper, 'Cancel').trigger('click')
  await wrapper.setProps({ open: true })

  expect(action).not.toHaveBeenCalled()
  expect((wrapper.get('input[type="password"]').element as HTMLInputElement).value).toBe('')
})

test('cannot be closed while the request is away: the new codes are shown afterwards', async () => {
  let answer: (codes: string[] | null) => void = () => undefined
  action.mockReturnValue(new Promise<string[] | null>((resolve) => (answer = resolve)))
  const wrapper = mountDialog()
  await fill(wrapper, 'secret-password', '123456')

  const escape = new Event('cancel', { cancelable: true })
  wrapper.get('dialog').element.dispatchEvent(escape)
  await wrapper.get('dialog').trigger('close')
  await dialogButton(wrapper, 'Cancel').trigger('click')

  expect(escape.defaultPrevented).toBe(true)
  expect(dialogButton(wrapper, 'Cancel').attributes('disabled')).toBeDefined()
  expect(shown).toBe(true)

  answer(['AAAAA-BBBBB'])
  await flushPromises()

  expect(shown).toBe(true)
  expect(wrapper.findAll('[data-testid="recovery-code"]').map((item) => item.text())).toEqual(['AAAAA-BBBBB'])
})

test('the new codes only leave with "I saved them", not with Escape', async () => {
  action.mockResolvedValue(['AAAAA-BBBBB'])
  const wrapper = mountDialog()
  await fill(wrapper, 'secret-password', '123456')

  await wrapper.get('dialog').trigger('close')

  expect(shown).toBe(true)
  expect(wrapper.findAll('[data-testid="recovery-code"]')).toHaveLength(1)

  await dialogButton(wrapper, 'I saved them').trigger('click')
  expect(shown).toBe(false)
})

test('can be left with Escape before anything is sent', async () => {
  const wrapper = mountDialog()

  await wrapper.get('dialog').trigger('close')

  expect(shown).toBe(false)
  expect(action).not.toHaveBeenCalled()
})
