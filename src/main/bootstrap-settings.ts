import type {BrowserWindow, IpcMain} from 'electron'
import type {AppSettings} from '../shared/app-settings'
import {trustedRendererEvent} from './window-security'

/** Preload needs the current in-memory appearance before the first renderer paint. */
export function registerBootstrapSettings(ipc: IpcMain, window: () => BrowserWindow | null,
  trusted: (url: string) => boolean, settings: () => AppSettings): void {
  ipc.on('diskcollie:settings:bootstrap', event => {
    // Synchronous requests must always receive a reply, including rejected senders.
    if (!trustedRendererEvent(event, window(), trusted)) {
      event.returnValue = null
      return
    }
    const {language, theme} = settings()
    event.returnValue = {language, theme}
  })
}
