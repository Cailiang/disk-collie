import path from 'node:path'
import {randomUUID} from 'node:crypto'
import {lstat,readdir,realpath} from './physical-fs'
import {isScanPathExcluded,scanPathMatcher} from '../shared/scan-exclusions'
import type {LocalSpaceItem,LocalSpaceScan,LocalSpaceFile,LocalSpaceFiles,LocalFileGroup} from '../shared/review-types'

const fileGroups:Record<Exclude<LocalFileGroup,'cache'>,RegExp>={
  images:/\.(jpe?g|png|heic|heif|webp|gif|bmp|tiff?|avif)$/i,
  videos:/\.(mp4|mov|m4v|avi|mkv|webm|wmv)$/i,
  audio:/\.(mp3|m4a|aac|wav|silk|ogg|flac|amr)$/i,
  documents:/\.(pdf|docx?|xlsx?|pptx?|txt|md|rtf|csv|odt|ods|odp)$/i,
  archives:/\.(zip|7z|rar|tar|gz|bz2|xz)$/i
}
/** Only recognizable attachments and temporary files are cleanup candidates. */
export function localFileGroup(location:string):LocalFileGroup|null{
  const parts=location.toLowerCase().split(/[/\\]/),name=parts.at(-1)||''
  if(/(?:^|\.)(?:db|sqlite|sqlite3|dat|bin|mdb|ldb|sst|json|plist|ini|toml|ya?ml|key|pem|p12|pfx)(?:[.\-]|$)/.test(name)||parts.some(part=>/^(config|configs|settings|preferences|auth|accounts|keychain|keychains|leveldb)$/.test(part)))return null
  for(const [group,pattern]of Object.entries(fileGroups))if(pattern.test(name))return group as LocalFileGroup
  if(/\.(cache|tmp|temp|log)$/.test(name)&&parts.some(part=>/^(cache|caches|code cache|gpucache|tmp|temp|logs?)$/.test(part)))return 'cache'
  return null
}
export function localSpaceCategory(location:string):LocalSpaceItem['category']{
  const parts=location.toLowerCase().split(/[/\\]/),name=parts.at(-1)||''
  if(/\.(db|sqlite|sqlite3)(?:[.\-]|$)/.test(name))return 'database'
  if(/\.(plist|ini|json|toml|yaml|yml|key|pem)$/.test(name)||parts.some(part=>/^(config|configs|settings|preferences|auth|accounts)$/.test(part)))return 'settings'
  if(parts.some(part=>/^(cache|caches|code cache|gpucache|tmp|temp|logs)$/.test(part)))return 'cache'
  const group=localFileGroup(location)
  if(group&&['images','videos','audio','documents','archives'].includes(group))return 'media'
  if(parts.some(part=>/^(database|databases|db|msg|message|messages)$/.test(part)))return 'database'
  return 'other'
}

export function localApplicationRoots(home:string,platform:NodeJS.Platform,env:NodeJS.ProcessEnv):Array<{application:string;path:string}>{
  const p=platform==='win32'?path.win32:path.posix
  const rows: Array<[string,string[]]>=platform==='darwin'?[
    ['WeChat',['Library/Containers/com.tencent.xinWeChat','Library/Containers/com.tencent.WeChat','Library/Application Support/WeChat']],
    ['QQ',['Library/Containers/com.tencent.qq','Library/Containers/com.tencent.miniqq','Library/Application Support/QQ']],
    ['Telegram',['Library/Group Containers/6N38VWS5BX.ru.keepcoder.Telegram','Library/Application Support/Telegram Desktop']],
    ['DingTalk',['Library/Application Support/DingTalk']],['Feishu',['Library/Application Support/Lark','Library/Application Support/Feishu']]
  ]:platform==='win32'?[
    ['WeChat',[p.join(env.APPDATA||p.join(home,'AppData/Roaming'),'Tencent/WeChat'),p.join(home,'Documents/WeChat Files'),p.join(home,'Documents/xwechat_files')]],
    ['QQ',[p.join(env.APPDATA||p.join(home,'AppData/Roaming'),'Tencent/QQ'),p.join(home,'Documents/Tencent Files')]],
    ['Telegram',[p.join(env.APPDATA||p.join(home,'AppData/Roaming'),'Telegram Desktop')]],
    ['DingTalk',[p.join(env.LOCALAPPDATA||p.join(home,'AppData/Local'),'DingTalk')]],['Feishu',[p.join(env.LOCALAPPDATA||p.join(home,'AppData/Local'),'Lark')]]
  ]:[['WeChat',['.config/wechat','.local/share/WeChat']],['QQ',['.config/QQ']],['Telegram',['.local/share/TelegramDesktop']],['Feishu',['.config/Lark']]]
  return rows.flatMap(([application,roots])=>roots.map((root)=>({application,path:p.isAbsolute(root)?root:p.join(home,root)})))
}

const applicationAliases:Record<string,string[]>={WeChat:['WeChat','Weixin','微信','wechat','weixin'],QQ:['QQ','qq'],Telegram:['Telegram','Telegram Desktop','telegram-desktop'],DingTalk:['DingTalk','钉钉'],Feishu:['Feishu','Lark','飞书']}
export function runningLocalApplications(files:Array<{application:string}>,running:(name:string)=>boolean):string[]{
  return [...new Set(files.map(file=>file.application))].filter(application=>(applicationAliases[application]||[application]).some(running))
}
export function assertLocalApplicationsClosed(files:LocalSpaceFile[],running:(name:string)=>boolean):void{
  if(runningLocalApplications(files,running).length)throw new Error('storage.localApplicationRunning')
}
interface RegisteredFile {file:LocalSpaceFile;dev:bigint;ino:bigint;size:bigint;modified:bigint;changed:bigint;links:bigint}
/** Only registered files under discovered app roots can be reviewed and moved to Trash. */
export class LocalApplicationSpace {
  private items=new Map<string,LocalSpaceItem>()
  private files=new Map<string,RegisteredFile>()
  clear():void{this.items.clear();this.files.clear()}
  list():LocalSpaceItem[]{return [...this.items.values()].map(item=>({...item})).sort((a,b)=>b.size-a.size)}
  file(id:string):LocalSpaceFile{const entry=this.files.get(id);if(!entry)throw new Error('storage.itemUnavailable');return {...entry.file}}
  select(id:string,group?:LocalFileGroup):LocalSpaceFile[]{
    this.get(id)
    return [...this.files.values()].map(entry=>entry.file).filter(file=>file.itemId===id&&(!group||file.group===group)).sort((a,b)=>b.size-a.size||a.path.localeCompare(b.path)).map(file=>({...file}))
  }
  page(id:string,offset=0,group?:LocalFileGroup):LocalSpaceFiles{
    const item=this.get(id),all=this.select(id),files=group?all.filter(file=>file.group===group):all
    const groups:LocalSpaceFiles['groups']=[]
    for(const file of all){let summary=groups.find(summary=>summary.kind===file.group);if(!summary){summary={kind:file.group,count:0,size:0};groups.push(summary)}summary.count++;summary.size+=file.size}
    return {item:{...item},files:files.slice(offset,offset+100),total:files.length,nextOffset:offset+100<files.length?offset+100:null,groups}
  }
  async validate(id:string,excluded:string[]):Promise<LocalSpaceFile>{
    const entry=this.files.get(id);if(!entry)throw new Error('storage.itemUnavailable')
    const file=entry.file
    if(!localFileGroup(path.relative(this.get(file.itemId).path,file.path)))throw new Error('storage.localProtected')
    if(isScanPathExcluded(file.path,excluded))throw new Error('storage.excludedPath')
    if(await realpath(file.path)!==file.path)throw new Error('storage.changed')
    const stat=await lstat(file.path,{bigint:true})
    if(!stat.isFile()||stat.isSymbolicLink()||stat.dev!==entry.dev||stat.ino!==entry.ino||stat.size!==entry.size||stat.mtimeNs!==entry.modified||stat.ctimeNs!==entry.changed||stat.nlink!==entry.links)throw new Error('storage.changed')
    return {...file}
  }
  async prepare(ids:string[],acknowledged:boolean,running:(name:string)=>boolean,excluded:string[]):Promise<LocalSpaceFile[]>{
    const files=[...new Set(ids)].map(id=>this.file(id))
    if(!files.length)throw new Error('storage.itemUnavailable')
    if(files.some(file=>file.category!=='cache')&&!acknowledged)throw new Error('storage.localDataAcknowledgement')
    assertLocalApplicationsClosed(files,running)
    for(const file of files)await this.validate(file.id,excluded)
    return files
  }
  forget(paths:string[]):void{
    const removed=scanPathMatcher(paths)
    for(const [id,entry] of this.files)if(removed(entry.file.path)){
      this.files.delete(id);const item=this.items.get(entry.file.itemId)
      if(item){item.size=Math.max(0,item.size-entry.file.size);if(--item.count===0)this.items.delete(item.id)}
    }
  }
  get(id:string):LocalSpaceItem{const item=this.items.get(id);if(!item)throw new Error('storage.itemUnavailable');return item}
  async scan(roots:Array<{application:string;path:string}>,excluded:string[],signal?:AbortSignal):Promise<LocalSpaceScan>{
    this.clear()
    const started=Date.now(),items=new Map<string,LocalSpaceItem>(),files=new Map<string,RegisteredFile>();let entries=0,errors=0,limited=false
    const stop=():boolean=>Boolean(signal?.aborted||entries>=100000||Date.now()-started>20000)
    for(const root of roots){
      if(stop()){limited=true;break}
      if(isScanPathExcluded(root.path,excluded))continue
      try{
        if(await realpath(root.path)!==root.path)continue
        const rootStat=await lstat(root.path,{bigint:true});if(!rootStat.isDirectory()||rootStat.isSymbolicLink())continue
        const pending=[root.path],seen=new Set<string>(),categories=new Map<LocalSpaceItem['category'],LocalSpaceItem>()
        while(pending.length){
          if(stop()){limited=true;break}
          const current=pending.pop()!
          // Recheck ancestors against redirects before walking; reads never follow symlinks.
          if(await realpath(current)!==current){errors++;continue}
          let children:import('node:fs').Dirent[]
          try{children=await readdir(current,{withFileTypes:true})}catch{errors++;continue}
          for(const child of children){
            if(stop()){limited=true;break}
            entries++;const target=path.join(current,child.name)
            if(child.isSymbolicLink()||isScanPathExcluded(target,excluded))continue
            try{
              // Windows file IDs can exceed Number.MAX_SAFE_INTEGER. Preserve
              // their full width for deduplication and cleanup revalidation.
              const stat=await lstat(target,{bigint:true});if(stat.isSymbolicLink()||stat.dev!==rootStat.dev)continue
              const identity=stat.dev+':'+stat.ino;if(seen.has(identity))continue;seen.add(identity)
              if(stat.isDirectory())pending.push(target)
              else if(stat.isFile()){
                const category=localSpaceCategory(path.relative(root.path,target))
                let item=categories.get(category)
                if(!item){item={id:randomUUID(),application:root.application,path:root.path,category,size:0,errors:0,count:0,protectedCount:0,protectedSize:0};categories.set(category,item);items.set(item.id,item)}
                const size=typeof stat.blocks==='bigint'&&stat.blocks>=0n?Number(stat.blocks)*512:Number(stat.size)
                item.size+=size;item.count++
                const group=localFileGroup(path.relative(root.path,target))
                if(!group){item.protectedCount++;item.protectedSize+=size;continue}
                const file:LocalSpaceFile={id:randomUUID(),itemId:item.id,application:item.application,category,group,path:target,size,modified:Number(stat.mtimeNs)/1e6}
                files.set(file.id,{file,dev:stat.dev,ino:stat.ino,size:stat.size,modified:stat.mtimeNs,changed:stat.ctimeNs,links:stat.nlink})
              }
            }catch{errors++}
          }
          await new Promise<void>((resolve)=>setImmediate(resolve))
        }
      }catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')errors++}
    }
    if(signal?.aborted)throw new Error('storage.reviewCancelled')
    this.items=items;this.files=files
    return {items:[...items.values()].sort((a,b)=>b.size-a.size),elapsedMs:Date.now()-started,limited,errors}
  }
}
