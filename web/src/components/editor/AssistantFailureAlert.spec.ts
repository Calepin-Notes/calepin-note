import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { testI18n } from '@/test/i18n'
import AssistantFailureAlert from './AssistantFailureAlert.vue'

const mountAlert = (props: { canRetry: boolean; atTop?: boolean }) =>
  mount(AssistantFailureAlert, {
    props: { failure: { code: 'refused', detail: 'No.' }, ...props },
    global: { plugins: [testI18n()] },
  })

test('shows the failure with the words of the provider, and both actions', async () => {
  const alert = mountAlert({ canRetry: true })
  const [retry, dismiss] = alert.findAll('button')

  await retry?.trigger('click')
  await dismiss?.trigger('click')

  expect(alert.text()).toContain('The AI provider declined this request. (No.)')
  expect(alert.emitted()).toMatchObject({ retry: [[]], dismiss: [[]] })
})

test('offers no retry when the request cannot be sent', () => {
  expect(
    mountAlert({ canRetry: false })
      .findAll('button')
      .map((button) => button.text())
  ).toEqual(['Dismiss'])
})

test('leaves the bottom of the editor to the keyboard of a phone', () => {
  expect(mountAlert({ canRetry: true, atTop: true }).classes()).toContain('top-2')
  expect(mountAlert({ canRetry: true }).classes()).toContain('bottom-2')
})
