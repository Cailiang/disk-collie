import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {describe, expect, it} from 'vitest'
import {isProtectedKey, MasterKey} from './master-key'
import {testKeyProtection} from './test-key-protection'

describe('system-protected AI key migration', () => {
  it('preserves the legacy key while removing its plaintext representation', () => {
    const directory = mkdtempSync(path.join(tmpdir(), 'diskcollie-key-')), filename = path.join(directory, 'key'), legacy = Buffer.alloc(32, 42)
    try {
      writeFileSync(filename, legacy)
      expect(new MasterKey(filename, testKeyProtection).get()).toEqual(legacy)
      const stored = readFileSync(filename)
      expect(isProtectedKey(stored)).toBe(true); expect(stored.includes(legacy)).toBe(false)
      expect(new MasterKey(filename, testKeyProtection).get()).toEqual(legacy)
    } finally { rmSync(directory, {recursive: true, force: true}) }
  })
  it('preserves existing data if secure storage is unavailable or encryption fails', () => {
    const directory = mkdtempSync(path.join(tmpdir(), 'diskcollie-key-')), filename = path.join(directory, 'key'), legacy = Buffer.alloc(32, 17)
    try {
      writeFileSync(filename, legacy)
      const unavailable = new MasterKey(filename, {...testKeyProtection, available: () => false})
      unavailable.migrate(); expect(() => unavailable.get()).toThrow('unavailable')
      expect(() => new MasterKey(filename, {...testKeyProtection, available: () => false}, () => 'ja-JP').get()).toThrow('キーチェーン')
      expect(() => new MasterKey(filename, {...testKeyProtection, encrypt: () => { throw new Error('locked') }}).get()).toThrow('locked')
      expect(readFileSync(filename)).toEqual(legacy)
    } finally { rmSync(directory, {recursive: true, force: true}) }
  })
})
