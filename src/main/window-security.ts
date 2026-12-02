import {pathToFileURL} from 'node:url'
import type {BrowserWindow, IpcMain, IpcMainEvent, IpcMainInvokeEvent, Session} from 'electron'

export function trustedRendererUrl(url: string, entry: string, developmentUrl?: string): boolean {
  try {
    const actual = new URL(url), expected = new URL(developmentUrl || pathToFileURL(entry).href)
    return actual.protocol === expected.protocol && actual.host === expected.host &&
      actual.pathname === expected.pathname && !actual.username && !actual.password
  } catch { return false }
}

export function protectWindow(window: BrowserWindow, trusted: (url: string) => boolean): void {
  window.webContents.on('will-navigate', (event, url) => { if (!trusted(url)) event.preventDefault() })
  window.webContents.on('will-frame-navigate', (event) => { if (!event.isMainFrame || !trusted(event.url)) event.preventDefault() })
  window.webContents.setWindowOpenHandler(() => ({action: 'deny'}))
  window.webContents.on('will-attach-webview', event => event.preventDefault())
}

export function protectSession(session: Session): void {
  session.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false))
  session.setPermissionCheckHandler(() => false)
}

export function trustedRendererEvent(event: IpcMainEvent | IpcMainInvokeEvent, current: BrowserWindow | null, trusted: (url: string) => boolean): boolean {
  return !!current && !current.isDestroyed() && event.sender === current.webContents &&
    !!event.senderFrame && event.senderFrame === current.webContents.mainFrame && trusted(event.senderFrame.url)
}

/** Wrap registration once, including handlers registered by feature services. */
export function protectIpc(ipc: IpcMain, window: () => BrowserWindow | null, trusted: (url: string) => boolean): void {
  const handle = ipc.handle.bind(ipc)
  ipc.handle = (channel, listener) => handle(channel, (event: IpcMainInvokeEvent, ...args: any[]) => {
    if (!trustedRendererEvent(event, window(), trusted)) {
      throw new Error('Untrusted application request')
    }
    return listener(event, ...args)
  })
}
