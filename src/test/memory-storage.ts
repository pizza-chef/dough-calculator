import type { StorageLike } from '../lib/storage'

/** In-memory Web Storage stand-in for tests. */
export class MemoryStorage implements StorageLike {
  data = new Map<string, string>()
  getItem(key: string): string | null {
    return this.data.has(key) ? (this.data.get(key) as string) : null
  }
  setItem(key: string, value: string): void {
    this.data.set(key, String(value))
  }
  removeItem(key: string): void {
    this.data.delete(key)
  }
}

/** Storage that throws on every call (private mode / disabled storage). */
export class ThrowingStorage implements StorageLike {
  getItem(): string | null {
    throw new DOMException('The operation is insecure.', 'SecurityError')
  }
  setItem(): void {
    throw new DOMException('The quota has been exceeded.', 'QuotaExceededError')
  }
  removeItem(): void {
    throw new DOMException('The operation is insecure.', 'SecurityError')
  }
}

/** Storage that reads fine but whose writes fail while `full` is true (quota full). */
export class FullStorage extends MemoryStorage {
  full = true
  /** Puts data in place directly (the way an earlier visit would have). */
  constructor(seed: Record<string, string> = {}) {
    super()
    for (const [key, value] of Object.entries(seed)) this.data.set(key, value)
  }
  override setItem(key: string, value: string): void {
    if (this.full) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError')
    super.setItem(key, value)
  }
}
