// Pure helpers about the production settings (docker/.env.prod.example and
// docker/docker-compose.prod.yml), checked by deploy_env.test.mjs and used by
// docker-smoke.mjs.

/** Variables declared in server/start/env.ts, split by whether they are required. */
export function envSchemaKeys(envTs) {
  const declarations = [...envTs.matchAll(/^\s+([A-Z][A-Z0-9_]*):\s*Env\.schema\.([^\n]*)$/gm)]
  return {
    required: declarations.filter(([, , rest]) => !rest.includes('.optional')).map(([, key]) => key),
    optional: declarations.filter(([, , rest]) => rest.includes('.optional')).map(([, key]) => key),
  }
}

/** Keys and values of a dotenv file; comments and blank lines skipped. */
export function parseEnvFile(content) {
  return new Map(
    content
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line !== '' && !line.startsWith('#') && line.includes('='))
      .map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)])
  )
}

/** Values the compose file sets itself for the app containers (`x-app` environment). */
export function composeAppEnvironment(compose) {
  const block = compose.match(/environment: &app-environment\n((?: {4}(?:[A-Z0-9_]+:.*|#.*)\n)+)/)
  if (!block) return new Map()
  return new Map(
    [...block[1].matchAll(/^ {4}([A-Z0-9_]+): *(.*)$/gm)].map(([, key, value]) => [key, value])
  )
}

/** Address ranges of the compose file's network (`networks.default.ipam`), IPv4 then IPv6. */
export function composeSubnets(compose) {
  return [...compose.matchAll(/^ {8}- subnet: (.+)$/gm)].map(([, subnet]) => subnet)
}

/** Keys set by the `ENV` instructions of a Dockerfile's last stage. */
export function dockerfileEnvKeys(dockerfile) {
  const lastStage = dockerfile.slice(dockerfile.lastIndexOf('\nFROM '))
  return [...lastStage.matchAll(/^ENV ((?:.*\\\n)*.*)$/gm)].flatMap(([, block]) =>
    [...block.matchAll(/([A-Z][A-Z0-9_]*)=/g)].map(([, key]) => key)
  )
}

/** The example env file with some values replaced, as `KEY=value` lines. */
export function withValues(content, values) {
  return content
    .split('\n')
    .map((line) => {
      const key = line.slice(0, line.indexOf('='))
      return line.includes('=') && !line.startsWith('#') && key in values
        ? `${key}=${values[key]}`
        : line
    })
    .join('\n')
}
