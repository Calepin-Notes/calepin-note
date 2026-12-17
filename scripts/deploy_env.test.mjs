import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import {
  composeAppEnvironmentKeys,
  envSchemaKeys,
  parseEnvFile,
  withValues,
} from './deploy_env.mjs'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('envSchemaKeys splits required and optional variables', () => {
  const keys = envSchemaKeys(
    "  PORT: Env.schema.number(),\n  SMTP_HOST: Env.schema.string.optional(),\n  APP_KEY: Env.schema.secret(),\n"
  )

  assert.deepEqual(keys, { required: ['PORT', 'APP_KEY'], optional: ['SMTP_HOST'] })
})

test('parseEnvFile reads values and skips comments and blank lines', () => {
  const values = parseEnvFile('# comment\nA=1\n\n# B=2\nC=x=y\n')

  assert.deepEqual([...values], [
    ['A', '1'],
    ['C', 'x=y'],
  ])
})

test('composeAppEnvironmentKeys reads the variables set by the compose file', () => {
  const compose = 'x-app:\n  environment: &app-environment\n    NODE_ENV: production\n    PORT: 3\n\nservices:\n'

  assert.deepEqual(composeAppEnvironmentKeys(compose), ['NODE_ENV', 'PORT'])
})

test('withValues replaces only the given keys, comments kept', () => {
  const content = withValues('# APP_KEY=\nAPP_KEY=\nDB_USER=calepin\n', { APP_KEY: 'k' })

  assert.equal(content, '# APP_KEY=\nAPP_KEY=k\nDB_USER=calepin\n')
})

test('every required server variable is in the production example or set by the compose file', () => {
  const { required } = envSchemaKeys(read('server/start/env.ts'))
  const provided = new Set([
    ...parseEnvFile(read('docker/.env.prod.example')).keys(),
    ...composeAppEnvironmentKeys(read('docker/docker-compose.prod.yml')),
  ])

  assert.deepEqual(required.filter((key) => !provided.has(key)), [])
})

test('the production example declares only variables the server knows', () => {
  const { required, optional } = envSchemaKeys(read('server/start/env.ts'))
  // APP_DOMAIN feeds the compose file and Caddy; Node.js itself reads TZ.
  const known = new Set([...required, ...optional, 'APP_DOMAIN', 'TZ'])
  const declared = [...parseEnvFile(read('docker/.env.prod.example')).keys()]

  assert.deepEqual(declared.filter((key) => !known.has(key)), [])
})

test('the production example holds no secret value', () => {
  const values = parseEnvFile(read('docker/.env.prod.example'))

  assert.deepEqual(
    ['APP_KEY', 'DB_PASSWORD', 'SMTP_USERNAME', 'SMTP_PASSWORD'].map((key) => values.get(key)),
    ['', '', '', '']
  )
})

test('the production example keeps the production settings', () => {
  const values = parseEnvFile(read('docker/.env.prod.example'))

  assert.equal(values.get('SESSION_DRIVER'), 'database')
  assert.equal(values.get('LIMITER_STORE'), 'database')
  assert.equal(values.get('CSRF_ENABLED'), 'true')
  assert.equal(values.get('MAIL_MAILER'), 'smtp')
})
