/** Match executable identities, never arbitrary substrings in names or arguments. */
export function applicationProcessMatcher(values: string[]): (identity: string) => boolean {
  const normalize = (value: string): string => value.trim().replace(/^"|"$/g, '').replaceAll('\\', '/').toLowerCase()
  const executables = values.map(normalize).filter(Boolean)
  return (identity) => {
    const expected = normalize(identity)
    if (!expected) return false
    return executables.some((value) => {
      if (value === expected) return true
      const bundle = /^(.*?\.app)\/(.+)$/.exec(value)
      if (bundle) {
        const [, root, executable] = bundle
        // OS-launched app extensions and XPC services can outlive the application.
        // Attribute only its main executable and Chromium/Electron worker apps.
        const main = /^contents\/macos\/[^/]+$/.test(executable)
        const worker = /^contents\/frameworks\/(?:[^/]+\/)*[^/]+ helper(?: \([^)]+\))?\.app\/contents\/macos\/[^/]+$/.test(executable) &&
          !/\.(?:appex|xpc)\//.test(executable)
        if (!main && !worker) return false
        if (expected.endsWith('.app')) return root === expected
        if (!expected.includes('/')) {
          const appName = root.split('/').at(-1)
          if (appName === `${expected}.app` || (expected === 'yandex browser' && appName === 'yandex.app')) return true
        }
      }
      if (expected.endsWith('.app')) return false
      if (expected.includes('/')) return value.endsWith('/' + expected)
      if (expected === 'yandex browser') {
        return /\/yandex(?:\/yandexbrowser)?\/application\/(?:[\d.]+\/)?browser\.exe$/.test(value) ||
          /(?:^|\/)(?:yandex_browser|yandex-browser)$/.test(value)
      }
      return value.split('/').at(-1)?.replace(/\.exe$/, '') === expected
    })
  }
}
