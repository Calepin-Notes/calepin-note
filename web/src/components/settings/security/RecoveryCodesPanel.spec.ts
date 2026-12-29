import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'
import { testI18n } from '@/test/i18n'
import { noticeOf } from '@/test/notices'
import * as download from '@/helpers/download'
import RecoveryCodesPanel from './RecoveryCodesPanel.vue'

const codes = ['AAAAA-BBBBB', 'CCCCC-DDDDD', 'EEEEE-FFFFF']

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

beforeEach(() => setActivePinia(createPinia()))

function mountPanel(list: string[] = codes) {
  return mount(RecoveryCodesPanel, {
    props: { codes: list },
    global: { plugins: [testI18n()] },
    attachTo: document.body,
  })
}

const button = (wrapper: ReturnType<typeof mountPanel>, text: string) => {
  const found = wrapper.findAll('button').find((candidate) => candidate.text() === text)
  if (!found) throw new Error(`No "${text}" button`)
  return found
}

test('lists every code and says they are shown once', () => {
  const wrapper = mountPanel()

  expect(wrapper.findAll('[data-testid="recovery-code"]').map((item) => item.text())).toEqual(codes)
  expect(wrapper.text()).toContain('They will not be shown again')
  expect(wrapper.get('section').attributes('aria-label')).toBe('Your recovery codes')
  wrapper.unmount()
})

test('copies the codes, one per line', async () => {
  const writeText = vi.fn(() => Promise.resolve())
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  const wrapper = mountPanel()

  await button(wrapper, 'Copy').trigger('click')

  expect(writeText).toHaveBeenCalledExactlyOnceWith(codes.join('\n'))
  await vi.waitFor(() => expect(noticeOf('copy')?.text).toBe('Recovery codes copied'))
  wrapper.unmount()
})

test('downloads the codes as a text file', async () => {
  const saved = vi.spyOn(download, 'downloadBlob').mockImplementation(() => undefined)
  const wrapper = mountPanel()

  await button(wrapper, 'Download (.txt)').trigger('click')

  expect(saved).toHaveBeenCalledTimes(1)
  const [blob, fileName] = saved.mock.calls[0] ?? []
  expect(fileName).toBe('calepin-notes-recovery-codes.txt')
  expect(blob?.type).toBe('text/plain;charset=utf-8')
  expect(await blob?.text()).toBe(`Calepin Notes: recovery codes\n\n${codes.join('\n')}\n`)
  wrapper.unmount()
})

test('shows an empty list without failing', () => {
  const wrapper = mountPanel([])

  expect(wrapper.findAll('[data-testid="recovery-code"]')).toHaveLength(0)
  wrapper.unmount()
})

test('takes the focus when asked', () => {
  const wrapper = mountPanel()

  ;(wrapper.vm as unknown as { focus: () => void }).focus()

  expect(document.activeElement).toBe(wrapper.get('section').element)
  wrapper.unmount()
})
