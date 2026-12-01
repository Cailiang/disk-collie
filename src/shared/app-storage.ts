export const APP_CACHE_LIMIT_BYTES = 128 * 1024 * 1024
export const APP_LOG_LIMIT_BYTES = 16 * 1024 * 1024

export interface AppStorageUsage {
  totalBytes: number
  cacheBytes: number
  logsBytes: number
  dataBytes: number
  cacheLimitBytes: number
  logLimitBytes: number
  partial: boolean
}

export interface AppStorageApi {
  getAppStorageUsage: () => Promise<AppStorageUsage>
  clearAppCache: () => Promise<AppStorageUsage>
}
