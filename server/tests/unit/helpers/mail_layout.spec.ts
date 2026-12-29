import { test } from '@japa/runner'
import { brand, colors } from '@calepin/shared/brand'
import {
  escapeHtml,
  renderMailHtml,
  renderMailText,
  type MailChrome,
  type MailContent,
} from '#helpers/mail_layout'

const content: MailContent = {
  locale: 'fr',
  subject: 'Sujet & suite',
  heading: 'Bonjour <b>',
  paragraphs: ['Premier', 'Second'],
  action: { label: 'Ouvrir', url: 'https://calepin.test/x?token=1&a=2' },
  footer: 'Pied',
}

const chrome: MailChrome = {
  logoUrl: 'https://calepin.test/email-logo.png',
  linkHint: 'Copiez cette adresse :',
}

test.group('helpers / mail layout', () => {
  test('escapes html special characters', ({ assert }) => {
    assert.equal(
      escapeHtml(`<a href="x">'&'</a>`),
      '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;'
    )
  })

  test('renders branded html with escaped content', ({ assert }) => {
    const html = renderMailHtml(content, chrome)
    assert.include(html, brand.name)
    assert.include(html, colors['accent-strong'])
    assert.include(html, 'Bonjour &lt;b&gt;')
    assert.include(html, 'token=1&amp;a=2')
    assert.include(html, 'lang="fr"')
  })

  test('takes the title of the document from the subject, escaped', ({ assert }) => {
    assert.include(renderMailHtml(content, chrome), '<title>Sujet &amp; suite</title>')
  })

  test('shows the address of the link in plain under the button', ({ assert }) => {
    const html = renderMailHtml(content, chrome)
    const [, afterButton = ''] = html.split('Ouvrir</a>')

    assert.include(afterButton, 'Copiez cette adresse :')
    assert.include(afterButton, '>https://calepin.test/x?token=1&amp;a=2</a>')
  })

  test('opens with a hidden preview text, the first paragraph', ({ assert }) => {
    const html = renderMailHtml(content, chrome)
    const body = html.slice(html.indexOf('<body'))

    assert.match(body, /^<body[^>]*>\s*<div style="display:none[^>]*>Premier&#847;/)
  })

  test('holds the visible content in one main landmark, without the hidden preview text', ({
    assert,
  }) => {
    const [before = '', main = '', ...others] = renderMailHtml(content, chrome).split(
      '<div role="main"'
    )

    assert.isEmpty(others)
    assert.include(before, 'display:none')
    assert.include(main, '<img ')
    assert.include(main, '<h1 ')
    assert.include(main, 'Pied')
  })

  test('shows the logo, or the name of the product when images are blocked', ({ assert }) => {
    const html = renderMailHtml(content, chrome)

    assert.match(html, /<img src="https:\/\/calepin\.test\/email-logo\.png" alt="([^"]+)"/)
    assert.include(html, `alt="${brand.name}"`)
  })

  test('declares a light rendering only', ({ assert }) => {
    const html = renderMailHtml(content, chrome)

    assert.include(html, '<meta name="color-scheme" content="light only">')
    assert.include(html, ':root{color-scheme:light only')
  })

  test('renders a text alternative containing the link', ({ assert }) => {
    const text = renderMailText(content)
    assert.include(text, 'https://calepin.test/x?token=1&a=2')
    assert.include(text, 'Second')
  })
})
