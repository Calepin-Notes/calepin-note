import { readFileSync } from 'node:fs'
import sharp from 'sharp'
import { expect, test } from 'vitest'
import { colors } from '@calepin/shared/brand'
import { renderSocialImage, socialImageSize } from './social_image'

const logo = readFileSync(new URL('../src/components/calepin-notes-logo.svg', import.meta.url), 'utf8')

test('the preview is a PNG of the size social networks expect, light enough to be fetched', async () => {
  const image = await renderSocialImage('en', logo)

  expect(await sharp(image).metadata()).toMatchObject({ format: 'png', ...socialImageSize })
  expect(image.byteLength).toBeLessThan(200_000)
})

test('it is drawn on the page color of the brand file', async () => {
  const image = await renderSocialImage('en', logo)

  const { data } = await sharp(image).removeAlpha().raw().toBuffer({ resolveWithObject: true })

  const corner = [...data.subarray(0, 3)].map((channel) => channel.toString(16).padStart(2, '0')).join('')
  expect(`#${corner}`.toUpperCase()).toBe(colors.page)
})

test('nothing falls out of the frame: the address and the row of colors are at the bottom', async () => {
  const image = await renderSocialImage('fr', logo)

  const bottom = await sharp(image)
    .extract({ left: 880, top: 510, width: 260, height: 60 })
    .removeAlpha()
    .raw()
    .toBuffer()

  const drawn = new Set<string>()
  for (let at = 0; at < bottom.length; at += 3) drawn.add(bottom.subarray(at, at + 3).toString('hex').toUpperCase())
  for (const color of [colors.accent, colors.sun, colors.mint, colors.lavender, colors.rose]) {
    expect(drawn).toContain(color.slice(1))
  }
})

test('each language has its own picture', async () => {
  const [english, french] = await Promise.all([renderSocialImage('en', logo), renderSocialImage('fr', logo)])

  expect(english.equals(french)).toBe(false)
})
