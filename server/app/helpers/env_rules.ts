/**
 * Custom rules for the environment schema (`start/env.ts`), for what
 * `Env.schema` cannot express: a validate function receives the variable's
 * name and raw value, returns the parsed value or throws, and the app
 * refuses to start.
 */

/**
 * An optional whole number of at least 1 (a limit or a count):
 * `Env.schema.number` takes 0 and negative values, which would block
 * every request instead of limiting them.
 */
export function optionalPositiveInteger(key: string, value?: string): number | undefined {
  if (value === undefined || value.trim() === '') return undefined
  const number = Number(value)
  if (!Number.isInteger(number) || number < 1) {
    throw new Error(
      `"${key}" env variable must be a whole number of at least 1 (Current value: "${value}")`
    )
  }
  return number
}
