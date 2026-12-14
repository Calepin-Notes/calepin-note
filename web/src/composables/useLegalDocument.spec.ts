import { expect, test, vi } from 'vitest'
import { defineComponent, nextTick, ref, type Ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { documentKey, type LegalLoaders } from '@/legal/documents'
import { testI18n } from '@/test/i18n'
import { useLegalDocument } from './useLegalDocument'

function setup(page: Ref<string>, loaders: LegalLoaders) {
  const i18n = testI18n()
  let result!: ReturnType<typeof useLegalDocument>
  const wrapper = mount(
    defineComponent({
      setup() {
        result = useLegalDocument(page, loaders)
        return () => null
      },
    }),
    { global: { plugins: [i18n] } }
  )
  return { wrapper, i18n, result }
}

const loaders: LegalLoaders = {
  [documentKey('terms', 'en')]: async () => '# Terms',
  [documentKey('terms', 'fr')]: async () => '# Conditions',
  [documentKey('privacy', 'en')]: async () => '# Privacy',
}

test('is loading, then ready with the page in the interface language', async () => {
  const { result } = setup(ref('terms'), loaders)
  expect(result.state.value).toBe('loading')

  await flushPromises()

  expect(result.state.value).toBe('ready')
  expect(result.document.value).toEqual({ source: '# Terms', locale: 'en' })
})

test('loads the page again when the language changes', async () => {
  const { result, i18n } = setup(ref('terms'), loaders)
  await flushPromises()

  i18n.global.locale.value = 'fr'
  await nextTick()
  await flushPromises()

  expect(result.document.value).toEqual({ source: '# Conditions', locale: 'fr' })
})

test('falls back to the other language', async () => {
  const { result, i18n } = setup(ref('privacy'), loaders)
  i18n.global.locale.value = 'fr'
  await nextTick()
  await flushPromises()

  expect(result.document.value?.locale).toBe('en')
})

test('an unknown page is not found', async () => {
  const { result } = setup(ref('cookies'), loaders)

  await flushPromises()

  expect(result.state.value).toBe('notFound')
  expect(result.document.value).toBeNull()
})

test('follows the page that changes', async () => {
  const page = ref('terms')
  const { result } = setup(page, loaders)
  await flushPromises()

  page.value = 'privacy'
  await nextTick()
  await flushPromises()

  expect(result.document.value?.source).toBe('# Privacy')
})

test('a file that fails to load is an error, and can be retried', async () => {
  const load = vi.fn<() => Promise<string>>().mockRejectedValueOnce(new Error('offline'))
  load.mockResolvedValue('# Terms')
  const { result } = setup(ref('terms'), { [documentKey('terms', 'en')]: load })
  await flushPromises()
  expect(result.state.value).toBe('error')

  await result.load()

  expect(result.state.value).toBe('ready')
})
