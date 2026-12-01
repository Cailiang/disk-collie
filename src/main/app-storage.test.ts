import { existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { AppStorage } from './app-storage'

const roots: string[] = []
function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), 'diskcollie-own-storage-'))
  roots.push(root)
  const profile = path.join(root, 'profile'), logs = path.join(profile, 'logs')
  const write = (name: string, value: string) => {
    const file = path.join(root, name)
    mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, value)
    return file
  }
  mkdirSync(profile)
  return { root, profile, logs, write, storage: new AppStorage(profile, logs, 10, 10) }
}
afterEach(() => { for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true }) })

describe('owned application storage', () => {
  it('keeps caches under the limit and counts nested logs only once', async () => {
    const { write, storage } = fixture()
    const cache = write('profile/Cache/data', '12345')
    write('profile/Code Cache/js/data', '67890'); write('profile/logs/main.log', 'log')
    write('profile/disk-collie.sqlite', 'database')
    await storage.maintain()
    expect(existsSync(cache)).toBe(true)
    expect(await storage.usage()).toMatchObject({ totalBytes: 21, cacheBytes: 10, logsBytes: 3, dataBytes: 8, partial: false })
  })

  it('clears oversized caches but preserves databases, keys, settings and history', async () => {
    const { write, storage } = fixture()
    const cache = write('profile/Cache/data', '12345678901')
    const persistent = ['disk-collie.sqlite', 'agent-master.key', 'app-settings.json', 'storage-history.json'].map(name => write(`profile/${name}`, name))
    await storage.maintain()
    expect(existsSync(cache)).toBe(false)
    for (const file of persistent) expect(readFileSync(file, 'utf8')).toBe(path.basename(file))
    const rebuilt = write('profile/Code Cache/js/new', 'new')
    await storage.clearCaches()
    expect(existsSync(rebuilt)).toBe(false)
    for (const file of persistent) expect(existsSync(file)).toBe(true)
  })

  it('does not follow linked cache roots or nested directories', async () => {
    const { root, profile, write, storage } = fixture()
    const outside = write('outside/precious', 'must survive')
    symlinkSync(path.join(root, 'outside'), path.join(profile, 'Cache'), process.platform === 'win32' ? 'junction' : 'dir')
    write('profile/Code Cache/owned', 'delete me')
    symlinkSync(path.join(root, 'outside'), path.join(profile, 'Code Cache/link'), process.platform === 'win32' ? 'junction' : 'dir')
    await storage.clearCaches(); await storage.maintain()
    expect(readFileSync(outside, 'utf8')).toBe('must survive')
    expect(await storage.usage()).toMatchObject({ cacheBytes: 0, partial: true })
  })

  it('keeps the newest log tail and removes older logs at the cap', async () => {
    const { write, storage } = fixture()
    const old = write('profile/logs/old.log', 'old'), newest = write('profile/logs/new.log', 'prefix0123456789')
    utimesSync(old, 100, 100); utimesSync(newest, 200, 200)
    await storage.maintain()
    expect(readFileSync(newest, 'utf8')).toBe('0123456789')
    expect(existsSync(old)).toBe(false)
    expect((await storage.usage()).logsBytes).toBe(10)
  })

  it('does not truncate a log that is hardlinked to an external file', async () => {
    const { logs, write, storage } = fixture()
    const external = write('outside/precious.log', 'external log must survive')
    mkdirSync(logs); linkSync(external, path.join(logs, 'linked.log'))
    await storage.maintain()
    expect(readFileSync(external, 'utf8')).toBe('external log must survive')
    expect((await storage.usage()).logsBytes).toBe(0)
  })
})
