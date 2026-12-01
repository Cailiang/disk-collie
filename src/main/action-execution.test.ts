import {describe, expect, it} from 'vitest'
import {ActionExecution} from './action-execution'

describe('concurrent maintenance requests', () => {
  it('rejects overlapping batches and releases claims after failure', async () => {
    const execution = new ActionExecution()
    let finish!: () => void
    const first = execution.run(['a', 'b'], () => new Promise<void>(resolve => { finish = resolve }))
    await expect(execution.run(['b', 'c'], async () => 'duplicate')).rejects.toThrow('already running')
    await expect(execution.run(['c'], async () => 'independent')).resolves.toBe('independent')
    finish(); await first
    await expect(execution.run(['b'], async () => { throw new Error('failure') })).rejects.toThrow('failure')
    await expect(execution.run(['b'], async () => 'retry')).resolves.toBe('retry')
  })
})
