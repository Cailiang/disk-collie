import { LoaderCircle, RefreshCw, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { AppSettings, UpdateAppSettingsInput } from '../../../shared/app-settings'
import { APP_CACHE_LIMIT_BYTES, APP_LOG_LIMIT_BYTES, type AppStorageUsage } from '../../../shared/app-storage'
import { useI18n } from '../i18n'
import { readableTaskError } from '../AiTasks'
import { formatBytes } from './utils'

const demoUsage: AppStorageUsage = { totalBytes: 14 * 1024 ** 2, cacheBytes: 6 * 1024 ** 2, logsBytes: 2 * 1024 ** 2, dataBytes: 6 * 1024 ** 2, cacheLimitBytes: APP_CACHE_LIMIT_BYTES, logLimitBytes: APP_LOG_LIMIT_BYTES, partial: false }

export function AppStorageSettings({ settings, onUpdateSettings, onToast }: {
  settings: AppSettings
  onUpdateSettings: (input: UpdateAppSettingsInput) => Promise<void>
  onToast: (message: string) => void
}): React.JSX.Element {
  const { text } = useI18n()
  const [usage, setUsage] = useState<AppStorageUsage | null>(null)
  const [busy, setBusy] = useState<'load' | 'clear' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const load = async (): Promise<void> => {
    setBusy('load'); setError(null)
    try { setUsage(window.diskCollie ? await window.diskCollie.getAppStorageUsage() : demoUsage) }
    catch (failure) { setError(readableTaskError(failure)) }
    finally { setBusy(null) }
  }
  useEffect(() => { void load() }, [])
  const clear = async (): Promise<void> => {
    if (busy || !usage) return
    setBusy('clear'); setError(null)
    try {
      const next = window.diskCollie ? await window.diskCollie.clearAppCache() : { ...usage, totalBytes: usage.totalBytes - usage.cacheBytes, cacheBytes: 0 }
      setUsage(next)
      onToast(text('settings.storageCleared', { size: formatBytes(Math.max(0, usage.cacheBytes - next.cacheBytes)) }))
    } catch (failure) { setError(readableTaskError(failure)) }
    finally { setBusy(null) }
  }
  return <section className="settings-section app-storage-settings">
    <div className="settings-label"><h2>{text('settings.appStorage')}</h2></div>
    <div className="app-storage-content">
      <div className="app-storage-toolbar"><span>{text('settings.storageTotal')} <strong data-testid="app-storage-total">{usage ? formatBytes(usage.totalBytes) : '—'}</strong></span><button type="button" className="icon-button" disabled={busy !== null} aria-label={text('settings.storageRefresh')} onClick={() => void load()}>{busy === 'load' ? <LoaderCircle className="spinner" size={15} /> : <RefreshCw size={15} />}</button></div>
      <dl className="app-storage-breakdown"><div><dt>{text('settings.storageCache')}</dt><dd data-testid="app-storage-cache">{usage ? formatBytes(usage.cacheBytes) : '—'}</dd></div><div><dt>{text('settings.storageLogs')}</dt><dd>{usage ? formatBytes(usage.logsBytes) : '—'}</dd></div><div><dt>{text('settings.storageData')}</dt><dd>{usage ? formatBytes(usage.dataBytes) : '—'}</dd></div></dl>
      <p className="app-storage-note">{text('settings.storageLimits', { cache: formatBytes(APP_CACHE_LIMIT_BYTES), logs: formatBytes(APP_LOG_LIMIT_BYTES) })}</p>
      {usage?.partial && <p className="app-storage-note">{text('settings.storagePartial')}</p>}
      {error && <p className="provider-error-panel" role="alert">{error}</p>}
      <button type="button" className="secondary-button" disabled={busy !== null || !usage?.cacheBytes} onClick={() => void clear()}>{busy === 'clear' ? <LoaderCircle className="spinner" size={14} /> : <Trash2 size={14} />}{text('settings.storageClear')}</button>
      <label className="setting-row app-history-retention"><span><strong>{text('settings.historyRetention')}</strong><small>{text('settings.historyRetentionHelp')}</small></span><select aria-label={text('settings.historyRetention')} value={settings.aiHistoryRetentionDays} onChange={event => { void onUpdateSettings({ aiHistoryRetentionDays: Number(event.target.value) as AppSettings['aiHistoryRetentionDays'] }).catch(failure => onToast(readableTaskError(failure))) }}><option value={0}>{text('settings.historyForever')}</option>{([30, 90, 180] as const).map(days => <option key={days} value={days}>{text('settings.historyDays', { days })}</option>)}</select></label>
    </div>
  </section>
}
