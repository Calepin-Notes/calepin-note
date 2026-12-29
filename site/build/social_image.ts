import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import satori from 'satori'
import sharp from 'sharp'
import { brand, colors, fonts } from '@calepin/shared/brand'
import type { Locale } from '../src/links'

/** Size social networks and messengers ask for a large preview. */
export const socialImageSize = { width: 1200, height: 630 } as const

const require = createRequire(import.meta.url)

/** Files of the site's own font packages: the build machine may have no font at all. */
const fontFile = (family: string, weight: number) => {
  const name = family.toLowerCase().replaceAll(' ', '-')
  return readFile(require.resolve(`@fontsource/${name}/files/${name}-latin-${weight}-normal.woff`))
}

type Element = { type: string; props: Record<string, unknown> }

const box = (style: Record<string, unknown>, children?: unknown): Element => ({
  type: 'div',
  props: { style: { display: 'flex', ...style }, children },
})

/**
 * Picture shown beside a shared link of the site, drawn at build time from the
 * brand file (tagline, colors, fonts) and the kit's logo, given as is. `logo`
 * is the SVG file of the kit.
 */
export async function renderSocialImage(locale: Locale, logo: string): Promise<Buffer> {
  const { width, height } = socialImageSize
  const display = fonts.display.family
  const body = fonts.body.family
  const pastels = [colors.accent, colors.sun, colors.mint, colors.lavender, colors.rose]

  const svg = await satori(
    box(
      {
        width,
        height,
        boxSizing: 'border-box',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '72px 80px',
        backgroundColor: colors.page,
        color: colors.ink,
      },
      [
        {
          type: 'img',
          props: {
            src: `data:image/svg+xml;base64,${Buffer.from(logo).toString('base64')}`,
            width: 455,
            height: 96,
          },
        },
        box(
          { fontFamily: display, fontWeight: 900, fontSize: 76, lineHeight: 1.15, maxWidth: 1000, textWrap: 'balance' },
          brand.tagline[locale]
        ),
        box({ justifyContent: 'space-between', alignItems: 'center' }, [
          box({ fontFamily: body, fontWeight: 600, fontSize: 32, color: colors['ink-soft'] }, brand.domain),
          box(
            { gap: 14 },
            pastels.map((color) => box({ width: 36, height: 36, borderRadius: 10, backgroundColor: color }))
          ),
        ]),
      ]
    ) as Parameters<typeof satori>[0],
    {
      width,
      height,
      fonts: [
        { name: display, weight: 900, data: await fontFile(display, 900) },
        { name: body, weight: 600, data: await fontFile(body, 600) },
      ],
    }
  )

  return sharp(Buffer.from(svg)).png({ compressionLevel: 9, palette: true }).toBuffer()
}
