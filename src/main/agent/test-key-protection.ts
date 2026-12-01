// Test-only adapter. Production receives Electron safeStorage from the main entry.
import {createCipheriv, createDecipheriv, randomBytes} from 'node:crypto'
import {AgentStore} from './agent-store'
import type {KeyProtection} from './master-key'
const key = randomBytes(32)
export const testKeyProtection: KeyProtection = {
  available: () => true,
  encrypt: value => {
    const iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', key, iv)
    const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()])
    return Buffer.concat([iv, cipher.getAuthTag(), encrypted])
  },
  decrypt: value => {
    const decipher = createDecipheriv('aes-256-gcm', key, value.subarray(0, 12))
    decipher.setAuthTag(value.subarray(12, 28))
    return Buffer.concat([decipher.update(value.subarray(28)), decipher.final()]).toString('utf8')
  }
}
export class TestAgentStore extends AgentStore {
  constructor(directory: string) { super(directory, testKeyProtection) }
}
