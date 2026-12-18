import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import {
  composeAppEnvironment,
  composeSubnet,
  dockerfileEnvKeys,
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

test('composeAppEnvironment reads the variables set by the compose file, comments skipped', () => {
  const compose =
    'x-app:\n  environment: &app-environment\n    APP_URL: https://x\n    # note\n    DB_PORT: 5432\n\nservices:\n'

  assert.deepEqual([...composeAppEnvironment(compose)], [
    ['APP_URL', 'https://x'],
    ['DB_PORT', '5432'],
  ])
})

test('composeSubnet reads the range of the default network', () => {
  const compose = 'networks:\n  default:\n    ipam:\n      config:\n        - subnet: 10.1.0.0/24\n'

  assert.equal(composeSubnet(compose), '10.1.0.0/24')
  assert.equal(composeSubnet('services:\n'), null)
})

test('dockerfileEnvKeys reads the ENV keys of the last stage only', () => {
  const dockerfile = 'FROM a AS build\nENV SKIPPED=1\n\nFROM b\nENV A=1 \\\n  B=2\nENV C=3\n'

  assert.deepEqual(dockerfileEnvKeys(dockerfile), ['A', 'B', 'C'])
})

test('withValues replaces only the given keys, comments kept', () => {
  const content = withValues('# APP_KEY=\nAPP_KEY=\nDB_USER=calepin\n', { APP_KEY: 'k' })

  assert.equal(content, '# APP_KEY=\nAPP_KEY=k\nDB_USER=calepin\n')
})

test('every required server variable is set by the example, the compose file or the image', () => {
  const { required } = envSchemaKeys(read('server/start/env.ts'))
  const provided = new Set([
    ...parseEnvFile(read('docker/.env.prod.example')).keys(),
    ...composeAppEnvironment(read('docker/docker-compose.prod.yml')).keys(),
    ...dockerfileEnvKeys(read('docker/Dockerfile')),
  ])

  assert.deepEqual(required.filter((key) => !provided.has(key)), [])
})

test('the production example declares only variables the server knows', () => {
  const { required, optional } = envSchemaKeys(read('server/start/env.ts'))
  // APP_DOMAIN and DOCKER_SUBNET feed the compose file; Node.js itself reads TZ.
  const known = new Set([...required, ...optional, 'APP_DOMAIN', 'DOCKER_SUBNET', 'TZ'])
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

test('the app trusts X-Forwarded-For from the compose network only', () => {
  const compose = read('docker/docker-compose.prod.yml')
  const subnet = composeSubnet(compose)

  assert.equal(composeAppEnvironment(compose).get('TRUSTED_PROXIES'), subnet)
  assert.equal(subnet, '${DOCKER_SUBNET:-172.30.0.0/24}')
})

test('the image runs the server in production', () => {
  assert.ok(dockerfileEnvKeys(read('docker/Dockerfile')).includes('NODE_ENV'))
  assert.match(read('docker/Dockerfile'), /^ENV NODE_ENV=production /m)
})
