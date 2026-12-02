import {describe, expect, it} from 'vitest'
import {DEFAULT_APP_SETTINGS, type AppSettings} from '../shared/app-settings'
import {registerBootstrapSettings} from './bootstrap-settings'

describe('preload appearance bootstrap', () => {
  it('reads current settings on reload and rejects foreign windows, subframes and documents', () => {
    let listener!: (event: any) => void
    const ipc = {on: (_channel: string, callback: typeof listener) => { listener = callback }}
    const frame = {url: 'file:///owned/index.html'}, contents = {mainFrame: frame}
    let destroyed = false
    let window: any = {isDestroyed: () => destroyed, webContents: contents}
    let settings: AppSettings = {...DEFAULT_APP_SETTINGS, language: 'ja-JP'}
    registerBootstrapSettings(ipc as any, () => window, url => url === 'file:///owned/index.html', () => settings)
    const request = (overrides = {}) => {
      const replies: unknown[] = []
      const event = {sender: contents, senderFrame: frame, ...overrides,
        set returnValue(value: unknown) { replies.push(value) }}
      listener(event)
      expect(replies).toHaveLength(1)
      return replies[0]
    }
    expect(request()).toEqual({language: 'ja-JP', theme: settings.theme})
    settings = {...settings, language: 'en-US', theme: 'graphite'}
    expect(request()).toEqual({language: 'en-US', theme: 'graphite'})
    expect(request({sender: {}})).toBeNull()
    expect(request({senderFrame: {...frame}})).toBeNull()
    expect(request({senderFrame: null})).toBeNull()
    frame.url = 'https://untrusted.example/'
    expect(request()).toBeNull()
    frame.url = 'file:///owned/index.html'
    destroyed = true
    expect(request()).toBeNull()
    window = null
    expect(request()).toBeNull()
  })
})
