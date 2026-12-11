import { expect, test } from 'vitest'
import { defineComponent, h } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { testI18n } from '@/test/i18n'
import { qrQuietZone } from '@/helpers/qr_code'
import { LazyTwoFactorQrCode } from '@/components/lazy'
import TwoFactorQrCode from './TwoFactorQrCode.vue'

const url = 'otpauth://totp/Calepin%20Notes:a%40b.test?secret=JBSWY3DPEHPK3PXP&issuer=Calepin%20Notes'

function mountCode(value: string) {
  return mount(TwoFactorQrCode, {
    props: { value, label: 'QR code to scan' },
    global: { plugins: [testI18n()] },
  })
}

test('draws the code as a labelled picture, black on white with its quiet zone', () => {
  const wrapper = mountCode(url)

  const svg = wrapper.get('svg')
  expect(svg.attributes('role')).toBe('img')
  expect(svg.attributes('aria-label')).toBe('QR code to scan')
  const side = Number(svg.attributes('viewBox')?.split(' ')[2])
  // A QR code has 21 + 4n modules a side, plus the quiet zone on both sides.
  expect((side - qrQuietZone * 2 - 21) % 4).toBe(0)
  expect(wrapper.get('rect').attributes('fill')).toBe('#FFFFFF')
  expect(wrapper.get('rect').attributes('width')).toBe(String(side))
  expect(wrapper.get('path').attributes('fill')).toBe('#000000')
  expect(wrapper.get('path').attributes('d')).toMatch(/^M4 4h7v1h-7z/)
})

test('draws a different code for a different secret', async () => {
  const wrapper = mountCode(url)
  const first = wrapper.get('path').attributes('d')

  await wrapper.setProps({ value: url.replace('JBSWY3DPEHPK3PXP', 'KRSXG5CTMVRXEZLU') })

  expect(wrapper.get('path').attributes('d')).not.toBe(first)
})

test('says so when the text cannot be encoded, instead of failing', () => {
  const wrapper = mountCode('x'.repeat(8000))

  expect(wrapper.find('[data-testid="two-factor-qr"]').exists()).toBe(false)
  expect(wrapper.text()).toContain('The QR code cannot be drawn')
})

test('is loaded on demand', async () => {
  const Host = defineComponent({
    render: () => h('div', [h(LazyTwoFactorQrCode, { value: url, label: 'QR code to scan' })]),
  })
  const wrapper = mount(Host, { global: { plugins: [testI18n()] } })
  expect(wrapper.find('[data-testid="two-factor-qr"]').exists()).toBe(false)

  await flushPromises()
  await expect.poll(() => wrapper.find('[data-testid="two-factor-qr"]').exists()).toBe(true)
})
