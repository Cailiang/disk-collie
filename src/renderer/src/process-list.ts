import type { OverviewProcess } from '../../shared/types'

export type ProcessSort = 'name' | 'pid' | 'cpuPercent' | 'memoryBytes'

/** Sort the same live values that are displayed, including during pointer/focus interaction. */
export function processRows(live: OverviewProcess[], query: string, scope: string, sort: ProcessSort, ascending: boolean): OverviewProcess[] {
  const search = query.toLowerCase()
  const matches = (process: OverviewProcess): boolean => (scope === 'all' || (scope === 'system') === process.isSystem) && `${process.name} ${process.pid} ${process.command}`.toLowerCase().includes(search)
  const compare = (left: OverviewProcess, right: OverviewProcess): number => {
    const value = sort === 'name' ? left.name.localeCompare(right.name) : left[sort] - right[sort]
    return ascending ? value : -value
  }
  return live.filter(matches).sort((left,right)=>compare(left,right)||left.pid-right.pid||left.command.localeCompare(right.command))
}
