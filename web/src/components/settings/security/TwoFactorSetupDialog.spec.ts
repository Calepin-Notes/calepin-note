import { beforeEach, expect, test, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import type { TwoFactorSetupResponse } from '@calepin/shared'
import { ApiError } from '@/api/errors'
import { dialogButton, mountWithStores } from '@/test/components'
import { expectAskedAgain } from '@/test/focus'
import TwoFactorSetupDialog from './TwoFactorSetupDialog.vue'

const enrolment: TwoFactorSetupResponse = {
  secret: 'JBSWY3DPEHPK3PXP',
  otpauthUrl: 'otpauth://totp/Calepin:a%40b.test?secret=JBSWY3DPEHPK3PXP&issuer=Calepin',
}
const codes = ['AAAAA-BBBBB', 'CCCCC-DDDDD']

const setup = vi.fn<(password: string) => Promise<TwoFactorSetupResponse>>()
const confirm = vi.fn<(code: string) => Promise<string[]>>()

beforeEach(() => {
  setup.mockReset().mockResolvedValue(enrolment)
  confirm.mockReset().mockResolvedValue(codes)
  localStorage.clear()
  sessionStorage.clear()
})

/** The `open` model as the dialog last set it. */
let shown = true

function mountDialog() {
  shown = true
  const wrapper = mountWithStores(TwoFactorSetupDialog, {
    open: true,
    setup,
    confirm,
    'onUpdate:open': (value: boolean) => {
      shown = value
      return wrapper.setProps({ open: value })
    },
  })
  return wrapper
}

type Dialog = ReturnType<typeof mountDialog>

async function givePassword(wrapper: Dialog, password = 'secret-password') {
  await wrapper.get('input[type="password"]').setValue(password)
  await dialogButton(wrapper, 'Continue').trigger('click')
  await flushPromises()
}

async function giveCode(wrapper: Dialog, code: string) {
  await wrapper.get('[data-testid="two-factor-enrolment"] input').setValue(code)
  await dialogButton(wrapper, 'Turn on').trigger('click')
  await flushPromises()
}

test('asks for the password first, and waits for it', () => {
  const wrapper = mountDialog()

  expect(wrapper.text()).toContain('Enter your password to start.')
  expect(dialogButton(wrapper, 'Continue').attributes('disabled')).toBeDefined()
  expect(wrapper.find('[data-testid="two-factor-enrolment"]').exists()).toBe(false)
})

test('shows the QR code and the key to type, then puts the focus in the code field', async () => {
  const wrapper = mountDialog()

  await givePassword(wrapper)

  expect(setup).toHaveBeenCalledExactlyOnceWith('secret-password')
  expect(wrapper.get('[data-testid="copyable-value"]').text()).toBe(enrolment.secret)
  await expect.poll(() => wrapper.find('[data-testid="two-factor-qr"]').exists()).toBe(true)
  expect(wrapper.get('[data-testid="two-factor-qr"]').attributes('aria-label')).toBe(
    'QR code to scan with your authenticator app'
  )
  const input = wrapper.get('[data-testid="two-factor-enrolment"] input')
  expect(input.attributes('autocomplete')).toBe('one-time-code')
  expect(document.activeElement).toBe(input.element)
  expect(wrapper.find('input[type="password"]').exists()).toBe(false)
  expect(wrapper.text()).not.toContain('Use a recovery code')
})

test('reports a wrong password as such and stays on the first step', async () => {
  setup.mockRejectedValue(new ApiError(400, 'E_INVALID_CREDENTIALS'))
  const wrapper = mountDialog()

  await givePassword(wrapper, 'wrong')

  expect(wrapper.get('[role="alert"]').text()).toBe('Incorrect password.')
  expect(document.activeElement).toBe(wrapper.get('input[type="password"]').element)
  expect(wrapper.find('[data-testid="two-factor-enrolment"]').exists()).toBe(false)
})

test('turns it on with the code and shows the recovery codes once', async () => {
  const wrapper = mountDialog()
  await givePassword(wrapper)

  await giveCode(wrapper, '123 456')

  expect(confirm).toHaveBeenCalledExactlyOnceWith('123456')
  expect(wrapper.findAll('[data-testid="recovery-code"]').map((item) => item.text())).toEqual(codes)
  expect(wrapper.text()).toContain('Two-factor authentication is on.')
  expect(wrapper.text()).not.toContain(enrolment.secret)
  expect(document.activeElement).toBe(wrapper.get('[data-testid="recovery-codes"]').element)
  expect(wrapper.findAll('dialog button').map((button) => button.text())).not.toContain('Cancel')
})

test('asks again for an incomplete code without calling the server', async () => {
  const wrapper = mountDialog()
  await givePassword(wrapper)

  await giveCode(wrapper, '123')

  expect(confirm).not.toHaveBeenCalled()
  expect(wrapper.get('[role="alert"]').text()).toBe('Enter the 6 digits of the code.')
  expectAskedAgain(wrapper.get<HTMLInputElement>('[data-testid="two-factor-enrolment"] input').element)
})

test('keeps the secret on screen when the code is refused', async () => {
  confirm.mockRejectedValue(new ApiError(401, 'E_TWO_FACTOR_INVALID_CODE'))
  const wrapper = mountDialog()
  await givePassword(wrapper)

  await giveCode(wrapper, '000000')

  expect(wrapper.get('[role="alert"]').text()).toContain('This code is not valid')
  expectAskedAgain(wrapper.get<HTMLInputElement>('[data-testid="two-factor-enrolment"] input').element)
  expect(wrapper.get('[data-testid="copyable-value"]').text()).toBe(enrolment.secret)
  expect(wrapper.find('[data-testid="recovery-code"]').exists()).toBe(false)
})

test('"I saved them" closes the dialog, which forgets the codes', async () => {
  const wrapper = mountDialog()
  await givePassword(wrapper)
  await giveCode(wrapper, '123456')

  await dialogButton(wrapper, 'I saved them').trigger('click')
  expect(shown).toBe(false)
  await wrapper.setProps({ open: true })

  expect(wrapper.find('[data-testid="recovery-code"]').exists()).toBe(false)
  expect(wrapper.find('input[type="password"]').exists()).toBe(true)
})

test('leaving before the code confirms nothing and forgets the secret', async () => {
  const wrapper = mountDialog()
  await givePassword(wrapper)

  await dialogButton(wrapper, 'Cancel').trigger('click')
  await wrapper.setProps({ open: true })

  expect(confirm).not.toHaveBeenCalled()
  expect(wrapper.find('[data-testid="copyable-value"]').exists()).toBe(false)
  expect((wrapper.get('input[type="password"]').element as HTMLInputElement).value).toBe('')
})

test('writes neither the secret nor the codes to the storage of the device', async () => {
  const wrapper = mountDialog()
  await givePassword(wrapper)
  await giveCode(wrapper, '123456')

  const stored = JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage })
  expect(stored).not.toContain(enrolment.secret)
  expect(stored).not.toContain(codes[0])
  expect(window.location.href).not.toContain(enrolment.secret)
})

test('cannot be closed while the code is being confirmed: the recovery codes are shown afterwards', async () => {
  let answer: (codes: string[]) => void = () => undefined
  confirm.mockReturnValue(new Promise<string[]>((resolve) => (answer = resolve)))
  const wrapper = mountDialog()
  await givePassword(wrapper)
  await wrapper.get('[data-testid="two-factor-enrolment"] input').setValue('123456')
  await dialogButton(wrapper, 'Turn on').trigger('click')

  const escape = new Event('cancel', { cancelable: true })
  wrapper.get('dialog').element.dispatchEvent(escape)
  await wrapper.get('dialog').trigger('close')
  await dialogButton(wrapper, 'Cancel').trigger('click')

  expect(escape.defaultPrevented).toBe(true)
  expect(dialogButton(wrapper, 'Cancel').attributes('disabled')).toBeDefined()
  expect(shown).toBe(true)

  answer(codes)
  await flushPromises()

  expect(shown).toBe(true)
  expect(wrapper.findAll('[data-testid="recovery-code"]').map((item) => item.text())).toEqual(codes)
})

test('cannot be closed while the password is being checked', async () => {
  let answer: (enrolment: TwoFactorSetupResponse) => void = () => undefined
  setup.mockReturnValue(new Promise<TwoFactorSetupResponse>((resolve) => (answer = resolve)))
  const wrapper = mountDialog()
  await wrapper.get('input[type="password"]').setValue('secret-password')
  await dialogButton(wrapper, 'Continue').trigger('click')

  await wrapper.get('dialog').trigger('close')

  expect(shown).toBe(true)
  answer(enrolment)
  await flushPromises()
  expect(wrapper.get('[data-testid="copyable-value"]').text()).toBe(enrolment.secret)
})

test('the recovery codes only leave with "I saved them", not with Escape', async () => {
  const wrapper = mountDialog()
  await givePassword(wrapper)
  await giveCode(wrapper, '123456')

  const escape = new Event('cancel', { cancelable: true })
  wrapper.get('dialog').element.dispatchEvent(escape)
  await wrapper.get('dialog').trigger('close')

  expect(escape.defaultPrevented).toBe(true)
  expect(shown).toBe(true)
  expect(wrapper.findAll('[data-testid="recovery-code"]')).toHaveLength(codes.length)

  await dialogButton(wrapper, 'I saved them').trigger('click')
  expect(shown).toBe(false)
})

test('can be left with Escape before anything is confirmed', async () => {
  const wrapper = mountDialog()
  await givePassword(wrapper)

  await wrapper.get('dialog').trigger('close')

  expect(shown).toBe(false)
})

test('goes back to the password, without the dead QR code, when the setup expired', async () => {
  confirm.mockRejectedValue(new ApiError(409, 'E_TWO_FACTOR_SETUP_EXPIRED'))
  const wrapper = mountDialog()
  await givePassword(wrapper)
  await expect.poll(() => wrapper.find('[data-testid="two-factor-qr"]').exists()).toBe(true)

  await giveCode(wrapper, '123456')

  expect(wrapper.find('[data-testid="two-factor-enrolment"]').exists()).toBe(false)
  expect(wrapper.find('[data-testid="two-factor-qr"]').exists()).toBe(false)
  expect(wrapper.find('[data-testid="copyable-value"]').exists()).toBe(false)
  expect(wrapper.get('[role="alert"]').text()).toBe(
    'The setup took too long and has expired. Enter your password to start again.'
  )
  const password = wrapper.get('input[type="password"]')
  expect(document.activeElement).toBe(password.element)
  expect(shown).toBe(true)

  // Starting again asks the server for a new secret and an empty code.
  confirm.mockResolvedValue(codes)
  await givePassword(wrapper)
  expect(setup).toHaveBeenCalledTimes(2)
  expect((wrapper.get('[data-testid="two-factor-enrolment"] input').element as HTMLInputElement).value).toBe(
    ''
  )
  expect(wrapper.find('[role="alert"]').exists()).toBe(false)
})
