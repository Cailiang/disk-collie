import {describe, expect, it, vi} from 'vitest'
import {protectIpc, trustedRendererUrl} from './window-security'

describe('privileged renderer boundary', () => {
  const entry = '/Applications/DiskCollie.app/Contents/Resources/app.asar/out/renderer/index.html'
  it('only accepts the exact application document or configured development entry', () => {
    expect(trustedRendererUrl('file://' + entry + '#settings', entry)).toBe(true)
    for (const url of ['https://attacker.example/', 'file:///tmp/index.html', 'file://' + entry + '/other', 'file://evil' + entry]) expect(trustedRendererUrl(url, entry)).toBe(false)
    expect(trustedRendererUrl('http://localhost:5173/#settings', entry, 'http://localhost:5173')).toBe(true)
    expect(trustedRendererUrl('http://localhost:5173/other', entry, 'http://localhost:5173')).toBe(false)
  })
  it('rejects subframes, other windows and remote navigation before invoking a handler', () => {
    let handler!: (...args: any[]) => any
    const ipc = {handle: (_channel: string, callback: typeof handler) => { handler = callback }}
    const frame = {url: 'file://' + entry}, contents = {mainFrame: frame}, window = {isDestroyed: () => false, webContents: contents}
    protectIpc(ipc as any, () => window as any, url => trustedRendererUrl(url, entry))
    const listener = vi.fn(() => 'ok'); ipc.handle('mutation', listener)
    expect(handler({sender: contents, senderFrame: frame})).toBe('ok')
    for (const event of [{sender: {}, senderFrame: frame}, {sender: contents, senderFrame: {url: frame.url}}]) expect(() => handler(event)).toThrow('Untrusted')
    frame.url = 'https://attacker.example/'; expect(() => handler({sender: contents, senderFrame: frame})).toThrow('Untrusted')
    expect(listener).toHaveBeenCalledOnce()
  })
})
