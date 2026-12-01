import type { OverviewProcess } from '../../shared/types'

export type ProcessSort = 'name' | 'pid' | 'cpuPercent' | 'memoryBytes'
const identity = (process: OverviewProcess): string => `${process.pid}:${process.command}`

/** Hold existing row positions during interaction, never their resource readings. */
export function processRows(live: OverviewProcess[], held: OverviewProcess[] | null, query: string, scope: string, sort: ProcessSort, ascending: boolean): OverviewProcess[] {
  const search = query.toLowerCase()
  const matches = (process: OverviewProcess): boolean => (scope === 'all' || (scope === 'system') === process.isSystem) && `${process.name} ${process.pid} ${process.command}`.toLowerCase().includes(search)
  const compare = (left: OverviewProcess, right: OverviewProcess): number => {
    const value = sort === 'name' ? left.name.localeCompare(right.name) : left[sort] - right[sort]
    return ascending ? value : -value
  }
  const rows = live.filter(matches).sort(compare)
  if (!held) return rows
  const positions = new Map(held.filter(matches).sort(compare).map((process, index) => [identity(process), index]))
  // New arrivals follow retained rows; processes absent from the current sample
  // disappear instead of keeping stale readings or obsolete actions on screen.
  return rows.sort((left, right) => (positions.get(identity(left)) ?? positions.size) - (positions.get(identity(right)) ?? positions.size))
}
