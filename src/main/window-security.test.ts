import {describe, expect, it, vi} from 'vitest'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {protectIpc, trustedRendererUrl} from './window-security'

describe('privileged renderer boundary', () => {
  const entry = path.resolve('owned renderer', 'app.asar', 'out', 'renderer', 'index.html')
  const entryUrl = pathToFileURL(entry).href
  it('only accepts the exact application document or configured development entry', () => {
    expect(trustedRendererUrl(entryUrl + '#settings', entry)).toBe(true)
    const remoteFile = new URL(entryUrl); remoteFile.hostname = 'evil'
    for (const url of ['https://attacker.example/', 'file:///tmp/index.html', entryUrl + '/other', remoteFile.href]) expect(trustedRendererUrl(url, entry)).toBe(false)
    expect(trustedRendererUrl('http://localhost:5173/#settings', entry, 'http://localhost:5173')).toBe(true)
    expect(trustedRendererUrl('http://localhost:5173/other', entry, 'http://localhost:5173')).toBe(false)
  })
  it('rejects subframes, other windows and remote navigation before invoking a handler', () => {
    let handler!: (...args: any[]) => any
    const ipc = {handle: (_channel: string, callback: typeof handler) => { handler = callback }}
    const frame = {url: entryUrl}, contents = {mainFrame: frame}, window = {isDestroyed: () => false, webContents: contents}
    protectIpc(ipc as any, () => window as any, url => trustedRendererUrl(url, entry))
    const listener = vi.fn(() => 'ok'); ipc.handle('mutation', listener)
    expect(handler({sender: contents, senderFrame: frame})).toBe('ok')
    for (const event of [{sender: {}, senderFrame: frame}, {sender: contents, senderFrame: {url: frame.url}}]) expect(() => handler(event)).toThrow('Untrusted')
    frame.url = 'https://attacker.example/'; expect(() => handler({sender: contents, senderFrame: frame})).toThrow('Untrusted')
    expect(listener).toHaveBeenCalledOnce()
  })
})
