const formatters = new Map<string, Intl.NumberFormat>()
export function formatBytes(value: number, locale: string): string {
  if (!Number.isFinite(value) || value <= 0) return '0 B'
  const power = Math.max(0, Math.min(4, Math.floor(Math.log(value) / Math.log(1024))))
  const digits = power > 1 ? 1 : 0, key = `${locale}:${digits}`
  let formatter = formatters.get(key)
  if (!formatter) { formatter = new Intl.NumberFormat(locale, {maximumFractionDigits: digits}); formatters.set(key, formatter) }
  return `${formatter.format(value / 1024 ** power)} ${['B', 'KB', 'MB', 'GB', 'TB'][power]}`
}
