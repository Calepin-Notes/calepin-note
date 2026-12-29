import type { APIRoute } from 'astro'
import logo from '../../components/calepin-notes-logo.svg?raw'
import { renderSocialImage } from '../../../build/social_image'
import type { Locale } from '../../links'

/** One picture per language, written as a file by the static build. */
export function getStaticPaths() {
  const locales: Locale[] = ['en', 'fr']
  return locales.map((locale) => ({ params: { locale } }))
}

export const GET: APIRoute = async ({ params }) =>
  new Response(new Uint8Array(await renderSocialImage(params.locale as Locale, logo)), {
    headers: { 'Content-Type': 'image/png' },
  })
