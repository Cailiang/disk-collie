import { constants, type Stats } from 'node:fs'
import { lstat, open, readdir, realpath, unlink } from 'node:fs/promises'
import path from 'node:path'
import { APP_CACHE_LIMIT_BYTES, APP_LOG_LIMIT_BYTES, type AppStorageUsage } from '../shared/app-storage'

interface OwnedFile { file: string; root: string; stat: Stats }
const within = (root: string, target: string): boolean => target === root || target.startsWith(root + path.sep)

/** Only rebuildable Chromium caches and this app's logs are mutation targets. */
export class AppStorage {
  private readonly caches: string[]
  constructor(private readonly profile: string, private readonly logs: string,
    private readonly cacheLimit = APP_CACHE_LIMIT_BYTES, private readonly logLimit = APP_LOG_LIMIT_BYTES) {
    this.caches = ['Cache', 'Code Cache'].map(name => path.join(profile, name))
  }

  private async files(root: string): Promise<{ files: OwnedFile[]; partial: boolean }> {
    const files: OwnedFile[] = []
    let partial = false, examined = 0
    try {
      const rootStat = await lstat(root)
      if (!rootStat.isDirectory() || rootStat.isSymbolicLink()) return { files, partial: true }
      const canonical = await realpath(root)
      const visit = async (directory: string, depth: number): Promise<void> => {
        if (depth > 16 || examined >= 100_000) { partial = true; return }
        if (!within(canonical, await realpath(directory))) { partial = true; return }
        for (const entry of await readdir(directory)) {
          if (++examined > 100_000) { partial = true; break }
          const file = path.join(directory, entry)
          try {
            const stat = await lstat(file)
            if (stat.isSymbolicLink()) { partial = true; continue }
            if (stat.isDirectory()) await visit(file, depth + 1)
            else if (stat.isFile()) files.push({ file, root: canonical, stat })
          } catch { partial = true }
        }
      }
      await visit(root, 0)
    } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') partial = true }
    return { files, partial }
  }

  private async unchanged(entry: OwnedFile): Promise<boolean> {
    try {
      if (!within(entry.root, await realpath(path.dirname(entry.file)))) return false
      const current = await lstat(entry.file)
      return current.isFile() && !current.isSymbolicLink() && current.dev === entry.stat.dev && current.ino === entry.stat.ino && current.size === entry.stat.size && current.mtimeMs === entry.stat.mtimeMs
    } catch { return false }
  }

  async usage(): Promise<AppStorageUsage> {
    const [profile, logs, ...caches] = await Promise.all([this.files(this.profile), this.files(this.logs), ...this.caches.map(root => this.files(root))])
    const sum = (files: OwnedFile[]): number => files.reduce((total, entry) => total + entry.stat.size, 0)
    const cacheBytes = caches.reduce((total, result) => total + sum(result.files), 0), logsBytes = sum(logs.files)
    const profilePaths = new Set(profile.files.map(entry => entry.file))
    const totalBytes = sum(profile.files) + sum(logs.files.filter(entry => !profilePaths.has(entry.file)))
    return { totalBytes, cacheBytes, logsBytes, dataBytes: Math.max(0, totalBytes - cacheBytes - logsBytes), cacheLimitBytes: this.cacheLimit, logLimitBytes: this.logLimit, partial: [profile, logs, ...caches].some(result => result.partial) }
  }

  async clearCaches(): Promise<void> {
    for (const root of this.caches) {
      for (const entry of (await this.files(root)).files) {
        if (await this.unchanged(entry)) await unlink(entry.file).catch(() => undefined)
      }
    }
  }

  async maintain(): Promise<void> {
    const caches = await Promise.all(this.caches.map(root => this.files(root)))
    if (caches.some(result => result.partial) || caches.flatMap(result => result.files).reduce((total, entry) => total + entry.stat.size, 0) > this.cacheLimit) await this.clearCaches()
    // Before a window starts, keep the newest diagnostic bytes up to the limit.
    const logs = (await this.files(this.logs)).files.sort((a, b) => b.stat.mtimeMs - a.stat.mtimeMs)
    let remaining = this.logLimit
    for (const entry of logs) {
      if (!(await this.unchanged(entry))) continue
      if (entry.stat.size <= remaining) { remaining -= entry.stat.size; continue }
      if (entry.stat.nlink > 1) { await unlink(entry.file).catch(() => undefined); continue }
      if (remaining === 0) { await unlink(entry.file).catch(() => undefined); continue }
      const handle = await open(entry.file, constants.O_RDWR | (constants.O_NOFOLLOW || 0)).catch(() => null)
      if (!handle) continue
      try {
        const current = await handle.stat()
        if (current.nlink !== 1 || current.dev !== entry.stat.dev || current.ino !== entry.stat.ino || current.size !== entry.stat.size || current.mtimeMs !== entry.stat.mtimeMs) continue
        const tail = Buffer.alloc(remaining)
        const { bytesRead } = await handle.read(tail, 0, remaining, current.size - remaining)
        await handle.write(tail.subarray(0, bytesRead), 0, bytesRead, 0)
        await handle.truncate(bytesRead)
        remaining = 0
      } finally { await handle.close() }
    }
  }
}
