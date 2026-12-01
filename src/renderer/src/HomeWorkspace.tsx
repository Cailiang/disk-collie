import { useCallback, useEffect, useState } from 'react'
import type { OverviewMetrics } from '../../shared/types'
import type { StorageActivity } from '../../shared/storage-types'
import type { AgentViewKey } from './agent-ui/Shell'
import { HomeOverview } from './HomeOverview'
import { demoHistory } from './storage-demo'
import { useI18n } from './i18n'
import { useMessages } from './Messages'
import { readableTaskError } from './AiTasks'

export function HomeWorkspace({ metrics, activity, onProcess, onNavigate }: {
  metrics: OverviewMetrics | null
  activity: StorageActivity | null
  onProcess: (sort: 'cpuPercent' | 'memoryBytes') => void
  onNavigate: (view: AgentViewKey) => void
}): React.JSX.Element {
  const { locale } = useI18n(), { show } = useMessages()
  const [history, setHistory] = useState<StorageActivity[]>([])
  useEffect(() => {
    let disposed = false
    if (window.diskCollie) void window.diskCollie.storageState().then(state => {
      if (!disposed) setHistory(previous => [...previous, ...state.history.filter(item => !previous.some(existing => existing.id === item.id))])
    }).catch(error => { if (!disposed) show({ message: readableTaskError(error), tone: 'error' }) })
    else setHistory(demoHistory)
    return () => { disposed = true }
  }, [])
  useEffect(() => { if (activity) setHistory(previous => [activity, ...previous.filter(item => item.id !== activity.id)]) }, [activity])
  const bytes = useCallback((value: number): string => {
    if (!Number.isFinite(value) || value <= 0) return '0 B'
    const power = Math.min(4, Math.floor(Math.log(value) / Math.log(1024)))
    return `${new Intl.NumberFormat(locale, { maximumFractionDigits: power > 1 ? 1 : 0 }).format(value / 1024 ** power)} ${['B', 'KB', 'MB', 'GB', 'TB'][power]}`
  }, [locale])
  return <div className="space-workspace space-overview"><HomeOverview metrics={metrics} history={history} bytes={bytes} onProcess={onProcess} onNavigate={onNavigate} /></div>
}
