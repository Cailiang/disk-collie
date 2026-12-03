import path from 'node:path'
import {randomUUID} from 'node:crypto'
import {lstat,readdir,realpath} from './physical-fs'
import {isScanPathExcluded} from '../shared/scan-exclusions'
import type {LocalSpaceItem,LocalSpaceScan,LocalSpaceFile,LocalSpaceFiles} from '../shared/review-types'

export function localSpaceCategory(location:string):LocalSpaceItem['category']{
  const parts=location.toLowerCase().split(/[/\\]/),name=parts.at(-1)||''
  if(/\.(db|sqlite|sqlite3)(-wal|-shm|-journal)?$/.test(name)||parts.some((part)=>/^(database|databases|db|msg|message|messages)$/.test(part)))return 'database'
  if(/\.(plist|ini|json|toml|yaml|yml|key|pem)$/.test(name)||parts.some((part)=>/^(config|configs|settings|preferences|auth|accounts)$/.test(part)))return 'settings'
  if(parts.some((part)=>/^(cache|caches|code cache|gpucache|tmp|temp|logs)$/.test(part)))return 'cache'
  if(/\.(jpe?g|png|heic|webp|gif|mp4|mov|m4v|avi|mp3|m4a|aac|wav|silk)$/.test(name)||parts.some((part)=>/^(image|images|video|videos|audio|files|filestorage|attachments|media)$/.test(part)))return 'media'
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
export function assertLocalApplicationsClosed(files:LocalSpaceFile[],running:(name:string)=>boolean):void{
  for(const application of new Set(files.map(file=>file.application)))if((applicationAliases[application]||[application]).some(running))throw new Error('storage.localApplicationRunning')
}
interface RegisteredFile {file:LocalSpaceFile;dev:number;ino:number;size:number;modified:number;changed:number;links:number}
/** Only registered files under discovered app roots can be reviewed and moved to Trash. */
export class LocalApplicationSpace {
  private items=new Map<string,LocalSpaceItem>()
  private files=new Map<string,RegisteredFile>()
  clear():void{this.items.clear();this.files.clear()}
  list():LocalSpaceItem[]{return [...this.items.values()].map(item=>({...item})).sort((a,b)=>b.size-a.size)}
  file(id:string):LocalSpaceFile{const entry=this.files.get(id);if(!entry)throw new Error('storage.itemUnavailable');return {...entry.file}}
  page(id:string,offset=0):LocalSpaceFiles{
    const item=this.get(id),files=[...this.files.values()].map(entry=>entry.file).filter(file=>file.itemId===id).sort((a,b)=>b.size-a.size||a.path.localeCompare(b.path))
    return {item:{...item},files:files.slice(offset,offset+100).map(file=>({...file})),total:files.length,nextOffset:offset+100<files.length?offset+100:null}
  }
  async validate(id:string,excluded:string[]):Promise<LocalSpaceFile>{
    const entry=this.files.get(id);if(!entry)throw new Error('storage.itemUnavailable')
    const file=entry.file
    if(isScanPathExcluded(file.path,excluded))throw new Error('storage.excludedPath')
    if(await realpath(file.path)!==file.path)throw new Error('storage.changed')
    const stat=await lstat(file.path)
    if(!stat.isFile()||stat.isSymbolicLink()||stat.dev!==entry.dev||stat.ino!==entry.ino||stat.size!==entry.size||stat.mtimeMs!==entry.modified||stat.ctimeMs!==entry.changed||stat.nlink!==entry.links)throw new Error('storage.changed')
    return {...file}
  }
  async prepare(ids:string[],acknowledged:boolean,running:(name:string)=>boolean,excluded:string[]):Promise<LocalSpaceFile[]>{
    const files=[...new Set(ids)].map(id=>this.file(id))
    if(!files.length)throw new Error('storage.itemUnavailable')
    if(files.some(file=>file.category!=='cache')&&!acknowledged)throw new Error('storage.localDataAcknowledgement')
    assertLocalApplicationsClosed(files,running)
    // SQLite sidecars belong to the same database; require the complete family if any are present.
    const selected=new Set(files.map(file=>file.path))
    for(const file of files.filter(file=>file.category==='database')){
      const base=file.path.replace(/-(wal|shm|journal)$/,'')
      for(const member of [base,base+'-wal',base+'-shm',base+'-journal']){
        try{await lstat(member);if(!selected.has(member))throw new Error('storage.localDatabaseFamily')}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error}
      }
    }
    for(const file of files)await this.validate(file.id,excluded)
    return files
  }
  forget(paths:string[]):void{
    for(const [id,entry] of this.files)if(isScanPathExcluded(entry.file.path,paths)){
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
        const rootStat=await lstat(root.path);if(!rootStat.isDirectory()||rootStat.isSymbolicLink())continue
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
              const stat=await lstat(target);if(stat.isSymbolicLink()||stat.dev!==rootStat.dev)continue
              const identity=stat.dev+':'+stat.ino;if(seen.has(identity))continue;seen.add(identity)
              if(stat.isDirectory())pending.push(target)
              else if(stat.isFile()){
                const category=localSpaceCategory(path.relative(root.path,target))
                let item=categories.get(category)
                if(!item){item={id:randomUUID(),application:root.application,path:root.path,category,size:0,errors:0,count:0};categories.set(category,item);items.set(item.id,item)}
                const size=Number.isFinite(stat.blocks)?stat.blocks*512:stat.size
                item.size+=size;item.count++
                const file:LocalSpaceFile={id:randomUUID(),itemId:item.id,application:item.application,category,path:target,size,modified:stat.mtimeMs}
                files.set(file.id,{file,dev:stat.dev,ino:stat.ino,size:stat.size,modified:stat.mtimeMs,changed:stat.ctimeMs,links:stat.nlink})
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
