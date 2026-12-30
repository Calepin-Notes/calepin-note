import 'reflect-metadata'
import tls from 'node:tls'
import {
  BasicConstraintsExtension,
  SubjectAlternativeNameExtension,
  X509CertificateGenerator,
} from '@peculiar/x509'

/**
 * Certificates of the HTTPS tests, made in memory for each run: no key or
 * certificate is ever written to the disk or to the repository.
 */
const algorithm = { name: 'ECDSA', namedCurve: 'P-256', hash: 'SHA-256' }
const dayMs = 24 * 60 * 60 * 1000

/** Private key and certificate of a test server, in PEM. */
export interface ServerCertificate {
  key: string
  cert: string
}

export interface TestAuthority {
  /** Certificate of the authority, in PEM. */
  cert: string
  /** A certificate for a host name; `expired` makes it one of the past. */
  issue(hostname: string, options?: { expired?: boolean }): Promise<ServerCertificate>
}

const generateKeys = () => crypto.subtle.generateKey(algorithm, true, ['sign', 'verify'])

async function privateKeyPem(key: CryptoKey): Promise<string> {
  const der = Buffer.from(await crypto.subtle.exportKey('pkcs8', key))
  const lines = der.toString('base64').match(/.{1,64}/g) ?? []
  return ['-----BEGIN PRIVATE KEY-----', ...lines, '-----END PRIVATE KEY-----', ''].join('\n')
}

/** Creates a certificate authority that nothing trusts yet (`trustAuthority`). */
export async function createAuthority(name: string): Promise<TestAuthority> {
  const keys = await generateKeys()
  const now = Date.now()
  const authority = await X509CertificateGenerator.createSelfSigned({
    name: `CN=${name}`,
    keys,
    notBefore: new Date(now - 10 * dayMs),
    notAfter: new Date(now + dayMs),
    signingAlgorithm: algorithm,
    extensions: [new BasicConstraintsExtension(true, undefined, true)],
  })
  return {
    cert: authority.toString('pem'),
    async issue(hostname, { expired = false } = {}) {
      const serverKeys = await generateKeys()
      const certificate = await X509CertificateGenerator.create({
        subject: `CN=${hostname}`,
        issuer: authority.subject,
        publicKey: serverKeys.publicKey,
        signingKey: keys.privateKey,
        notBefore: new Date(now - 5 * dayMs),
        notAfter: new Date(expired ? now - dayMs : now + dayMs),
        signingAlgorithm: algorithm,
        extensions: [new SubjectAlternativeNameExtension([{ type: 'dns', value: hostname }])],
      })
      return {
        key: await privateKeyPem(serverKeys.privateKey),
        cert: certificate.toString('pem'),
      }
    },
  }
}

/**
 * Trusts an authority in this process, next to the usual ones, until the
 * returned function is called. The code under test needs no opening for it.
 */
export function trustAuthority(authority: TestAuthority): () => void {
  const usual = tls.getCACertificates('default')
  tls.setDefaultCACertificates([...usual, authority.cert])
  return () => tls.setDefaultCACertificates(usual)
}
