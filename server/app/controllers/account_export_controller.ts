import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import AccountArchiveService from '#services/account_archive_service'
import { accountArchiveHeaders } from '#helpers/account_archive'

/**
 * Full account export (SPEC §8.8, §9): `GET /api/export` answers a ZIP of
 * the whole account, streamed as it is built.
 */
@inject()
export default class AccountExportController {
  constructor(private archives: AccountArchiveService) {}

  async show({ auth, response }: HttpContext) {
    const archive = await this.archives.open(auth.getUserOrFail())
    Object.entries(accountArchiveHeaders(archive.fileName)).forEach(([name, value]) =>
      response.header(name, value)
    )
    response.stream(archive.stream)
  }
}
