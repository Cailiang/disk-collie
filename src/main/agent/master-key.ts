import { translate, type LocaleId } from '../../shared/localization'
import {randomBytes, randomUUID} from 'node:crypto'
import {chmodSync, existsSync, readFileSync, renameSync, rmSync, writeFileSync} from 'node:fs'

export interface KeyProtection {
  available(): boolean
  encrypt(value: string): Buffer
  decrypt(value: Buffer): string
}
export const protectedKeyHeader = Buffer.from('DiskCollie protected key v1\0')
export function isProtectedKey(value: Buffer): boolean { return value.subarray(0, protectedKeyHeader.length).equals(protectedKeyHeader) }

/** Upgrade the old 32-byte key in place only after a verified system-storage round trip. */
export class MasterKey {
  private cached: Buffer | null = null
  constructor(private readonly filename: string, private readonly protection: KeyProtection, private readonly language: () => LocaleId = () => 'en-US') {}
  migrate(): void { if (existsSync(this.filename) && !isProtectedKey(readFileSync(this.filename)) && this.protection.available()) this.get() }
  get(): Buffer {
    if (this.cached) return this.cached
    if (!this.protection.available()) throw new Error(translate(this.language(), 'credentials.unavailable'))
    const stored = existsSync(this.filename) ? readFileSync(this.filename) : null
    const key = stored && isProtectedKey(stored)
      ? Buffer.from(this.protection.decrypt(stored.subarray(protectedKeyHeader.length)), 'base64')
      : stored || randomBytes(32)
    if (key.length !== 32) throw new Error(translate(this.language(), 'credentials.invalid'))
    if (!stored || !isProtectedKey(stored)) {
      const encrypted = this.protection.encrypt(key.toString('base64'))
      if (this.protection.decrypt(encrypted) !== key.toString('base64')) throw new Error(translate(this.language(), 'credentials.verification'))
      const temporary = this.filename + '.' + randomUUID() + '.tmp'
      try {
        writeFileSync(temporary, Buffer.concat([protectedKeyHeader, encrypted]), {flag: 'wx', mode: 0o600})
        renameSync(temporary, this.filename)
      } finally { rmSync(temporary, {force: true}) }
    }
    chmodSync(this.filename, 0o600)
    this.cached = key
    return key
  }
}
