import {describe, expect, it} from 'vitest'
import {applicationProcessMatcher} from './application-process-match'

describe('application process identities', () => {
  it.each([
    ['Safari', '/System/Volumes/Preboot/Cryptexes/App/System/Applications/Safari.app', 'Contents/Extensions/SafariLinkExtension.appex/Contents/MacOS/SafariLinkExtension'],
    ['Fixture', '/Applications/Fixture.app', 'Contents/PlugIns/Fixture.appex/Contents/MacOS/Fixture'],
    ['Fixture', '/Applications/Fixture.app', 'Contents/XPCServices/Fixture.xpc/Contents/MacOS/Fixture'],
    ['Yandex Browser', '/Applications/Yandex.app', 'Contents/Frameworks/Updater.app/Contents/MacOS/Updater']
  ])('does not treat an independent extension or updater as %s running', (name, root, executable) => {
    const running = applicationProcessMatcher([`${root}/${executable}`])
    expect(running(name)).toBe(false)
    expect(running(root)).toBe(false)
  })
  it.each([
    ['Google Chrome', '/Applications/Google Chrome.app', 'Contents/Frameworks/Google Chrome Framework.framework/Versions/130.0.0/Helpers/Google Chrome Helper (Renderer).app/Contents/MacOS/Google Chrome Helper (Renderer)'],
    ['Visual Studio Code', '/Applications/Visual Studio Code.app', 'Contents/Frameworks/Code Helper (Plugin).app/Contents/MacOS/Code Helper (Plugin)'],
    ['Yandex Browser', '/Applications/Yandex.app', 'Contents/MacOS/Yandex']
  ])('retains protection for real %s processes', (name, root, executable) => {
    const running = applicationProcessMatcher([`${root}/${executable}`])
    expect(running(name)).toBe(true)
    expect(running(root)).toBe(true)
  })
  it('ignores unrelated daemons and matches actual browser bundles', () => {
    const background = applicationProcessMatcher(['/usr/libexec/searchpartyd', '/usr/libexec/SafariBookmarksSyncAgent', 'com.apple.Safari.SafeBrowsing.Service'])
    expect(background('Arc')).toBe(false)
    expect(background('Safari')).toBe(false)
    const running = applicationProcessMatcher(['/Applications/Arc.app/Contents/MacOS/Arc', '/System/Cryptexes/App/System/Applications/Safari.app/Contents/MacOS/Safari'])
    expect(running('Arc')).toBe(true)
    expect(running('Safari')).toBe(true)
  })
  it('matches application paths on component boundaries and handles spaces', () => {
    const running = applicationProcessMatcher(['/Applications/Visual Studio Code.app/Contents/MacOS/Electron', '/Applications/Arc.app.old/Contents/MacOS/Arc'])
    expect(running('/Applications/Visual Studio Code.app')).toBe(true)
    expect(running('/Applications/Arc.app')).toBe(false)
  })
  it('distinguishes Yandex from other browser.exe executables', () => {
    expect(applicationProcessMatcher(['browser.exe', 'C:\\Tools\\OtherBrowser\\browser.exe'])('Yandex Browser')).toBe(false)
    expect(applicationProcessMatcher(['C:\\Users\\Test\\AppData\\Local\\Yandex\\YandexBrowser\\Application\\browser.exe'])('Yandex Browser')).toBe(true)
    expect(applicationProcessMatcher(['/opt/yandex/browser/yandex_browser'])('Yandex Browser')).toBe(true)
  })
})
