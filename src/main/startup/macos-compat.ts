import {release} from 'node:os'
import type {StartupApi} from '../../shared/startup-types'

export function supportsMacBackgroundItems(darwinRelease=release()):boolean {
  // macOS 13 introduced the background-task catalog read by sfltool dumpbtm.
  return Number.parseInt(darwinRelease.split('.')[0],10)>=22
}

export function macStartupSettingsUrl(section:Parameters<StartupApi['startupSettings']>[0],darwinRelease=release()):string {
  if(section==='privacy')return 'x-apple.systempreferences:com.apple.preference.security?Privacy_AllFiles'
  if(section==='automation')return 'x-apple.systempreferences:com.apple.preference.security?Privacy_Automation'
  return supportsMacBackgroundItems(darwinRelease)
    ?'x-apple.systempreferences:com.apple.LoginItems-Settings.extension'
    :'x-apple.systempreferences:com.apple.preferences.users?startupItemsPref'
}
