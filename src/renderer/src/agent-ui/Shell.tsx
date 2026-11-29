import {NavigationIcon} from './NavigationIcon'
import {CollieMark} from '../CollieMark'
import {CircleArrowUp,LoaderCircle,Monitor} from 'lucide-react'
import {useEffect,useState} from 'react'
import {WorkspaceDialog} from '../WorkspaceDialog'
import type { AgentProvider } from '../../../shared/agent-types'
import type { AppUpdateState } from '../../../shared/types'
import {AiTaskToolbar} from '../AiTasks'
import { useI18n } from '../i18n'

export type AgentViewKey = 'overview' | 'health' | 'large' | 'duplicates' | 'privacy' | 'processes' | 'apps' | 'disk' | 'terminal' | 'startup' | 'agent' | 'history' | 'settings'

export function Shell({ activeView, provider, appVersion, updateState, hostname, osVersion, onNavigate, onInstallUpdate, children }: {
  activeView: AgentViewKey; provider: AgentProvider | null; healthCount:number; applicationCount:number; terminalCount:number;
  appVersion:string; updateState:AppUpdateState|null; hostname:string; osVersion:string;
  onNavigate:(view:AgentViewKey)=>void; onInstallUpdate:()=>void; children:React.ReactNode
}):React.JSX.Element {
  const {t}=useI18n()
  const [confirmUpdate,setConfirmUpdate]=useState(false)
  useEffect(()=>setConfirmUpdate(false),[updateState?.phase,updateState?.latestVersion])
  const updateReady=updateState?.phase==='downloaded',installing=updateState?.phase==='installing'
  const storage=[{id:'large',key:'large'},{id:'duplicates',key:'duplicates'},{id:'disk',key:'disk'},{id:'privacy',key:'privacy'}] as const
  const tools=[{id:'apps',key:'apps'},{id:'processes',key:'processes'},{id:'startup',key:'startup'},{id:'terminal',key:'terminal'},{id:'agent',key:'agent'}] as const
  const nav=(item:{id:AgentViewKey;key:string}):React.JSX.Element=><button key={item.id} type="button" className={`nav-button ${activeView===item.id?'is-active':''}`} title={t(`nav.${item.key}`)} aria-current={activeView===item.id?'page':undefined} onClick={()=>onNavigate(item.id)}><NavigationIcon kind={item.id}/><span>{t(`nav.${item.key}`)}</span>{activeView===item.id&&<i/>}</button>
  const preparingUpdate=updateState?.phase==='preparing'
  const platform=window.diskCollie?.platform
  const platformName=platform==='darwin'?'macOS':platform==='win32'?'Windows':platform==='linux'?'Linux':''
  return <div className="app-shell"><a className="space-skip" href="#main-content">{t('nav.skip')}</a><aside className="sidebar"><div className="brand"><span className="brand-mark brand-mascot"><CollieMark label={t('brand.collie')}/></span><div className="brand-copy"><strong>DiskCollie</strong><span className="brand-meta"><span className="brand-version">v{appVersion}</span>{updateReady?<button type="button" className="brand-update-button" title={t('update.readyHint')} aria-label={t('update.restart')} onClick={()=>setConfirmUpdate(true)}><CircleArrowUp size={14}/></button>:(updateState?.phase==='downloading'||preparingUpdate)?<span className="brand-update-progress" role="status" title={preparingUpdate?t('settings.updatePreparing'):t('settings.updateDownloading',{percent:Math.round(updateState?.downloadPercent||0)})} aria-label={preparingUpdate?t('settings.updatePreparing'):t('settings.updateDownloading',{percent:Math.round(updateState?.downloadPercent||0)})}><LoaderCircle className="spinner" size={12}/></span>:null}</span></div></div><nav className="nav-list" aria-label={t('nav.main')}>{nav({id:'overview',key:'home'})}<div className="space-nav-label">{t('nav.storage')}</div>{storage.map(nav)}<div className="space-nav-label">{t('nav.tools')}</div>{tools.map(nav)}</nav><div className="sidebar-footer"><button className={`nav-button provider-state settings-entry ${activeView==='settings'?'is-active':''}`} title={t('nav.settings')} aria-label={t('nav.settings')} aria-current={activeView==='settings'?'page':undefined} onClick={()=>onNavigate('settings')}><NavigationIcon kind="settings"/><div><strong>{t('nav.settings')}</strong><small>{t('settings.summary')}</small></div></button></div></aside><div className="workspace"><header className="topbar"><div className="device-status"><Monitor size={15}/><strong>{hostname||t('nav.device')}</strong><span>{platformName} {osVersion}</span></div><div className="space-topbar-right"><AiTaskToolbar/>{!window.diskCollie&&<span className="workspace-mode">{t('nav.demo')}</span>}</div></header><main className="page-stack" id="main-content" tabIndex={-1}>{children}</main></div>
    {confirmUpdate&&updateReady&&<WorkspaceDialog title={t('update.confirmTitle')} className="app-update-dialog" dismiss={()=>setConfirmUpdate(false)}><p>{t('update.confirmMessage',{version:updateState.latestVersion||''})}</p><p>{t('update.saveWork')}</p><footer><button type="button" className="space-button" onClick={()=>setConfirmUpdate(false)}>{t('common.cancel')}</button><button type="button" className="space-button primary" onClick={()=>{setConfirmUpdate(false);onInstallUpdate()}}><CircleArrowUp size={16}/>{t('update.restart')}</button></footer></WorkspaceDialog>}
    {installing&&<WorkspaceDialog title={t('update.installingTitle')} className="app-update-dialog app-update-installing" dismiss={()=>undefined}><div className="app-update-progress" role="status"><LoaderCircle className="spinner" size={22}/><p>{t('update.installingMessage')}</p></div></WorkspaceDialog>}
  </div>
}
