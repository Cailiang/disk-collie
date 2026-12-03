import {useCallback,useEffect,useRef,useState} from 'react'
import {FolderOpen,Image,LoaderCircle,Search,ShieldCheck,Trash2,X,EyeOff} from 'lucide-react'
import type {StorageActivity,StorageTaskScope,StorageProgress} from '../../shared/storage-types'
import type {DeepCleanPreview,DeepCleanScan,DeepCleanSource} from '../../shared/deep-clean-types'
import type {LocalSpaceScan,LocalSpaceFile,LocalSpaceFiles,LocalFileGroup,PendingFile,SimilarPhoto,SimilarPhotoScan,ScanLocation} from '../../shared/review-types'
import {localizeText} from '../../shared/localization'
import {scanPathMatcher} from '../../shared/scan-exclusions'
import {useI18n} from './i18n'
import {useMessages} from './Messages'
import {formatBytes} from './format-bytes'
import {readableTaskError} from './AiTasks'
import {WorkspaceDialog} from './WorkspaceDialog'
import {ScanLocationPicker} from './ScanLocationPicker'
import {demoDeveloper,demoLocalSpace,demoLocalFiles,demoPending,demoPhotoPreview,demoPhotos,removeDemoPending} from './review-demo'
import {LocalSpaceFilesDialog,LocalAppStatus} from './LocalSpaceFilesDialog'
import './ReviewWorkspace.css'

type Tab='pending'|'developer'|'local'|'photos'
type ReviewConfirmation={kind:Tab;names:string[];ids:string[];size:number;applicationData:boolean;sensitiveFiles:number}
const developerGroups=new Set(['development','project','xcode','ai','container'])
const tabScope:Record<Tab,StorageTaskScope>={pending:'analysis',developer:'cleanup',local:'local-space',photos:'photos'}
const withoutPhotos=(scan:SimilarPhotoScan,paths:string[]):SimilarPhotoScan=>{const removed=scanPathMatcher(paths);return {...scan,groups:scan.groups.map(group=>({...group,photos:group.photos.filter(photo=>!removed(photo.file.path))})).filter(group=>group.photos.length>1)}}
const demoWait=async<T,>(value:T):Promise<T>=>{await new Promise(resolve=>setTimeout(resolve,Number(new URLSearchParams(location.search).get('demoReviewMs'))||150));return structuredClone(value)}

export function ReviewWorkspace({active,activity,onActivity}:{active:boolean;activity:StorageActivity|null;onActivity:(record:StorageActivity)=>void}):React.JSX.Element {
  const {t,locale,language}=useI18n(),{show}=useMessages()
  const [tab,setTab]=useState<Tab>('pending'),[busyScopes,setBusyScopes]=useState(new Set<StorageTaskScope>()),[mutating,setMutating]=useState(false)
  const [pending,setPending]=useState<PendingFile[]>([]),[selection,setSelection]=useState(new Set<string>()),[developerSelection,setDeveloperSelection]=useState(new Set<string>())
  const [developer,setDeveloper]=useState<DeepCleanScan|null>(null),[local,setLocal]=useState<LocalSpaceScan|null>(null),[photos,setPhotos]=useState<SimilarPhotoScan|null>(null)
  const [localFilter,setLocalFilter]=useState('all'),[localFiles,setLocalFiles]=useState<LocalSpaceFiles|null>(null),[localSelection,setLocalSelection]=useState(new Map<string,LocalSpaceFile>())
  const [localGroup,setLocalGroup]=useState<LocalFileGroup|undefined>(),[runningLocal,setRunningLocal]=useState<string[]|null>(null),[checkingLocal,setCheckingLocal]=useState(false)
  const [photoSelection,setPhotoSelection]=useState(new Set<number>()),[groupLimit,setGroupLimit]=useState(20)
  const [location,setLocation]=useState<ScanLocation>({id:'home',path:'',kind:'home'}),[distance,setDistance]=useState(4)
  const [preview,setPreview]=useState<DeepCleanPreview|null>(null),[photoPair,setPhotoPair]=useState<SimilarPhoto[]|null>(null)
  const [confirmation,setConfirmation]=useState<ReviewConfirmation|null>(null),[acknowledged,setAcknowledged]=useState(false)
  const [progress,setProgress]=useState<Partial<Record<StorageTaskScope,StorageProgress>>>({})
  const epoch=useRef(0),working=useRef(new Set<StorageTaskScope>()),cancelled=useRef(new Set<StorageTaskScope>()),mutation=useRef(false)
  const busy=mutating||busyScopes.has(tabScope[tab])
  const bytes=(value:number):string=>formatBytes(value,locale)
  const error=useCallback((value:unknown):void=>show({message:readableTaskError(value),tone:'error'}),[show])
  const refresh=useCallback(async():Promise<void>=>{
    const current=epoch.current,pending=window.diskCollie?await window.diskCollie.storagePending():demoPending()
    if(current===epoch.current)setPending(pending)
  },[])
  useEffect(()=>{if(active)void refresh().catch(error)},[active,activity,refresh,error])
  useEffect(()=>{
    if(!activity?.removedPaths?.length)return
    const paths=activity.removedPaths
    setPhotos(previous=>previous?withoutPhotos(previous,paths):null)
    setPhotoPair(null)
    setLocalFiles(null);setLocalSelection(new Map())
    if(window.diskCollie)void window.diskCollie.storageLocalItems().then(items=>setLocal(previous=>previous?{...previous,items}:null)).catch(error)
  },[activity?.id,error])
  useEffect(()=>{
    const reset=():void=>{epoch.current++;for(const scope of working.current)cancelled.current.add(scope);setPending([]);setSelection(new Set());setDeveloper(null);setDeveloperSelection(new Set());setLocal(null);setLocalFiles(null);setLocalSelection(new Map());setPhotos(null);setPhotoSelection(new Set());setConfirmation(null);setPreview(null);setPhotoPair(null)}
    const stop=window.diskCollie?.onStorageScopeChanged(reset)
    const stopIgnored=window.diskCollie?.onStorageIgnored(input=>{
      if(input.origin==='photos'){setPhotos(previous=>previous?withoutPhotos(previous,[input.path]):null);setPhotoPair(null);setPhotoSelection(new Set())}else reset()
      void refresh().catch(error)
    })
    const stopProgress=window.diskCollie?.onStorageProgress(value=>{if(value.scope)setProgress(previous=>({...previous,[value.scope!]:value}))})
    return()=>{epoch.current++;stop?.();stopIgnored?.();stopProgress?.()}
  },[refresh,error])
  const task=async<T,>(scope:StorageTaskScope,work:()=>Promise<T>,isMutation=false):Promise<T|null>=>{
    if(working.current.has(scope)||mutation.current)return null
    const current=epoch.current;working.current.add(scope);cancelled.current.delete(scope);setBusyScopes(new Set(working.current));setProgress(previous=>({...previous,[scope]:undefined}))
    if(isMutation){mutation.current=true;setMutating(true)}
    try{const result=await work();return current===epoch.current&&!cancelled.current.has(scope)?result:null}catch(value){if(!cancelled.current.has(scope)&&current===epoch.current)error(value);return null}finally{working.current.delete(scope);setBusyScopes(new Set(working.current));if(isMutation){mutation.current=false;setMutating(false)}}
  }
  const cancel=async(scope:StorageTaskScope):Promise<void>=>{cancelled.current.add(scope);if(scope==='photos'){setPhotos(null);setPhotoPair(null);setPhotoSelection(new Set())}try{await window.diskCollie?.storageCancel(scope)}catch(value){error(value)}}
  const toggle=<T,>(setter:React.Dispatch<React.SetStateAction<Set<T>>>,id:T):void=>setter(previous=>{const next=new Set(previous);if(!next.delete(id))next.add(id);return next})
  const scanDeveloper=async():Promise<void>=>{setDeveloperSelection(new Set());setDeveloper(null);const result=await task('cleanup',()=>window.diskCollie?window.diskCollie.storageDeepScan(['development','project','xcode','ai','container']):demoWait(demoDeveloper));if(result)setDeveloper({...result,items:result.items.filter(item=>developerGroups.has(item.group))})}
  const scanLocal=async():Promise<void>=>{setLocal(null);setLocalFiles(null);setLocalSelection(new Map());setLocalFilter('all');const result=await task('local-space',()=>window.diskCollie?window.diskCollie.storageLocalSpace():demoWait(demoLocalSpace));if(result)setLocal(result)}
  const scanPhotos=async(resume=false):Promise<void>=>{if(!resume)setPhotos(null);setPhotoPair(null);setPhotoSelection(new Set());const result=await task('photos',()=>window.diskCollie?window.diskCollie.storagePhotos({scopeId:location.id,distance,...(resume&&photos?{resume:photos.generation}:{})}):demoWait(demoPhotos));if(result){setPhotos(result);setGroupLimit(20)}}
  const checkLocalApps=async():Promise<void>=>{
    const current=epoch.current;setCheckingLocal(true);setRunningLocal(null)
    try{const running=window.diskCollie?await window.diskCollie.storageLocalStatus():[];if(current===epoch.current)setRunningLocal(running)}catch(value){error(value)}finally{setCheckingLocal(false)}
  }
  const openLocal=async(id:string,offset=0,group?:LocalFileGroup):Promise<void>=>{
    const result=await task('local-space',()=>window.diskCollie?window.diskCollie.storageLocalFiles({id,offset,group}):Promise.resolve(demoLocalFiles(id,offset,group)))
    if(result){setLocalGroup(group);setLocalFiles(previous=>offset&&previous?.item.id===id?{...result,files:[...previous.files,...result.files]}:result);if(!offset)void checkLocalApps()}
  }
  const selectLocalGroup=async(group:LocalFileGroup,selected:boolean):Promise<void>=>{
    if(!localFiles)return
    const id=localFiles.item.id
    if(!selected){setLocalSelection(previous=>new Map([...previous].filter(([,file])=>file.itemId!==id||file.group!==group)));return}
    const result=await task('local-space',()=>window.diskCollie?window.diskCollie.storageLocalSelect({id,group}):Promise.resolve(demoLocalFiles(id,0,group,true).files))
    if(result)setLocalSelection(previous=>{const next=new Map(previous);for(const file of result)next.set(file.id,file);return next})
  }
  const openPreview=async(source:DeepCleanSource,offset=0):Promise<void>=>{
    const result=await task('cleanup',()=>window.diskCollie?window.diskCollie.storageDeepPreview({id:source.id,offset}):Promise.resolve({id:source.id,files:[{id:'file1',name:'cache.data',path:source.path+'/cache.data',size:source.size,modified:Date.now()}],total:1,offset:0,nextOffset:null}))
    if(result)setPreview(previous=>offset&&previous?.id===result.id?{...result,files:[...previous.files,...result.files]}:result)
  }
  const remove=async(ids:string[]):Promise<void>=>{try{setPending(window.diskCollie?await window.diskCollie.storageRemovePending(ids):removeDemoPending(ids));setSelection(previous=>new Set([...previous].filter(id=>!ids.includes(id))))}catch(value){error(value)}}
  const selected=pending.filter(item=>selection.has(item.id)),chosenLocal=[...localSelection.values()]
  const sources=developer?.items.flatMap(item=>item.sources)||[],chosenSources=sources.filter(source=>developerSelection.has(source.id))
  const chosenPhotos=photos?.groups.flatMap(group=>group.photos).filter(photo=>photoSelection.has(photo.file.id))||[]
  const review=(kind:Tab,photoOverride?:SimilarPhoto[]):void=>{
    const photoItems=photoOverride||chosenPhotos
    if(kind==='photos'&&photos?.groups.some(group=>group.photos.every(photo=>photoItems.some(selected=>selected.file.id===photo.file.id)))){error(new Error(t('storage.photoKeepOne')));return}
    const items=kind==='pending'?selected:kind==='developer'?chosenSources:kind==='local'?chosenLocal:photoItems.map(photo=>({...photo.file,id:String(photo.file.id),size:photo.file.allocated}))
    if(!items.length)return
    if(kind!=='developer'&&kind!=='local'&&items.length>500){error(new Error(t('review.batchLimit',{count:500})));return}
    if(kind==='local')void checkLocalApps()
    setAcknowledged(false);setLocalFiles(null);setPhotoPair(null)
    setConfirmation({kind,names:items.slice(0,100).map(item=>item.path),ids:items.map(item=>item.id),size:items.reduce((sum,item)=>sum+item.size,0),applicationData:kind==='pending'?selected.some(item=>item.applicationData):kind==='local'&&chosenLocal.some(item=>item.category!=='cache'),sensitiveFiles:kind==='pending'?selected.reduce((sum,item)=>sum+item.sensitiveFiles,0):0})
  }
  const execute=async():Promise<void>=>{
    const current=confirmation;if(!current||current.applicationData&&!acknowledged)return
    const result=await task(tabScope[current.kind],async()=>{
      if(window.diskCollie){
        if(current.kind==='pending')return window.diskCollie.storageCleanPending({ids:current.ids,acknowledgeApplicationData:acknowledged})
        if(current.kind==='developer')return window.diskCollie.storageDeepClean({ids:current.ids,skipRunning:false})
        if(current.kind==='local')return window.diskCollie.storageLocalClean({ids:current.ids,acknowledgeData:acknowledged})
        return window.diskCollie.storagePhotoClean({generation:photos!.generation,ids:current.ids.map(Number)})
      }
      if(current.kind==='pending')removeDemoPending(current.ids)
      return {id:crypto.randomUUID(),date:new Date().toISOString(),kind:current.kind==='developer'?'cleanup':'analysis',items:current.ids.length,bytes:current.size,failures:0,locations:current.names,removedPaths:current.kind==='developer'?[]:current.names} as StorageActivity
    },true)
    if(!result&&current.kind==='local'){void checkLocalApps();return}
    setConfirmation(null)
    if(result){
      onActivity(result);setSelection(new Set());setDeveloperSelection(new Set());setLocalSelection(new Map());setPhotoSelection(new Set())
      if(current.kind==='developer')setDeveloper(null)
      if(current.kind==='photos')setPhotos(previous=>previous?withoutPhotos(previous,result.removedPaths||[]):null)
      if(current.kind==='local'&&!window.diskCollie)setLocal(previous=>previous?{...previous,items:previous.items.filter(item=>!chosenLocal.some(file=>file.itemId===item.id))}:null)
      await refresh().catch(error)
      show({message:t('confirm.completed',{count:result.items,size:bytes(result.bytes)})+(result.failures?'\n'+t('confirm.failed')+'\n'+(result.errors||[]).slice(0,5).map(item=>item.path+': '+item.message).join('\n'):''),tone:result.failures?'error':'success'})
    }
  }
  const ignorePhotos=async(items:SimilarPhoto[]):Promise<void>=>{
    if(!photos||!items.length)return
    if(items.length>200){error(new Error(t('storage.ignoreLimit')));return}
    const result=await task('photos',()=>window.diskCollie?window.diskCollie.storagePhotoIgnore({generation:photos.generation,ids:items.map(photo=>photo.file.id)}):Promise.resolve(withoutPhotos(photos,items.map(photo=>photo.file.path))),true)
    if(result){setPhotos(result);setPhotoPair(null);setPhotoSelection(new Set());show({message:t('file.ignored'),tone:'success'})}
  }
  const revealDeep=async(id:string,path?:string):Promise<void>=>{try{if(window.diskCollie)await window.diskCollie.storageDeepReveal({id,path});else show({message:t('common.reveal'),tone:'info'})}catch(value){error(value)}}
  const revealLocal=async(file:LocalSpaceFile):Promise<void>=>{try{if(window.diskCollie)await window.diskCollie.storageLocalReveal(file.id);else show({message:file.path,tone:'info'})}catch(value){error(value)}}
  const selectLocal=(file:LocalSpaceFile,selected:boolean):void=>setLocalSelection(previous=>{const next=new Map(previous);if(selected)next.set(file.id,file);else next.delete(file.id);return next})
  const currentProgress=progress[tabScope[tab]]
  const empty=(title:string):React.JSX.Element=><div className="space-empty review-empty"><ShieldCheck size={27}/><p>{title}</p></div>
  const photoActions={selection:photoSelection,disabled:busy,onToggle:(id:number)=>toggle(setPhotoSelection,id),onTrash:(photo:SimilarPhoto)=>review('photos',[photo]),onIgnore:(photo:SimilarPhoto)=>void ignorePhotos([photo])}
  return <div className="space-workspace review-workspace">
    <header className="space-heading"><div><h1>{t('review.title')}</h1><p>{t('review.subtitle')}</p></div></header>
    <div className="review-tabs" role="tablist" aria-label={t('review.title')}>{(['pending','developer','local','photos'] as Tab[]).map(key=><button key={key} id={`review-tab-${key}`} role="tab" aria-controls={`review-panel-${key}`} aria-selected={tab===key} onClick={()=>{setTab(key);if(key==='pending')void refresh().catch(error)}}>{t(`review.${key}`)}{busyScopes.has(tabScope[key])&&<LoaderCircle size={12} className="spinner"/>}{key==='pending'&&pending.length>0&&<span>{pending.length}</span>}</button>)}</div>
    {busyScopes.has(tabScope[tab])&&!confirmation&&!preview&&!localFiles&&<div className="review-progress" role="status"><LoaderCircle size={17} className="spinner"/><span>{t(currentProgress?.phase==='queued'?'scan.queued':'common.working')} {currentProgress?.entries.toLocaleString(locale)}{currentProgress?.total!==undefined?' / '+currentProgress.total.toLocaleString(locale):''}</span>{!mutating&&<button className="space-button" onClick={()=>void cancel(tabScope[tab])}>{t('common.cancel')}</button>}</div>}
    <section role="tabpanel" id={`review-panel-${tab}`} aria-labelledby={`review-tab-${tab}`}>
    {tab==='pending'&&<>
      <p className="review-note">{t('review.pendingNote')}</p>
      {pending.length>0?<><div className="review-toolbar"><label><input type="checkbox" checked={pending.every((item)=>selection.has(item.id))} disabled={Boolean(busy)} onChange={(event)=>setSelection(event.target.checked?new Set(pending.map((item)=>item.id)):new Set())}/>{t('common.selectAll')}</label><span>{t('common.items',{count:pending.length})} · {bytes(pending.reduce((sum,item)=>sum+item.size,0))}</span></div><div className="review-list">{pending.map((item)=><div className="review-row" key={item.id}><input type="checkbox" aria-label={item.path} checked={selection.has(item.id)} disabled={Boolean(busy)} onChange={()=>toggle(setSelection,item.id)}/><div><strong>{item.path.split(/[/\\]/).pop()}</strong><code>{item.path}</code>{(item.applicationData||item.sensitiveFiles>0)&&<small>{t('review.sensitive')}</small>}</div><b>{bytes(item.size)}</b><button className="icon-button" disabled={Boolean(busy)} data-tooltip={t('review.removePending')} aria-label={`${t('review.removePending')} ${item.path}`} onClick={()=>void remove([item.id])}><X size={16}/></button></div>)}</div>{selected.length>0&&<div className="review-footer"><span>{t('common.selected',{count:selected.length})} · {bytes(selected.reduce((sum,item)=>sum+item.size,0))}</span><button className="space-button primary" disabled={Boolean(busy)} onClick={()=>review('pending')}>{t('review.reviewSelected')}</button></div>}</>:empty(t('review.pendingEmpty'))}
    </>}
    {tab==='developer'&&<>
      <div className="review-intro"><ShieldCheck size={21}/><div><strong>{t('review.developerProtected')}</strong><p>{t('review.developerNote')}</p></div><button className="space-button primary" disabled={Boolean(busy)} onClick={()=>void scanDeveloper()}><Search size={15}/>{t(developer?'common.rescan':'common.scan')}</button></div>
      {developer?<><p className="review-note">{t('deep.scanSummary',{size:bytes(developer.items.reduce((sum,item)=>sum+item.size,0)),count:sources.length})}{developer.errors>0&&' · '+t('deep.scanErrors',{count:developer.errors})}{developer.limited&&' · '+t('deep.scanLimited')}</p>{!developer.items.length&&empty(t('deep.noSources'))}{developer.items.map((item)=><details className="review-developer-item" key={item.id} open><summary><span><strong>{localizeText(language,item.name.zh,item.name.en)}</strong><small>{t(`deep.group.${item.group}`)} · {t(`deep.risk.${item.risk}`)}</small></span><b>{bytes(item.size)}</b></summary><p>{localizeText(language,item.description.zh,item.description.en)}</p>{item.runningApps.length>0&&<p className="review-warning">{t('deep.runningApps',{names:item.runningApps.join(', ')})}</p>}{item.sources.map((source)=><div className="review-row" key={source.id}><input type="checkbox" checked={developerSelection.has(source.id)} disabled={Boolean(busy)||source.status!=='ready'} aria-label={source.path} onChange={()=>toggle(setDeveloperSelection,source.id)}/><div><code>{source.path}</code><small>{t(`deep.status.${source.status}`)} · {t(`deep.method.${source.cleanupMethod||'delete'}`)} · {t('deep.files',{count:source.count})}</small></div><b>{bytes(source.size)}</b><button className="space-button" disabled={Boolean(busy)||!source.count} onClick={()=>void openPreview(source)}>{t('review.preview')}</button><button className="icon-button" data-tooltip={t('common.reveal')} aria-label={`${t('common.reveal')} ${source.path}`} onClick={()=>void revealDeep(source.id)}><FolderOpen size={16}/></button></div>)}</details>)}{chosenSources.length>0&&<div className="review-footer"><span>{t('common.selected',{count:chosenSources.length})} · {bytes(chosenSources.reduce((sum,item)=>sum+item.size,0))}</span><button className="space-button primary" disabled={Boolean(busy)} onClick={()=>review('developer')}>{t('review.reviewSelected')}</button></div>}</>:!busy&&empty(t('review.developerStart'))}
    </>}
    {tab==='local'&&<>
      <div className="review-intro"><ShieldCheck size={21}/><div><strong>{t('review.localTitle')}</strong><p>{t('review.localNote')}</p></div><button className="space-button primary" disabled={busy} onClick={()=>void scanLocal()}><Search size={15}/>{t(local?'common.rescan':'common.scan')}</button></div>
      {local?<><p className="review-note">{t('review.localSummary',{size:bytes(local.items.reduce((sum,item)=>sum+item.size,0)),errors:local.errors})}{local.limited&&' · '+t('review.limited')}</p><div className="review-tabs" role="group" aria-label={t('review.local')}><button className={localFilter==='all'?'is-active':''} onClick={()=>setLocalFilter('all')}>{t('category.all')}</button>{[...new Set(local.items.map(item=>item.application))].map(name=><button className={localFilter===name?'is-active':''} key={name} onClick={()=>setLocalFilter(name)}>{name}</button>)}</div><div className="review-list">{local.items.filter(item=>localFilter==='all'||item.application===localFilter).map(item=><div className="review-row" key={item.id}><FolderOpen size={18}/><div><strong>{item.application} · {t(`review.category.${item.category}`)}</strong><code>{item.path}</code><small>{t('deep.files',{count:item.count})} · {t(item.category==='cache'?'review.cacheReview':'review.userData')}{item.protectedCount>0&&' · '+t('review.protectedFiles',{count:item.protectedCount,size:bytes(item.protectedSize)})}</small></div><b>{bytes(item.size)}</b><button className="space-button" disabled={busy} onClick={()=>void openLocal(item.id)}>{t('review.viewFiles')}</button></div>)}</div>{!local.items.length&&empty(t('review.localEmpty'))}</>:!busy&&empty(t('review.localStart'))}
      {chosenLocal.length>0&&<div className="review-footer"><span>{t('common.selected',{count:chosenLocal.length})} · {bytes(chosenLocal.reduce((sum,file)=>sum+file.size,0))}</span><button className="space-button" disabled={busy} onClick={()=>setLocalSelection(new Map())}>{t('review.clearSelection')}</button><button className="space-button danger" disabled={busy} onClick={()=>review('local')}>{t('common.trash')}</button></div>}
    </>}
    {tab==='photos'&&<>
      <p className="review-note">{t('review.photosNote')}</p>
      <ScanLocationPicker value={location.id} extra={location.path?location:null} disabled={busy} onChange={location=>{setLocation(location);setPhotos(null);setPhotoSelection(new Set())}}/>
      <div className="review-toolbar"><label>{t('review.photoThreshold')}<select aria-label={t('review.photoThreshold')} disabled={busy} value={distance} onChange={event=>{setDistance(Number(event.target.value));setPhotos(null);setPhotoSelection(new Set())}}><option value={0}>{t('review.photoStrict')}</option><option value={4}>{t('review.photoBalanced')}</option><option value={8}>{t('review.photoBroad')}</option></select></label><button className="space-button primary" disabled={busy} onClick={()=>void scanPhotos()}><Image size={16}/>{t(photos?'common.rescan':'common.scan')}</button></div>
      {photos?<><p className="review-note">{t('review.photoSummary',{count:photos.examined,total:photos.total,groups:photos.groups.length})}{photos.skipped>0&&' · '+t('review.photoSkipped',{count:photos.skipped})}{photos.directoryErrors>0&&' · '+t('review.photoDirectoryErrors',{count:photos.directoryErrors})}<code>{photos.root}</code></p>{photos.remaining>0&&<div className="review-continue"><p>{t('review.photoRemaining',{count:photos.remaining})}</p><button className="space-button primary" disabled={busy} onClick={()=>void scanPhotos(true)}>{t('review.continuePhotos')}</button></div>}{!photos.groups.length&&empty(t('review.photoEmpty'))}{photos.groups.slice(0,groupLimit).map(group=><PhotoGroup key={group.id} photos={group.photos} generation={photos.generation} {...photoActions} onSelectOthers={()=>setPhotoSelection(previous=>{const next=new Set(previous);next.delete(group.photos[0].file.id);for(const photo of group.photos.slice(1))next.add(photo.file.id);return next})} onCompare={photo=>setPhotoPair([group.photos[0],photo])}/>)}{photos.groups.length>groupLimit&&<button className="space-button" onClick={()=>setGroupLimit(limit=>limit+20)}>{t('common.more')}</button>}</>:!busy&&empty(t('review.photoStart'))}
      {chosenPhotos.length>0&&<div className="review-footer"><span>{t('common.selected',{count:chosenPhotos.length})} · {bytes(chosenPhotos.reduce((sum,photo)=>sum+photo.file.allocated,0))}</span><div className="review-batch-actions"><button className="space-button" disabled={busy} onClick={()=>setPhotoSelection(new Set())}>{t('review.clearSelection')}</button><button className="space-button" disabled={busy} onClick={()=>void ignorePhotos(chosenPhotos)}><EyeOff size={15}/>{t('file.ignore')}</button><button className="space-button danger" disabled={busy} onClick={()=>review('photos')}><Trash2 size={15}/>{t('common.trash')}</button></div></div>}
    </>}
    </section>
    {confirmation&&<WorkspaceDialog title={t('review.reviewSelected')} dismiss={()=>{if(!mutating)setConfirmation(null)}}><p>{t('confirm.description',{count:confirmation.ids.length,size:bytes(confirmation.size)})}</p><p>{t(confirmation.kind==='developer'?'deep.confirmMethods':'confirm.trash')}</p>{confirmation.kind==='photos'&&<p>{t('review.photosHumanReview')}</p>}{confirmation.kind==='local'&&<><p>{t('review.localWarning')}</p><LocalAppStatus running={runningLocal?.filter(name=>chosenLocal.some(file=>file.application===name))??null} checking={checkingLocal} onCheck={()=>void checkLocalApps()}/></>}{confirmation.sensitiveFiles>0&&<p className="review-warning">{t('disk.directorySensitiveWarning')}</p>}{confirmation.applicationData&&<label className="review-ack"><input type="checkbox" checked={acknowledged} disabled={mutating} onChange={event=>setAcknowledged(event.target.checked)}/>{t(confirmation.kind==='local'?'review.localDataAck':'disk.applicationDataConfirm')}</label>}{confirmation.ids.length>confirmation.names.length&&<p>{t('review.confirmPreview',{count:confirmation.names.length,total:confirmation.ids.length})}</p>}<div className="space-dialog-files">{confirmation.names.map(name=><code key={name}>{name}</code>)}</div><footer><button className="space-button" disabled={mutating} onClick={()=>setConfirmation(null)}>{t('common.cancel')}</button><button className="space-button danger" disabled={mutating||confirmation.applicationData&&!acknowledged||confirmation.kind==='local'&&(checkingLocal||runningLocal===null||runningLocal.some(name=>chosenLocal.some(file=>file.application===name)))} onClick={()=>void execute()}>{mutating?<LoaderCircle size={16} className="spinner"/>:<Trash2 size={16}/>} {t('review.execute')}</button></footer></WorkspaceDialog>}
    {localFiles&&<LocalSpaceFilesDialog data={localFiles} group={localGroup} selection={localSelection} busy={busy} running={runningLocal?.filter(name=>name===localFiles.item.application)??null} checking={checkingLocal} onCheck={()=>void checkLocalApps()} onClose={()=>setLocalFiles(null)} onReview={()=>review('local')} onClear={()=>setLocalSelection(new Map())} onGroup={group=>void openLocal(localFiles.item.id,0,group)} onSelectGroup={(group,selected)=>void selectLocalGroup(group,selected)} onSelect={selectLocal} onSelectPage={(files,selected)=>setLocalSelection(previous=>{const next=new Map(previous);for(const file of files){if(selected)next.set(file.id,file);else next.delete(file.id)}return next})} onMore={()=>void openLocal(localFiles.item.id,localFiles.nextOffset!,localGroup)} onReveal={file=>void revealLocal(file)}/>}

    {preview&&<WorkspaceDialog title={t('review.preview')} dismiss={()=>setPreview(null)}><div className="review-preview-files">{preview.files.map((file)=><div key={file.id}><code>{file.path}</code><b>{bytes(file.size)}</b><button className="icon-button" data-tooltip={t('common.reveal')} aria-label={`${t('common.reveal')} ${file.path}`} onClick={()=>void revealDeep(preview.id,file.path)}><FolderOpen size={15}/></button></div>)}</div><p>{t('deep.previewCount',{shown:preview.files.length,total:preview.total})}</p>{preview.nextOffset!==null&&<button className="space-button" disabled={Boolean(busy)} onClick={()=>{const source=sources.find((source)=>source.id===preview.id);if(source)void openPreview(source,preview.nextOffset!)}}>{t('common.more')}</button>}<footer><button className="space-button" onClick={()=>setPreview(null)}>{t('common.close')}</button></footer></WorkspaceDialog>}
    {photoPair&&photos&&<WorkspaceDialog title={t('review.comparePhotos')} className="review-photo-dialog" dismiss={()=>setPhotoPair(null)}><p>{t('review.photosHumanReview')}</p><div className="review-photo-pair">{photoPair.map((photo,index)=><PhotoCard key={`${photo.file.id}:${index}`} photo={photo} generation={photos.generation} disabled={busy} onTrash={()=>review('photos',[photo])} onIgnore={()=>void ignorePhotos([photo])}/>)}</div><footer><button className="space-button" onClick={()=>setPhotoPair(null)}>{t('common.close')}</button></footer></WorkspaceDialog>}
  </div>
}

type PhotoActions={selection:Set<number>;disabled:boolean;onToggle:(id:number)=>void;onTrash:(photo:SimilarPhoto)=>void;onIgnore:(photo:SimilarPhoto)=>void}
function PhotoGroup({photos,generation,onCompare,onSelectOthers,...actions}:{photos:SimilarPhoto[];generation:number;onCompare:(photo:SimilarPhoto)=>void;onSelectOthers:()=>void}&PhotoActions):React.JSX.Element {
  const {t}=useI18n(),[limit,setLimit]=useState(4)
  const unselected=photos.filter(photo=>!actions.selection.has(photo.file.id)).length
  return <section className="review-photo-group"><header><h2>{photos[0].file.name}</h2><span>{t('common.items',{count:photos.length})}</span><button className="space-button" disabled={actions.disabled} onClick={onSelectOthers}>{t('review.selectOtherPhotos')}</button></header><div className="review-photo-grid">{photos.slice(0,limit).map((photo,index)=><PhotoCard key={photo.file.id} photo={photo} generation={generation} reference={index===0} selected={actions.selection.has(photo.file.id)} selectionDisabled={unselected===1&&!actions.selection.has(photo.file.id)} onToggle={()=>actions.onToggle(photo.file.id)} disabled={actions.disabled} onTrash={()=>actions.onTrash(photo)} onIgnore={()=>actions.onIgnore(photo)} onCompare={index===0?undefined:()=>onCompare(photo)}/>)}</div>{photos.length>limit&&<button className="space-button" onClick={()=>setLimit(limit=>limit+4)}>{t('common.more')}</button>}</section>
}
function PhotoCard({photo,generation,onCompare,reference,selected,selectionDisabled,onToggle,onTrash,onIgnore,disabled}:{photo:SimilarPhoto;generation:number;onCompare?:()=>void;reference?:boolean;selected?:boolean;selectionDisabled?:boolean;onToggle?:()=>void;onTrash?:()=>void;onIgnore?:()=>void;disabled?:boolean}):React.JSX.Element {
  const {t,locale}=useI18n(),{show}=useMessages(),ref=useRef<HTMLElement>(null)
  const [src,setSrc]=useState<string|null>(window.diskCollie?null:demoPhotoPreview),[failure,setFailure]=useState(false)
  useEffect(()=>{
    if(!window.diskCollie)return
    let mounted=true;setSrc(null);setFailure(false)
    const observer=new IntersectionObserver(entries=>{if(!entries.some(entry=>entry.isIntersecting))return;observer.disconnect();void window.diskCollie!.storagePhotoPreview({generation,id:photo.file.id}).then(src=>{if(mounted)setSrc(src)}).catch(()=>{if(mounted)setFailure(true)})})
    if(ref.current)observer.observe(ref.current)
    return()=>{mounted=false;observer.disconnect()}
  },[generation,photo.file.id])
  return <article className="review-photo" ref={ref}><div className="review-photo-image">{src?<img src={src} alt={photo.file.name}/>:failure?<span>{t('review.photoUnavailable')}</span>:<LoaderCircle className="spinner" size={20}/>}</div><div className="review-photo-name">{onToggle&&<input type="checkbox" aria-label={photo.file.path} checked={selected} disabled={disabled||selectionDisabled} onChange={onToggle}/>}<strong>{photo.file.name}</strong></div><code title={photo.file.path}>{photo.file.path}</code><small>{photo.width} × {photo.height} · {formatBytes(photo.file.size,locale)} · {reference?t('review.reference'):t('review.photoDistance',{count:photo.distance})}</small><footer>{onCompare&&<button className="space-button" onClick={onCompare}>{t('review.comparePhotos')}</button>}<div className="review-photo-actions"><button className="icon-button" data-tooltip={t('common.reveal')} aria-label={`${t('common.reveal')} ${photo.file.name}`} onClick={()=>{if(window.diskCollie)void window.diskCollie.storagePhotoReveal({generation,id:photo.file.id}).catch(error=>show({message:readableTaskError(error),tone:'error'}));else show({message:t('common.reveal'),tone:'info'})}}><FolderOpen size={16}/></button>{onIgnore&&<button className="icon-button" disabled={disabled} data-tooltip={t('file.ignore')} aria-label={`${t('file.ignore')} ${photo.file.name}`} onClick={onIgnore}><EyeOff size={16}/></button>}{onTrash&&<button className="icon-button" disabled={disabled} data-tooltip={t('common.trash')} aria-label={`${t('common.trash')} ${photo.file.name}`} onClick={onTrash}><Trash2 size={16}/></button>}</div></footer></article>
}
