/** Match executable identities, never arbitrary substrings in names or arguments. */
export function applicationProcessMatcher(values: string[]): (identity: string) => boolean {
  const normalize = (value: string): string => value.trim().replace(/^"|"$/g, '').replaceAll('\\', '/').toLowerCase()
  const executables = values.map(normalize).filter(Boolean)
  return (identity) => {
    const expected = normalize(identity)
    if (!expected) return false
    return executables.some((value) => {
      if (value === expected) return true
      if (expected.endsWith('.app')) return value.startsWith(expected + '/')
      if (expected.includes('/')) return value.endsWith('/' + expected)
      if (expected === 'yandex browser') {
        return /\/yandex(?:\/yandexbrowser)?\/application\/(?:[\d.]+\/)?browser\.exe$/.test(value) ||
          /(?:^|\/)(?:yandex_browser|yandex-browser)$/.test(value) || value.includes('/yandex.app/')
      }
      return value.includes('/' + expected + '.app/') || value.split('/').at(-1)?.replace(/\.exe$/, '') === expected
    })
  }
}
