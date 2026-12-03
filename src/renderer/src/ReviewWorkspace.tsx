import {useCallback,useEffect,useRef,useState} from 'react'
import {CheckCircle2,FolderOpen,Image,LoaderCircle,Search,ShieldCheck,Trash2,X} from 'lucide-react'
import type {StorageActivity,StorageTaskScope} from '../../shared/storage-types'
import type {DeepCleanPreview,DeepCleanScan,DeepCleanSource} from '../../shared/deep-clean-types'
import type {LocalSpaceScan,PendingFile,SimilarPhoto,SimilarPhotoScan,ScanLocation} from '../../shared/review-types'
import {localizeText} from '../../shared/localization'
import {useI18n} from './i18n'
import {useMessages} from './Messages'
import {formatBytes} from './format-bytes'
import {readableTaskError} from './AiTasks'
import {WorkspaceDialog} from './WorkspaceDialog'
import {ScanLocationPicker} from './ScanLocationPicker'
import {demoDeveloper,demoLocalSpace,demoPending,demoPhotoPreview,demoPhotos,removeDemoPending} from './review-demo'
import {demoHistory} from './storage-demo'
import './ReviewWorkspace.css'

type Tab='pending'|'developer'|'local'|'photos'|'recent'
type ReviewConfirmation={kind:'pending'|'developer';names:string[];ids:string[];size:number;applicationData:boolean;sensitiveFiles:number}
const developerGroups=new Set(['development','project','xcode','ai','container'])

export function ReviewWorkspace({active,activity,onActivity}:{active:boolean;activity:StorageActivity|null;onActivity:(record:StorageActivity)=>void}):React.JSX.Element {
  const {t,locale,language}=useI18n(),{show}=useMessages()
  const [tab,setTab]=useState<Tab>('pending'),[busy,setBusy]=useState<StorageTaskScope|null>(null)
  const [pending,setPending]=useState<PendingFile[]>([]),[history,setHistory]=useState<StorageActivity[]>([])
  const [selection,setSelection]=useState(new Set<string>()),[developerSelection,setDeveloperSelection]=useState(new Set<string>())
  const [developer,setDeveloper]=useState<DeepCleanScan|null>(null),[local,setLocal]=useState<LocalSpaceScan|null>(null),[photos,setPhotos]=useState<SimilarPhotoScan|null>(null)
  const [localFilter,setLocalFilter]=useState('all'),[groupLimit,setGroupLimit]=useState(20)
  const [location,setLocation]=useState<ScanLocation>({id:'home',path:'',kind:'home'}),[distance,setDistance]=useState(4)
  const [preview,setPreview]=useState<DeepCleanPreview|null>(null),[photoPair,setPhotoPair]=useState<SimilarPhoto[]|null>(null)
  const [confirmation,setConfirmation]=useState<ReviewConfirmation|null>(null),[acknowledged,setAcknowledged]=useState(false)
  const [progress,setProgress]=useState<string>(''),[historyLimit,setHistoryLimit]=useState(30)
  const epoch=useRef(0),cancelled=useRef(false),working=useRef(false)
  const bytes=(value:number):string=>formatBytes(value,locale)
  const error=useCallback((value:unknown):void=>show({message:readableTaskError(value),tone:'error'}),[show])
  const refresh=useCallback(async():Promise<void>=>{
    const current=epoch.current
    if(window.diskCollie){const [pending,state]=await Promise.all([window.diskCollie.storagePending(),window.diskCollie.storageState()]);if(current!==epoch.current)return;setPending(pending);setHistory(state.history)}
    else{setPending(demoPending());setHistory((previous)=>previous.length?previous:demoHistory)}
  },[])
  useEffect(()=>{if(active)void refresh().catch(error)},[active,activity,refresh,error])
  useEffect(()=>{
    const stop=window.diskCollie?.onStorageScopeChanged(()=>{epoch.current++;cancelled.current=true;setPending([]);setSelection(new Set());setDeveloper(null);setDeveloperSelection(new Set());setLocal(null);setPhotos(null);setConfirmation(null);setPreview(null);setPhotoPair(null)})
    const stopIgnored=window.diskCollie?.onStorageIgnored(()=>{epoch.current++;cancelled.current=true;setSelection(new Set());setDeveloper(null);setDeveloperSelection(new Set());setLocal(null);setPhotos(null);setConfirmation(null);setPreview(null);setPhotoPair(null);void refresh().catch(error)})
    const progress=window.diskCollie?.onStorageProgress((value)=>{setProgress(`${value.entries.toLocaleString(locale)}${value.total!==undefined?' / '+value.total.toLocaleString(locale):''}`)})
    return()=>{epoch.current++;stop?.();stopIgnored?.();progress?.()}
  },[locale])
  const task=async<T,>(scope:StorageTaskScope,work:()=>Promise<T>):Promise<T|null>=>{
    if(working.current)return null
    const current=epoch.current;working.current=true;cancelled.current=false;setBusy(scope);setProgress('')
    try{const result=await work();return current===epoch.current&&!cancelled.current?result:null}catch(value){if(!cancelled.current&&current===epoch.current)error(value);return null}finally{working.current=false;setBusy(null);setProgress('')}
  }
  const cancel=async():Promise<void>=>{if(!busy)return;cancelled.current=true;try{await window.diskCollie?.storageCancel(busy)}catch(value){error(value)}}
  const toggle=(setter:React.Dispatch<React.SetStateAction<Set<string>>>,id:string):void=>setter((previous)=>{const next=new Set(previous);if(next.has(id))next.delete(id);else next.add(id);return next})
  const openTrash=async():Promise<void>=>{try{if(window.diskCollie)await window.diskCollie.storageOpenTrash();else show({message:t('review.trashInstructions'),tone:'info'})}catch(value){error(value)}}
  const scanDeveloper=async():Promise<void>=>{setDeveloperSelection(new Set());setDeveloper(null);const result=await task('cleanup',()=>window.diskCollie?window.diskCollie.storageDeepScan(['development','project','xcode','ai','container']):Promise.resolve(demoDeveloper));if(result)setDeveloper({...result,items:result.items.filter((item)=>developerGroups.has(item.group))})}
  const scanLocal=async():Promise<void>=>{setLocal(null);setLocalFilter('all');const result=await task('local-space',()=>window.diskCollie?window.diskCollie.storageLocalSpace():Promise.resolve(demoLocalSpace));if(result)setLocal(result)}
  const scanPhotos=async():Promise<void>=>{setPhotos(null);setPhotoPair(null);const result=await task('photos',()=>window.diskCollie?window.diskCollie.storagePhotos({scopeId:location.id,distance}):Promise.resolve(demoPhotos));if(result){setPhotos(result);setGroupLimit(20)}}
  const openPreview=async(source:DeepCleanSource,offset=0):Promise<void>=>{
    const result=await task('cleanup',()=>window.diskCollie?window.diskCollie.storageDeepPreview({id:source.id,offset}):Promise.resolve({id:source.id,files:[{id:'file1',name:'cache.data',path:source.path+'/cache.data',size:source.size,modified:Date.now()}],total:1,offset:0,nextOffset:null}))
    if(result)setPreview((previous)=>offset&&previous?.id===result.id?{...result,files:[...previous.files,...result.files]}:result)
  }
  const remove=async(ids:string[]):Promise<void>=>{try{setPending(window.diskCollie?await window.diskCollie.storageRemovePending(ids):removeDemoPending(ids));setSelection((previous)=>new Set([...previous].filter((id)=>!ids.includes(id))))}catch(value){error(value)}}
  const selected=pending.filter((item)=>selection.has(item.id))
  const sources=developer?.items.flatMap((item)=>item.sources)||[],chosenSources=sources.filter((source)=>developerSelection.has(source.id))
  const review=(kind:'pending'|'developer'):void=>{
    setAcknowledged(false)
    const items=kind==='pending'?selected:chosenSources
    setConfirmation({kind,names:items.map((item)=>item.path),ids:items.map((item)=>item.id),size:items.reduce((sum,item)=>sum+item.size,0),applicationData:kind==='pending'&&selected.some((item)=>item.applicationData),sensitiveFiles:kind==='pending'?selected.reduce((sum,item)=>sum+item.sensitiveFiles,0):0})
  }
  const execute=async():Promise<void>=>{
    const current=confirmation;if(!current||current.applicationData&&!acknowledged)return
    const result=await task(current.kind==='pending'?'analysis':'cleanup',async()=>{
      if(window.diskCollie)return current.kind==='pending'?window.diskCollie.storageCleanPending({ids:current.ids,acknowledgeApplicationData:acknowledged}):window.diskCollie.storageDeepClean({ids:current.ids,skipRunning:false})
      if(current.kind==='pending')removeDemoPending(current.ids)
      return {id:crypto.randomUUID(),date:new Date().toISOString(),kind:current.kind==='pending'?'analysis':'cleanup',items:current.ids.length,bytes:current.size,failures:0,locations:current.names,removedPaths:current.kind==='pending'?current.names:[],recovery:current.names.map((path)=>({path,method:current.kind==='pending'||chosenSources.find((source)=>source.path===path)?.cleanupMethod==='trash'?'trash':'permanent'}))} as StorageActivity
    })
    setConfirmation(null)
    if(result){onActivity(result);setHistory((previous)=>[result,...previous.filter((item)=>item.id!==result.id)]);setSelection(new Set());setDeveloperSelection(new Set());if(current.kind==='developer')setDeveloper(null);await refresh().catch(error);setTab('recent');show({message:t('confirm.completed',{count:result.items,size:bytes(result.bytes)}),tone:result.failures?'error':'success'})}
  }
  const revealDeep=async(id:string,path?:string):Promise<void>=>{try{if(window.diskCollie)await window.diskCollie.storageDeepReveal({id,path});else show({message:t('common.reveal'),tone:'info'})}catch(value){error(value)}}
  const scanning=busy&&!confirmation&&!preview
  const empty=(title:string):React.JSX.Element=><div className="space-empty review-empty"><ShieldCheck size={27}/><p>{title}</p></div>
  return <div className="space-workspace review-workspace">
    <header className="space-heading"><div><h1>{t('review.title')}</h1><p>{t('review.subtitle')}</p></div><button className="space-button" onClick={()=>{setTab('recent');void refresh().catch(error)}}>{t('review.recent')}</button></header>
    <div className="review-tabs" role="tablist" aria-label={t('review.title')}>{(['pending','developer','local','photos','recent'] as Tab[]).map((key)=><button key={key} id={`review-tab-${key}`} role="tab" aria-controls={`review-panel-${key}`} aria-selected={tab===key} onClick={()=>{setTab(key);if(key==='pending'||key==='recent')void refresh().catch(error)}}>{t(`review.${key}`)}{key==='pending'&&pending.length>0&&<span>{pending.length}</span>}</button>)}</div>
    {scanning&&<div className="review-progress" role="status"><LoaderCircle size={17} className="spinner"/><span>{t('common.working')} {progress}</span><button className="space-button" onClick={()=>void cancel()}>{t('common.cancel')}</button></div>}
    <section role="tabpanel" id={`review-panel-${tab}`} aria-labelledby={`review-tab-${tab}`}>
    {tab==='pending'&&<>
      <p className="review-note">{t('review.pendingNote')}</p>
      {pending.length>0?<><div className="review-toolbar"><label><input type="checkbox" checked={pending.every((item)=>selection.has(item.id))} disabled={Boolean(busy)} onChange={(event)=>setSelection(event.target.checked?new Set(pending.map((item)=>item.id)):new Set())}/>{t('common.selectAll')}</label><span>{t('common.items',{count:pending.length})} · {bytes(pending.reduce((sum,item)=>sum+item.size,0))}</span></div><div className="review-list">{pending.map((item)=><div className="review-row" key={item.id}><input type="checkbox" aria-label={item.path} checked={selection.has(item.id)} disabled={Boolean(busy)} onChange={()=>toggle(setSelection,item.id)}/><div><strong>{item.path.split(/[/\\]/).pop()}</strong><code>{item.path}</code>{(item.applicationData||item.sensitiveFiles>0)&&<small>{t('review.sensitive')}</small>}</div><b>{bytes(item.size)}</b><button className="icon-button" disabled={Boolean(busy)} aria-label={`${t('review.removePending')} ${item.path}`} onClick={()=>void remove([item.id])}><X size={16}/></button></div>)}</div>{selected.length>0&&<div className="review-footer"><span>{t('common.selected',{count:selected.length})} · {bytes(selected.reduce((sum,item)=>sum+item.size,0))}</span><button className="space-button primary" disabled={Boolean(busy)} onClick={()=>review('pending')}>{t('review.reviewSelected')}</button></div>}</>:empty(t('review.pendingEmpty'))}
    </>}
    {tab==='developer'&&<>
      <div className="review-intro"><ShieldCheck size={21}/><div><strong>{t('review.developerProtected')}</strong><p>{t('review.developerNote')}</p></div><button className="space-button primary" disabled={Boolean(busy)} onClick={()=>void scanDeveloper()}><Search size={15}/>{t(developer?'common.rescan':'common.scan')}</button></div>
      {developer?<><p className="review-note">{t('deep.scanSummary',{size:bytes(developer.items.reduce((sum,item)=>sum+item.size,0)),count:sources.length})}{developer.errors>0&&' · '+t('deep.scanErrors',{count:developer.errors})}{developer.limited&&' · '+t('deep.scanLimited')}</p>{!developer.items.length&&empty(t('deep.noSources'))}{developer.items.map((item)=><details className="review-developer-item" key={item.id} open><summary><span><strong>{localizeText(language,item.name.zh,item.name.en)}</strong><small>{t(`deep.group.${item.group}`)} · {t(`deep.risk.${item.risk}`)}</small></span><b>{bytes(item.size)}</b></summary><p>{localizeText(language,item.description.zh,item.description.en)}</p>{item.runningApps.length>0&&<p className="review-warning">{t('deep.runningApps',{names:item.runningApps.join(', ')})}</p>}{item.sources.map((source)=><div className="review-row" key={source.id}><input type="checkbox" checked={developerSelection.has(source.id)} disabled={Boolean(busy)||source.status!=='ready'} aria-label={source.path} onChange={()=>toggle(setDeveloperSelection,source.id)}/><div><code>{source.path}</code><small>{t(`deep.status.${source.status}`)} · {t(`deep.method.${source.cleanupMethod||'delete'}`)} · {t('deep.files',{count:source.count})}</small></div><b>{bytes(source.size)}</b><button className="space-button" disabled={Boolean(busy)||!source.count} onClick={()=>void openPreview(source)}>{t('review.preview')}</button><button className="icon-button" aria-label={`${t('common.reveal')} ${source.path}`} onClick={()=>void revealDeep(source.id)}><FolderOpen size={16}/></button></div>)}</details>)}{chosenSources.length>0&&<div className="review-footer"><span>{t('common.selected',{count:chosenSources.length})} · {bytes(chosenSources.reduce((sum,item)=>sum+item.size,0))}</span><button className="space-button primary" disabled={Boolean(busy)} onClick={()=>review('developer')}>{t('review.reviewSelected')}</button></div>}</>:!busy&&empty(t('review.developerStart'))}
    </>}
    {tab==='local'&&<>
      <div className="review-intro"><ShieldCheck size={21}/><div><strong>{t('review.localReadOnly')}</strong><p>{t('review.localNote')}</p></div><button className="space-button primary" disabled={Boolean(busy)} onClick={()=>void scanLocal()}><Search size={15}/>{t(local?'common.rescan':'common.scan')}</button></div>
      {local?<><p className="review-note">{t('review.localSummary',{size:bytes(local.items.reduce((sum,item)=>sum+item.size,0)),errors:local.errors})}{local.limited&&' · '+t('review.limited')}</p><div className="review-tabs" role="group" aria-label={t('review.local')}><button className={localFilter==='all'?'is-active':''} onClick={()=>setLocalFilter('all')}>{t('category.all')}</button>{[...new Set(local.items.map((item)=>item.application))].map((name)=><button className={localFilter===name?'is-active':''} key={name} onClick={()=>setLocalFilter(name)}>{name}</button>)}</div><div className="review-list">{local.items.filter((item)=>localFilter==='all'||item.application===localFilter).map((item)=><div className="review-row" key={item.id}><ShieldCheck size={18}/><div><strong>{item.application} · {t(`review.category.${item.category}`)}</strong><code>{item.path}</code><small>{t(item.category==='cache'?'review.cacheReview':'review.userData')}</small></div><b>{bytes(item.size)}</b><button className="icon-button" aria-label={`${t('common.reveal')} ${item.application} ${t(`review.category.${item.category}`)}`} onClick={()=>{if(window.diskCollie)void window.diskCollie.storageLocalReveal(item.id).catch(error);else show({message:t('common.reveal'),tone:'info'})}}><FolderOpen size={16}/></button></div>)}</div>{!local.items.length&&empty(t('review.localEmpty'))}</>:!busy&&empty(t('review.localStart'))}
    </>}
    {tab==='photos'&&<>
      <p className="review-note">{t('review.photosNote')}</p>
      <ScanLocationPicker value={location.id} extra={location.path?location:null} disabled={Boolean(busy)} onChange={(location)=>{setLocation(location);setPhotos(null)}}/>
      <div className="review-toolbar"><label>{t('review.photoThreshold')}<select aria-label={t('review.photoThreshold')} disabled={Boolean(busy)} value={distance} onChange={(event)=>{setDistance(Number(event.target.value));setPhotos(null)}}><option value={0}>{t('review.photoStrict')}</option><option value={4}>{t('review.photoBalanced')}</option><option value={8}>{t('review.photoBroad')}</option></select></label><button className="space-button primary" disabled={Boolean(busy)} onClick={()=>void scanPhotos()}><Image size={16}/>{t(photos?'common.rescan':'common.scan')}</button></div>
      {photos?<><p className="review-note">{t('review.photoSummary',{count:photos.examined,groups:photos.groups.length,skipped:photos.skipped})}{photos.limited&&' · '+t('review.limited')}<code>{photos.root}</code></p>{!photos.groups.length&&empty(t('review.photoEmpty'))}{photos.groups.slice(0,groupLimit).map((group)=><PhotoGroup key={group.id} photos={group.photos} generation={photos.generation} onCompare={(photo)=>setPhotoPair([group.photos[0],photo])}/>)}{photos.groups.length>groupLimit&&<button className="space-button" onClick={()=>setGroupLimit((limit)=>limit+20)}>{t('common.more')}</button>}</>:!busy&&empty(t('review.photoStart'))}
    </>}
    {tab==='recent'&&<>
      <div className="review-intro"><CheckCircle2 size={21}/><div><strong>{t('review.recoveryTitle')}</strong><p>{t('review.trashInstructions')}</p></div><button className="space-button" onClick={()=>void openTrash()}><FolderOpen size={15}/>{t('review.openTrash')}</button></div>
      {!history.length?empty(t('home.noHistory')):history.slice(0,historyLimit).map((record)=><details className="review-history" key={record.id}><summary><span><strong>{t(`history.${record.kind}`)}</strong><small>{new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeStyle:'short'}).format(new Date(record.date))} · {t('history.items',{count:record.items})}{record.failures>0&&' · '+t('history.failures',{count:record.failures})}</small></span><b>{bytes(record.bytes)}</b></summary><p>{record.recovery?t('review.recoveryRecorded'):t('review.recoveryLegacy')}</p>{record.recovery?.map((item,index)=><div className="review-history-path" key={index}><code>{item.path}</code><span>{t(`review.recovery.${item.method}`)}</span></div>)}{!record.recovery&&record.locations.map((path)=><code key={path}>{path}</code>)}{record.errors?.map((item,index)=><p className="review-warning" key={index}><code>{item.path}</code>{item.message}</p>)}</details>)}{history.length>historyLimit&&<button className="space-button" onClick={()=>setHistoryLimit((limit)=>limit+30)}>{t('common.more')}</button>}
    </>}
    </section>
    {confirmation&&<WorkspaceDialog title={t('review.reviewSelected')} dismiss={()=>{if(!busy)setConfirmation(null)}}><p>{t('confirm.description',{count:confirmation.ids.length,size:bytes(confirmation.size)})}</p><p>{t(confirmation.kind==='developer'?'deep.confirmMethods':'confirm.trash')}</p>{confirmation.sensitiveFiles>0&&<p className="review-warning">{t('disk.directorySensitiveWarning')}</p>}{confirmation.applicationData&&<label className="review-ack"><input type="checkbox" checked={acknowledged} disabled={Boolean(busy)} onChange={(event)=>setAcknowledged(event.target.checked)}/>{t('disk.applicationDataConfirm')}</label>}<div className="space-dialog-files">{confirmation.names.map((name)=><code key={name}>{name}</code>)}</div><footer><button className="space-button" disabled={Boolean(busy)} onClick={()=>setConfirmation(null)}>{t('common.cancel')}</button><button className="space-button danger" disabled={Boolean(busy)||confirmation.applicationData&&!acknowledged} onClick={()=>void execute()}>{busy?<LoaderCircle size={16} className="spinner"/>:<Trash2 size={16}/>} {t('review.execute')}</button></footer></WorkspaceDialog>}
    {preview&&<WorkspaceDialog title={t('review.preview')} dismiss={()=>setPreview(null)}><div className="review-preview-files">{preview.files.map((file)=><div key={file.id}><code>{file.path}</code><b>{bytes(file.size)}</b><button className="icon-button" aria-label={`${t('common.reveal')} ${file.path}`} onClick={()=>void revealDeep(preview.id,file.path)}><FolderOpen size={15}/></button></div>)}</div><p>{t('deep.previewCount',{shown:preview.files.length,total:preview.total})}</p>{preview.nextOffset!==null&&<button className="space-button" disabled={Boolean(busy)} onClick={()=>{const source=sources.find((source)=>source.id===preview.id);if(source)void openPreview(source,preview.nextOffset!)}}>{t('common.more')}</button>}<footer><button className="space-button" onClick={()=>setPreview(null)}>{t('common.close')}</button></footer></WorkspaceDialog>}
    {photoPair&&photos&&<WorkspaceDialog title={t('review.comparePhotos')} className="review-photo-dialog" dismiss={()=>setPhotoPair(null)}><p>{t('review.photosHumanReview')}</p><div className="review-photo-pair">{photoPair.map((photo,index)=><PhotoCard key={`${photo.file.id}:${index}`} photo={photo} generation={photos.generation}/>)}</div><footer><button className="space-button" onClick={()=>setPhotoPair(null)}>{t('common.close')}</button></footer></WorkspaceDialog>}
  </div>
}

function PhotoGroup({photos,generation,onCompare}:{photos:SimilarPhoto[];generation:number;onCompare:(photo:SimilarPhoto)=>void}):React.JSX.Element {
  const {t}=useI18n(),[limit,setLimit]=useState(4)
  return <section className="review-photo-group"><header><h2>{photos[0].file.name}</h2><span>{t('common.items',{count:photos.length})}</span></header><div className="review-photo-grid">{photos.slice(0,limit).map((photo,index)=><PhotoCard key={photo.file.id} photo={photo} generation={generation} reference={index===0} onCompare={index===0?undefined:()=>onCompare(photo)}/>)}</div>{photos.length>limit&&<button className="space-button" onClick={()=>setLimit((limit)=>limit+4)}>{t('common.more')}</button>}</section>
}
function PhotoCard({photo,generation,onCompare,reference}:{photo:SimilarPhoto;generation:number;onCompare?:()=>void;reference?:boolean}):React.JSX.Element {
  const {t,locale}=useI18n(),{show}=useMessages(),ref=useRef<HTMLElement>(null)
  const [src,setSrc]=useState<string|null>(window.diskCollie?null:demoPhotoPreview),[failure,setFailure]=useState(false)
  useEffect(()=>{
    if(!window.diskCollie)return
    let mounted=true;setSrc(null);setFailure(false)
    const observer=new IntersectionObserver((entries)=>{if(!entries.some((entry)=>entry.isIntersecting))return;observer.disconnect();void window.diskCollie!.storagePhotoPreview({generation,id:photo.file.id}).then((src)=>{if(mounted)setSrc(src)}).catch(()=>{if(mounted)setFailure(true)})})
    if(ref.current)observer.observe(ref.current)
    return()=>{mounted=false;observer.disconnect()}
  },[generation,photo.file.id])
  return <article className="review-photo" ref={ref}><div className="review-photo-image">{src?<img src={src} alt={photo.file.name}/>:failure?<span>{t('review.photoUnavailable')}</span>:<LoaderCircle className="spinner" size={20}/>}</div><strong>{photo.file.name}</strong><code title={photo.file.path}>{photo.file.path}</code><small>{photo.width} × {photo.height} · {formatBytes(photo.file.size,locale)} · {reference?t('review.reference'):t('review.photoDistance',{count:photo.distance})}</small><footer>{onCompare&&<button className="space-button" onClick={onCompare}>{t('review.comparePhotos')}</button>}<button className="icon-button" aria-label={`${t('common.reveal')} ${photo.file.name}`} onClick={()=>{if(window.diskCollie)void window.diskCollie.storagePhotoReveal({generation,id:photo.file.id}).catch((error)=>show({message:readableTaskError(error),tone:'error'}));else show({message:t('common.reveal'),tone:'info'})}}><FolderOpen size={16}/></button></footer></article>
}
