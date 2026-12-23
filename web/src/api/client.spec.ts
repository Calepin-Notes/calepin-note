import { afterEach, expect, test, vi } from 'vitest'
import { i18n } from '@/i18n'
import { apiRequest } from './client'

afterEach(() => {
  i18n.global.locale.value = 'en'
  vi.unstubAllGlobals()
})

test('asks the server for messages in the language shown, not the browser language', async () => {
  const fetchMock = vi.fn().mockImplementation(async () => new Response('{}', { status: 200 }))
  vi.stubGlobal('fetch', fetchMock)

  await apiRequest('GET', '/api/auth/me')
  i18n.global.locale.value = 'fr'
  await apiRequest('GET', '/api/auth/me')

  const languages = fetchMock.mock.calls.map(([, init]) => new Headers(init.headers).get('Accept-Language'))
  expect(languages).toEqual(['en', 'fr'])
})
