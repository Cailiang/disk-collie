import { beforeEach, describe, expect, it, vi } from 'vitest'
import { OverviewMonitor } from './overview-monitor'

const { command } = vi.hoisted(() => ({ command: vi.fn() }))
vi.mock('node:child_process', () => ({
  execFile: Object.assign(() => undefined, { [Symbol.for('nodejs.util.promisify.custom')]: command })
}))

const memory = 'Mach Virtual Memory Statistics: (page size of 4096 bytes)\nPages free: 100.\nPages inactive: 200.\n'
beforeEach(() => {
  command.mockReset()
  command.mockImplementation(async (executable: string) => ({ stdout: executable === '/usr/bin/vm_stat' ? memory : executable === '/bin/ps' ? '42 owner 12.3 0.1 2048 /Applications/Owned.app/Contents/MacOS/Owned\n' : '', stderr: '' }))
})

describe('live process sampling', () => {
  it('samples live CPU, memory and processes without launching home-only collectors', async () => {
    const snapshot = await new OverviewMonitor().collectProcesses()
    expect(snapshot.processes[0]).toMatchObject({ pid: 42, cpuPercent: 12.3, memoryBytes: 2048 * 1024 })
    expect(snapshot.memory.availableBytes).toBe(300 * 4096)
    expect(Number.isFinite(snapshot.cpu.usagePercent)).toBe(true)
    expect(snapshot.diagnostics).toEqual([])
    expect(command.mock.calls.map(([executable]) => executable).sort()).toEqual(['/bin/ps', '/usr/bin/vm_stat'])
  })

  it('shares in-flight samples across home and processes, then refreshes subsequent requests', async () => {
    const monitor = new OverviewMonitor()
    const [overview, live, concurrent] = await Promise.all([monitor.collect(), monitor.collectProcesses(), monitor.collectProcesses()])
    expect(live).toBe(concurrent)
    expect(overview.processes).toBe(live.processes)
    expect(command.mock.calls.filter(([executable]) => executable === '/bin/ps')).toHaveLength(1)
    command.mockImplementation(async (executable: string) => ({ stdout: executable === '/usr/bin/vm_stat' ? memory : '43 owner 5.0 0.2 4096 /Applications/New.app/Contents/MacOS/New\n', stderr: '' }))
    expect((await monitor.collectProcesses()).processes.map(process => process.pid)).toEqual([43])
  })

  it('reports collector failures and recovers on the next refresh', async () => {
    const monitor = new OverviewMonitor()
    command.mockRejectedValueOnce(new Error('vm_stat unavailable'))
    const failed = await monitor.collectProcesses()
    expect(failed.diagnostics).toContain('overview.memory.unavailable')
    expect(failed.memory.totalBytes).toBeGreaterThan(0)
    expect(failed.processes).toHaveLength(1)
    expect((await monitor.collectProcesses()).diagnostics).toEqual([])
  })
})
