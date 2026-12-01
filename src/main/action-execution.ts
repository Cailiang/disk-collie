/** Claim a complete batch before its first await; overlapping IPC requests cannot reuse it. */
export class ActionExecution {
  private readonly active = new Set<string>()
  async run<T>(keys: string[], work: () => Promise<T>): Promise<T> {
    const unique = [...new Set(keys)]
    if (unique.some(key => this.active.has(key))) throw new Error('This operation is already running. Wait for it to finish.')
    for (const key of unique) this.active.add(key)
    try { return await work() } finally { for (const key of unique) this.active.delete(key) }
  }
}
