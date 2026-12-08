/**
 * Map limited by the total length of its values (and a number of entries):
 * the oldest entries go first. Caches of rendered code and diagrams keep
 * one entry per version typed, so a count alone would not bound memory.
 */
export class BoundedCache {
  readonly #entries = new Map<string, string>()
  #size = 0

  constructor(
    private readonly maxSize: number,
    private readonly maxEntries = Number.POSITIVE_INFINITY
  ) {}

  get(key: string): string | undefined {
    return this.#entries.get(key)
  }

  has(key: string): boolean {
    return this.#entries.has(key)
  }

  set(key: string, value: string): void {
    this.delete(key)
    this.#entries.set(key, value)
    this.#size += key.length + value.length
    while (this.#size > this.maxSize || this.#entries.size > this.maxEntries) {
      const oldest = this.#entries.keys().next().value
      if (oldest === undefined) break
      this.delete(oldest)
    }
  }

  get size(): number {
    return this.#entries.size
  }

  private delete(key: string): void {
    const value = this.#entries.get(key)
    if (value === undefined) return
    this.#entries.delete(key)
    this.#size -= key.length + value.length
  }
}
