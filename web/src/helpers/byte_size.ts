type ByteUnit = 'byte' | 'kilobyte' | 'megabyte' | 'gigabyte'

/** Decimal units, largest first (storage quotas are reported in SI units). */
const byteUnits: readonly (readonly [ByteUnit, number])[] = [
  ['gigabyte', 1e9],
  ['megabyte', 1e6],
  ['kilobyte', 1e3],
]

/**
 * A byte count in the largest fitting unit, in the app's locale
 * ("1.5 MB", "1,5 Mo").
 */
export function formatByteSize(bytes: number, locale: string): string {
  const [unit, size] = byteUnits.find(([, threshold]) => bytes >= threshold) ?? ['byte', 1]
  return new Intl.NumberFormat(locale, {
    style: 'unit',
    unit,
    unitDisplay: 'short',
    maximumFractionDigits: 1,
  }).format(bytes / size)
}
