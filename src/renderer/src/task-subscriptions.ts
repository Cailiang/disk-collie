/** Stable snapshots let each action subscribe only to its own task. */
export class TaskSubscriptions<T extends {key: string; phase: string}> {
  private tasks = new Map<string, T>()
  private listeners = new Map<string, Set<() => void>>()
  get(key: string): T | undefined { return this.tasks.get(key) }
  subscribe(key: string, listener: () => void): () => void {
    const listeners = this.listeners.get(key) || new Set()
    listeners.add(listener); this.listeners.set(key, listeners)
    return () => { listeners.delete(listener); if (!listeners.size) this.listeners.delete(key) }
  }
  update(tasks: T[]): void {
    const next = new Map(tasks.filter(task => task.phase !== 'cancelled').map(task => [task.key, task]))
    const previous = this.tasks; this.tasks = next
    for (const key of new Set([...previous.keys(), ...next.keys()])) if (previous.get(key) !== next.get(key)) for (const listener of this.listeners.get(key) || []) listener()
  }
}
