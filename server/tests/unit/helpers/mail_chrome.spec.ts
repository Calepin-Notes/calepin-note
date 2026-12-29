import { existsSync } from 'node:fs'
import { test } from '@japa/runner'
import i18nManager from '@adonisjs/i18n/services/main'
import app from '@adonisjs/core/services/app'
import env from '#start/env'
import { mailChrome, mailLogoPath } from '#helpers/mail_chrome'

test.group('helpers / mail chrome', () => {
  test('serves the logo from the app, where the file exists', ({ assert }) => {
    const { logoUrl } = mailChrome(i18nManager.locale('en'))

    assert.equal(logoUrl, new URL(mailLogoPath, env.get('APP_URL')).toString())
    assert.isTrue(existsSync(app.makePath('../web/public', mailLogoPath)))
  })

  test('introduces the plain address in the language of the account', ({ assert }) => {
    assert.match(mailChrome(i18nManager.locale('en')).linkHint, /copy this address/)
    assert.match(mailChrome(i18nManager.locale('fr')).linkHint, /copiez cette adresse/)
  })
})
