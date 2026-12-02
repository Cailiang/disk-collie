import en from './locales/en-US.json'
import zh from './locales/zh-CN.json'
import ja from './locales/ja-JP.json'

/** Add a catalog and registry entry here; UI language types follow this registry. */
export const supportedLocales = [{ id: 'zh-CN', name: '简体中文' }, { id: 'en-US', name: 'English' }, { id: 'ja-JP', name: '日本語' }] as const
export type LocaleId = typeof supportedLocales[number]['id']
export const localeCatalogs: Record<LocaleId, Record<string, string>> = { 'en-US': en, 'zh-CN': zh, 'ja-JP': ja }
export function normalizeLocale(value: unknown): LocaleId {
  return supportedLocales.find(locale => locale.id === value)?.id ?? 'zh-CN'
}

/** Resolve the first supported system preference; persisted choices are handled by the store. */
export function preferredLocale(languages: readonly string[]): LocaleId {
  for (const value of languages) {
    const prefix = value.toLowerCase().split(/[-_]/)[0]
    if (prefix === 'ja') return 'ja-JP'
    if (prefix === 'zh') return 'zh-CN'
    if (prefix === 'en') return 'en-US'
  }
  return 'en-US'
}

/** Localize static scanner definitions and status tables without changing their identifiers. */
export function localizeText(language: LocaleId, chinese: string, english: string): string {
  if (language === 'zh-CN') return chinese
  if (language === 'en-US') return english
  return localeCatalogs[language]?.[`source.${english}`] ?? english
}
export function translate(language: LocaleId, key: string, values: Record<string, string | number> = {}): string {
  const source = localeCatalogs[language]?.[key] ?? localeCatalogs['en-US'][key] ?? key
  return source.replace(/\{(\w+)\}/g, (match, name: string) => values[name] === undefined ? match : String(values[name]))
}
