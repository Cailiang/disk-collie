import {FolderOpen} from 'lucide-react'
import type {LocalSpaceFile,LocalSpaceFiles,LocalFileGroup} from '../../shared/review-types'
import {useI18n} from './i18n'
import {formatBytes} from './format-bytes'
import {WorkspaceDialog} from './WorkspaceDialog'

export function LocalAppStatus({running,checking,onCheck}:{running:string[]|null;checking:boolean;onCheck:()=>void}):React.JSX.Element{
  const {t}=useI18n()
  return <div className="review-app-status" role="status"><p>{t(checking?'review.checkingApps':running===null?'review.appStatusUnknown':running.length?'review.appsRunning':'review.appsClosed',{names:running?.join(', ')||''})}</p><button className="space-button" disabled={checking} onClick={onCheck}>{t('review.checkApps')}</button></div>
}
interface Props{
  data:LocalSpaceFiles;group:LocalFileGroup|undefined;selection:Map<string,LocalSpaceFile>;busy:boolean
  running:string[]|null;checking:boolean;onCheck:()=>void;onClose:()=>void;onReview:()=>void;onClear:()=>void
  onGroup:(group:LocalFileGroup|undefined)=>void;onSelectGroup:(group:LocalFileGroup,selected:boolean)=>void
  onSelect:(file:LocalSpaceFile,selected:boolean)=>void;onSelectPage:(files:LocalSpaceFile[],selected:boolean)=>void;onMore:()=>void;onReveal:(file:LocalSpaceFile)=>void
}
export function LocalSpaceFilesDialog({data,group,selection,busy,running,checking,onCheck,onClose,onReview,onClear,onGroup,onSelectGroup,onSelect,onSelectPage,onMore,onReveal}:Props):React.JSX.Element{
  const {t,locale}=useI18n(),bytes=(size:number):string=>formatBytes(size,locale)
  return <WorkspaceDialog title={`${data.item.application} · ${t(`review.category.${data.item.category}`)}`} className="review-files-dialog" dismiss={onClose}>
    <div className="review-files-body">
    <p className="review-attachment-note">{t('review.attachmentsNote')}</p>
    <LocalAppStatus running={running} checking={checking} onCheck={onCheck}/>
    {data.item.protectedCount>0&&<p className="review-protected-note">{t('review.protectedFiles',{count:data.item.protectedCount,size:bytes(data.item.protectedSize)})}</p>}
    <div className="review-file-groups" role="group" aria-label={t('review.fileGroups')}>
      {data.groups.map(summary=>{const count=[...selection.values()].filter(file=>file.itemId===data.item.id&&file.group===summary.kind).length;return <div key={summary.kind} className={group===summary.kind?'is-active':''}>
        <input type="checkbox" aria-label={t('review.selectGroup',{name:t(`review.group.${summary.kind}`),count:summary.count})} checked={count===summary.count} ref={input=>{if(input)input.indeterminate=count>0&&count<summary.count}} disabled={busy} onChange={event=>onSelectGroup(summary.kind,event.target.checked)}/>
        <button className="review-group-filter" aria-pressed={group===summary.kind} disabled={busy} onClick={()=>onGroup(group===summary.kind?undefined:summary.kind)}><strong>{t(`review.group.${summary.kind}`)}</strong><span>{t('common.items',{count:summary.count})} · {bytes(summary.size)}</span></button>
      </div>})}
    </div>
    <p className="review-note">{t('review.groupSelectHint')}</p>
    <label className="review-select-page"><input type="checkbox" disabled={busy||!data.files.length} checked={data.files.length>0&&data.files.every(file=>selection.has(file.id))} onChange={event=>onSelectPage(data.files,event.target.checked)}/>{t('common.selectAll')}</label>
    <div className="review-local-files">{data.files.map(file=><div className="review-row" key={file.id}>
      <input type="checkbox" aria-label={file.path} checked={selection.has(file.id)} disabled={busy} onChange={event=>onSelect(file,event.target.checked)}/>
      <div><strong>{file.path.split(/[/\\]/).pop()}</strong><code>{file.path}</code></div><b>{bytes(file.size)}</b>
      <button className="icon-button" data-tooltip={t('common.reveal')} aria-label={`${t('common.reveal')} ${file.path}`} onClick={()=>onReveal(file)}><FolderOpen size={16}/></button>
    </div>)}</div>
    {!data.files.length&&<p>{t('review.noEligibleFiles')}</p>}
    <p>{t('deep.previewCount',{shown:data.files.length,total:data.total})}</p>
    {data.nextOffset!==null&&<button className="space-button" disabled={busy} onClick={onMore}>{t('common.more')}</button>}
    </div>
    <footer><span>{t('common.selected',{count:selection.size})}</span><button className="space-button" disabled={busy||!selection.size} onClick={onClear}>{t('review.clearSelection')}</button><button className="space-button" onClick={onClose}>{t('common.close')}</button><button className="space-button danger" disabled={busy||!selection.size} onClick={onReview}>{t('common.trash')}</button></footer>
  </WorkspaceDialog>
}
