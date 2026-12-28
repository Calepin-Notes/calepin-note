import { expect, test, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { testI18n } from '@/test/i18n'
import { signOutKey } from '@/composables/useSignOut'
import SignOutSection from './SignOutSection.vue'

test('asks the layout to sign out', async () => {
  const signOut = vi.fn()
  const wrapper = mount(SignOutSection, {
    global: { plugins: [testI18n()], provide: { [signOutKey as symbol]: signOut } },
  })

  await wrapper.get('button').trigger('click')

  expect(wrapper.get('button').text()).toBe('Sign out')
  expect(signOut).toHaveBeenCalledTimes(1)
})

test('refuses to render outside the signed-in layout', () => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)

  expect(() => mount(SignOutSection, { global: { plugins: [testI18n()] } })).toThrow('signed-in layout')
})
