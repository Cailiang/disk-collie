import { describe, expect, it } from 'vitest'
import type { OverviewProcess } from '../../shared/types'
import { processRows } from './process-list'

const process = (pid: number, cpuPercent: number, memoryBytes = 1024): OverviewProcess => ({ pid, cpuPercent, memoryBytes, memoryPercent: 1, name: `App ${pid}`, command: `/Applications/App${pid}`, isSystem: false })

describe('process interaction order', () => {
  it('keeps row positions while CPU and memory readings update, and reorders on release', () => {
    const held = [process(1, 58.7), process(2, 2)]
    const live = [process(1, 0.4, 2048), process(2, 70)]
    const rows = processRows(live, held, '', 'user', 'cpuPercent', false)
    expect(rows.map(row => [row.pid, row.cpuPercent, row.memoryBytes])).toEqual([[1, 0.4, 2048], [2, 70, 1024]])
    expect(processRows(live, null, '', 'user', 'cpuPercent', false).map(row => row.pid)).toEqual([2, 1])
    expect(held[0].cpuPercent).toBe(58.7)
  })

  it('removes missing processes and appends new identities without resurrecting old readings', () => {
    const held = [process(1, 90), process(2, 30)]
    const live = [{ ...process(1, 80), command: '/Applications/Replacement' }, process(2, 0.3), process(3, 99)]
    expect(processRows(live, held, '', 'user', 'cpuPercent', false).map(row => [row.pid, row.cpuPercent])).toEqual([[2, 0.3], [3, 99], [1, 80]])
    expect(processRows([process(2, 0.1)], held, '', 'user', 'cpuPercent', false).map(row => row.pid)).toEqual([2])
  })

  it('applies explicit filters, scope and sort choices while interacting', () => {
    const live = [process(1, 1), process(2, 50), { ...process(3, 60), isSystem: true }]
    expect(processRows(live, live, 'APP', 'user', 'name', true).map(row => row.pid)).toEqual([1, 2])
    expect(processRows(live, live, '3', 'system', 'pid', false).map(row => row.pid)).toEqual([3])
  })
})
