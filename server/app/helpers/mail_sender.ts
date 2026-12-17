import { brand } from '@calepin/shared/brand'

export interface MailSender {
  address: string
  name: string
}

/**
 * Sender of the transactional e-mails: the operator's own domain from
 * `MAIL_FROM_ADDRESS` / `MAIL_FROM_NAME`, the brand's otherwise. A provider
 * only accepts an address of a domain it has verified.
 */
export function mailSender(address: string | undefined, name: string | undefined): MailSender {
  return {
    address: address?.trim() || brand.mailFrom.address,
    name: name?.trim() || brand.mailFrom.name,
  }
}
