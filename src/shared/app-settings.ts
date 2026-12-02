import {normalizeScanExcludedDirectories} from './scan-exclusions'
import { supportedLocales, type LocaleId } from './localization'
export type AppLanguage = LocaleId
export type AppTheme =
  | 'porcelain'
  | 'graphite'
  | 'tiffany'
  | 'klein'
  | 'burgundy'
  | 'mars'
  | 'prussian'
  | 'midnight'

export interface AppSettings {
  language: AppLanguage
  theme: AppTheme
  launchAtLogin: boolean
  closeToTray: boolean
  aiHistoryRetentionDays: 0 | 30 | 90 | 180
  scanExcludedDirectories: string[]
  serviceWhitelist: string[]
  storageWhitelist: string[]
  applicationWhitelist: string[]
}

export type UpdateAppSettingsInput = Partial<AppSettings>

export interface DiskCollieSettingsApi {
  readonly initialLanguage: AppLanguage
  getWindowVisibility: () => Promise<boolean>
  onWindowVisibility: (callback: (visible: boolean) => void) => () => void
  addScanExcludedDirectory:()=>Promise<AppSettings>
  removeScanExcludedDirectory:(directory:string)=>Promise<AppSettings>
  getAppSettings: () => Promise<AppSettings>
  updateAppSettings: (input: UpdateAppSettingsInput) => Promise<AppSettings>
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  language: 'zh-CN',
  theme: 'mars',
  launchAtLogin: false,
  closeToTray: false,
  aiHistoryRetentionDays: 0,
  scanExcludedDirectories: [],
  serviceWhitelist: [],
  storageWhitelist: [],
  applicationWhitelist: []
}

const APP_LANGUAGES = new Set<AppLanguage>(supportedLocales.map((locale) => locale.id))
const APP_THEMES = new Set<AppTheme>([
  'porcelain',
  'graphite',
  'tiffany',
  'klein',
  'burgundy',
  'mars',
  'prussian',
  'midnight'
])

function normalizeWhitelist(value: unknown, maximumLength: number): string[] {
  if (!Array.isArray(value)) return []
  const normalized = value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter((item) => item.length > 0 && item.length <= maximumLength)
  return [...new Set(normalized)].slice(0, 200)
}

export function normalizeServiceWhitelist(value: unknown): string[] {
  return normalizeWhitelist(value, 200)
}

export function normalizeStorageWhitelist(value: unknown): string[] {
  return normalizeWhitelist(value, 1024)
}

export function normalizeApplicationWhitelist(value: unknown): string[] {
  return normalizeWhitelist(value, 1024)
}

export function normalizeAppSettings(value: unknown): AppSettings {
  if (!value || typeof value !== 'object') return { ...DEFAULT_APP_SETTINGS }
  const candidate = value as Partial<AppSettings>
  return {
    language: APP_LANGUAGES.has(candidate.language as AppLanguage)
      ? (candidate.language as AppLanguage)
      : DEFAULT_APP_SETTINGS.language,
    theme: APP_THEMES.has(candidate.theme as AppTheme)
      ? (candidate.theme as AppTheme)
      : DEFAULT_APP_SETTINGS.theme,
    launchAtLogin: candidate.launchAtLogin === true,
    closeToTray: candidate.closeToTray === true,
    aiHistoryRetentionDays: [30, 90, 180].includes(candidate.aiHistoryRetentionDays as number) ? candidate.aiHistoryRetentionDays as 30 | 90 | 180 : 0,
    scanExcludedDirectories: normalizeScanExcludedDirectories(candidate.scanExcludedDirectories),
    serviceWhitelist: normalizeServiceWhitelist(candidate.serviceWhitelist),
    storageWhitelist: normalizeStorageWhitelist(candidate.storageWhitelist),
    applicationWhitelist: normalizeApplicationWhitelist(candidate.applicationWhitelist)
  }
}

export function candidateWhitelistValue(candidate: {
  section: string
  name: string
  location?: string
}): string | null {
  if (candidate.section === 'services') return candidate.name
  if (candidate.section === 'storage') return candidate.location ?? candidate.name
  return null
}

export function isServiceWhitelisted(
  candidate: { section: string; name: string },
  serviceWhitelist: readonly string[]
): boolean {
  return candidate.section === 'services' && serviceWhitelist.includes(candidate.name)
}

export function isStorageWhitelisted(
  candidate: { section: string; name: string; location?: string },
  storageWhitelist: readonly string[]
): boolean {
  return candidate.section === 'storage' && storageWhitelist.includes(
    candidate.location ?? candidate.name
  )
}

export function applicationWhitelistValue(application: {
  bundleId: string | null
  location: string
}): string {
  return application.bundleId?.trim() || application.location
}

export function isApplicationWhitelisted(
  application: { bundleId: string | null; location: string },
  applicationWhitelist: readonly string[]
): boolean {
  return applicationWhitelist.includes(applicationWhitelistValue(application))
}

export function isCandidateWhitelisted(
  candidate: { section: string; name: string; location?: string },
  serviceWhitelist: readonly string[],
  storageWhitelist: readonly string[]
): boolean {
  return isServiceWhitelisted(candidate, serviceWhitelist) ||
    isStorageWhitelisted(candidate, storageWhitelist)
}
