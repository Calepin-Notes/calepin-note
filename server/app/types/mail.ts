/** Sender of the transactional e-mails (`config/mail.ts`). */
export interface MailSender {
  address: string
  name: string
}
