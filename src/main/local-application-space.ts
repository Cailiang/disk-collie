import path from 'node:path'
import {randomUUID} from 'node:crypto'
import {lstat,readdir,realpath} from './physical-fs'
import {isScanPathExcluded} from '../shared/scan-exclusions'
import type {LocalSpaceItem,LocalSpaceScan} from '../shared/review-types'

export function localSpaceCategory(location:string):LocalSpaceItem['category']{
  const parts=location.toLowerCase().split(/[/\\]/),name=parts.at(-1)||''
  if(/\.(db|sqlite|sqlite3)(-wal|-shm)?$/.test(name)||parts.some((part)=>/^(database|databases|db|msg|message|messages)$/.test(part)))return 'database'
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

/** Read-only inventory. Classification is informational, never cleanup authority. */
export class LocalApplicationSpace {
  private items=new Map<string,LocalSpaceItem>()
  clear():void{this.items.clear()}
  get(id:string):LocalSpaceItem{const item=this.items.get(id);if(!item)throw new Error('storage.itemUnavailable');return item}
  async scan(roots:Array<{application:string;path:string}>,excluded:string[],signal?:AbortSignal):Promise<LocalSpaceScan>{
    const started=Date.now(),items=new Map<string,LocalSpaceItem>();let entries=0,errors=0,limited=false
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
                if(!item){item={id:randomUUID(),application:root.application,path:root.path,category,size:0,errors:0};categories.set(category,item);items.set(item.id,item)}
                item.size+=Number.isFinite(stat.blocks)?stat.blocks*512:stat.size
              }
            }catch{errors++}
          }
          await new Promise<void>((resolve)=>setImmediate(resolve))
        }
      }catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')errors++}
    }
    if(signal?.aborted)throw new Error('storage.reviewCancelled')
    this.items=items
    return {items:[...items.values()].sort((a,b)=>b.size-a.size),elapsedMs:Date.now()-started,limited,errors}
  }
}
