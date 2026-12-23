/**
 * French texts with their no-break spaces (before `: ; ? ! »`, after `«`), so
 * that a line never starts with a punctuation mark. Walks objects and lists.
 */
export function frenchSpacing<T>(value: T): T {
  if (typeof value === 'string') return value.replace(/ (?=[:;?!»])/g, '\u00a0').replace(/« /g, '«\u00a0') as T
  if (Array.isArray(value)) return value.map(frenchSpacing) as T
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, frenchSpacing(item)])) as T
  }
  return value
}
