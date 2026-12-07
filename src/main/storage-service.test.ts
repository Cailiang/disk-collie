import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
import {mkdtemp,mkdir,readFile,rm,writeFile,symlink,lstat} from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import type {StorageEntry,StorageIndex} from '../shared/storage-types'
import {isScanPathExcluded} from '../shared/scan-exclusions'
const state=vi.hoisted(()=>({shutdown:[] as Array<()=>void>,profile:'',root:'',fail:'',scanGate:null as Promise<void>|null,hashGate:null as Promise<void>|null,scanStarted:null as (()=>void)|null,hashStarted:null as (()=>void)|null,processCommands:[] as string[],engines:[] as any[],progress:[] as any[],hashes:new Map<number,string>(),handlers:new Map<string,(event:unknown,input?:unknown)=>any>()}))
vi.mock('electron',()=>({
  app:{getPath:()=>state.profile,on:(name:string,listener:()=>void)=>{if(name==='before-quit')state.shutdown.push(listener)}},
  BrowserWindow:{getAllWindows:()=>[{webContents:{send:(_channel:string,p:unknown)=>state.progress.push(p)}}]},
  ipcMain:{handle:(name:string,fn:any)=>state.handlers.set(name,fn)},
  shell:{trashItem:vi.fn(async(location:string)=>{if(location===state.fail)throw new Error('Fixture failure');if(location.endsWith('.app'))await rm(location,{recursive:true})}),showItemInFolder:vi.fn()}
}))
vi.mock('./native-engine',()=>({NativeEngine:class {
  index:StorageIndex|null=null
  entries:StorageEntry[]=[]
  stopped=false
  constructor(){state.engines.push(this)}
  async request(command:string,args:any={}) {
    if(command==='scan'){
      this.entries=['a.mov','b.mov','c.mov'].map((name,id)=>({id:id+1,parent:0,name,path:path.join(state.root,name),directory:false,size:2048,allocated:2048,modified:0,identity:String(id),links:1})).filter(entry=>!isScanPathExcluded(entry.path,args.excludePaths||[]))
      this.index={generation:1,root:{id:0,parent:null,name:'fixture',path:state.root,directory:true,size:6144,allocated:6144,modified:0,identity:'root',links:1},entries:4,errors:0,skipped:0,limited:false,elapsedMs:1,mode:args.mode}
      state.scanStarted?.()
      if(state.scanGate)await state.scanGate
      return this.index
    }
    if(command==='duplicates'){const groups=[{id:'hash-a',files:this.entries.slice(0,2),reclaimable:2048}];state.hashStarted?.();if(state.hashGate)await state.hashGate;return {groups,elapsedMs:1}}
    if(command==='hash')return {hash:state.hashes.get(args.id)||'hash-a'}
    if(command==='entry')return this.entries.find((e)=>e.id===args.id)
    if(command==='children')return {parent:this.index!.root,items:this.entries}
    if(command==='forget'){this.entries=this.entries.filter((e)=>!isScanPathExcluded(e.path,args.paths));return this.index}
    if(command==='system')return {processes:[],processCommands:state.processCommands,processNames:[]}
    if(command==='measure')return args.paths.map((path:string)=>({path,size:2048,errors:0}))
    if(command==='large')return {count:this.entries.length,items:this.entries}
    throw new Error(`Unexpected fixture command ${command}`)
  }
  stop(){this.stopped=true}
}}))
import {StorageService} from './storage-service'
import {StorageLedger} from './storage-ledger'
import {PrivacyService} from './privacy-service'
import {PrivacyCleanupError,type PrivacyResource} from './privacy-resource'
const call=(name:string,input?:unknown)=>state.handlers.get(`diskcollie:storage:${name}`)!(null,input)
describe('storage scan sessions and partial cleanup',()=>{
  let fixture:string
  beforeEach(async()=>{
    fixture=await mkdtemp(path.join(os.homedir(),'diskcollie-service-test-'))
    state.root=path.join(fixture,'files');state.profile=path.join(fixture,'profile')
    await mkdir(state.root);for(const name of ['a.mov','b.mov','c.mov'])await writeFile(path.join(state.root,name),Buffer.alloc(2048))
    state.fail='';state.processCommands=[];state.scanGate=null;state.hashGate=null;state.scanStarted=null;state.hashStarted=null;state.hashes.clear();state.engines=[];state.progress=[];state.handlers.clear()
    vi.stubEnv('DISKCOLLIE_TEST_RUN','1');vi.stubEnv('DISKCOLLIE_TEST_STORAGE_ROOT',state.root)
  })
  afterEach(async()=>{for(const shutdown of state.shutdown.splice(0))shutdown();vi.unstubAllEnvs();await rm(fixture,{recursive:true,force:true})})
  it('ignores a registered file persistently without rescanning, dropping other IDs or touching disk',async()=>{
    let ignored:string[]=[]
    const service=new StorageService(()=>'en-US',()=>ignored,(location)=>{ignored=[...new Set([...ignored,location])]})
    await service.init();service.register()
    const first=await service.scan({mode:'large'}),second=await service.scan({mode:'duplicates'})
    await call('duplicates',second!.generation)
    const target={type:'entry',generation:first!.generation,id:1}
    const properties=await call('properties',target)
    expect(properties).toMatchObject({name:'a.mov',path:path.join(state.root,'a.mov'),directory:false,size:2048})
    expect(Date.parse(properties.createdAt)).toBeGreaterThan(0);expect(Date.parse(properties.modifiedAt)).toBeGreaterThan(0)
    await expect(call('ignore',{...target,id:999,path:'/unregistered'})).rejects.toThrow()
    expect(ignored).toEqual([])
    await expect(call('ignore',{...target,id:0})).rejects.toThrow()
    const result=await call('ignore',target)
    expect(result).toEqual({path:path.join(state.root,'a.mov')});expect(ignored).toEqual([result.path])
    for(const generation of [first!.generation,second!.generation])expect((await call('large',{generation,minimum:1,search:'',offset:0})).items.map((entry:StorageEntry)=>entry.id)).toEqual([2,3])
    expect((await call('duplicates',second!.generation)).groups).toHaveLength(1)
    expect((service as any).sessions.get('large').engine.stopped).toBe(false)
    expect(await readFile(result.path)).toHaveLength(2048);expect((await call('state')).history).toEqual([])
    // A new service reads the same durable settings; scanning receives that scope.
    const restored=new StorageService(()=>'en-US',()=>ignored)
    expect(restored.getScanExclusions()).toEqual(ignored)
    await expect(call('properties',{...target,id:1})).rejects.toThrow()
    restored.register();const restarted=await restored.scan({mode:'large'})
    expect((await call('large',{generation:restarted!.generation,minimum:1,search:'',offset:0})).items.map((entry:StorageEntry)=>entry.id)).toEqual([2,3])
  })
  it('reconciles ignored paths while another scan or duplicate hash is still running',async()=>{
    let ignored:string[]=[]
    const service=new StorageService(()=>'en-US',()=>ignored,(location)=>{ignored.push(location)})
    await service.init();service.register()
    const first=await service.scan({mode:'large'})
    let releaseScan!:()=>void;state.scanGate=new Promise<void>((resolve)=>{releaseScan=resolve})
    const scanStarted=new Promise<void>(resolve=>{state.scanStarted=resolve})
    const scanning=service.scan({mode:'duplicates'});await scanStarted
    try{await call('ignore',{type:'entry',generation:first!.generation,id:1})}finally{releaseScan();state.scanGate=null}
    const second=await scanning
    expect((await call('large',{generation:second!.generation,minimum:1,search:'',offset:0})).items.map((entry:StorageEntry)=>entry.id)).toEqual([2,3])
    let releaseHash!:()=>void;state.hashGate=new Promise<void>((resolve)=>{releaseHash=resolve})
    const hashStarted=new Promise<void>(resolve=>{state.hashStarted=resolve})
    const hashing=call('duplicates',second!.generation);await hashStarted
    try{await call('ignore',{type:'entry',generation:first!.generation,id:2})}finally{releaseHash();state.hashGate=null}
    expect((await hashing).groups).toEqual([])
    expect((await call('state')).history).toEqual([])
  })
  it('ignores a chosen ancestor across retained indexes, rejects roots and forged paths, and keeps files intact',async()=>{
    const ignored:string[]=[],service=new StorageService(()=>'en-US',()=>ignored,location=>{ignored.push(location)})
    await service.init();service.register()
    const first=await service.scan({mode:'large'}),second=await service.scan({mode:'duplicates'})
    const folder=path.join(state.root,'work'),nested=path.join(folder,'标书')
    await mkdir(nested,{recursive:true})
    for(const engine of state.engines)for(const entry of engine.entries)if(entry.id!==3)entry.path=path.join(entry.id===1?nested:folder,entry.name)
    await writeFile(path.join(nested,'a.mov'),'original');await writeFile(path.join(folder,'b.mov'),'sibling')
    const target={type:'entry',generation:first!.generation,id:1,ancestorLevels:2}
    for(const ancestorLevels of [-1,1.5,257])await expect(call('ignore',{...target,ancestorLevels})).rejects.toThrow()
    await expect(call('ignore',{...target,path:'/unregistered'})).rejects.toThrow()
    await expect(call('ignore',{...target,ancestorLevels:3})).rejects.toThrow('The entire scan root cannot be ignored.')
    await expect(call('ignore',{...target,generation:99999})).rejects.toThrow()
    expect(ignored).toEqual([])
    expect(await call('ignore',target)).toEqual({path:folder})
    expect(ignored).toEqual([folder])
    for(const generation of [first!.generation,second!.generation])expect((await call('large',{generation,minimum:1,search:'',offset:0})).items.map((entry:StorageEntry)=>entry.id)).toEqual([3])
    expect(state.progress).toContainEqual({path:folder})
    expect(await readFile(path.join(nested,'a.mov'),'utf8')).toBe('original');expect(await readFile(path.join(folder,'b.mov'),'utf8')).toBe('sibling')
    expect((await call('state')).history).toEqual([])
  })
  it('retains independent generations, removes only successful files from every session, and journals progress',async()=>{
    const service=new StorageService();await service.init();service.register()
    const first=await service.scan({mode:'large'}),second=await service.scan({mode:'duplicates'})
    expect(first!.generation).not.toBe(second!.generation)
    expect((await call('large',{generation:first!.generation,minimum:1,search:'',offset:0})).count).toBe(3)
    state.fail=path.join(state.root,'b.mov')
    const result=await service.trash({generation:first!.generation,ids:[1,2],kind:'large'})
    expect(result).toMatchObject({items:1,failures:1,bytes:2048,locations:[path.join(state.root,'a.mov')]})
    for(const generation of [first!.generation,second!.generation]) {
      const remaining=await call('large',{generation,minimum:1,search:'',offset:0})
      expect(remaining.items.map((e:StorageEntry)=>e.name)).toEqual(['b.mov','c.mov'])
    }
    expect(state.progress.filter((p)=>p.phase==='cleaning').map((p)=>p.entries)).toEqual([0,1,1,2])
    const ledger=new StorageLedger(state.profile);expect(ledger.list()[0]).toEqual(result);ledger.close()
    const restored=new StorageService();await restored.init();restored.register()
    expect((await call('state')).history[0]).toEqual(result)
  })
  it('cleans logical privacy records without removing a surviving source database from file indexes',async()=>{
    const service=new StorageService();await service.init();service.register()
    const index=await service.scan({mode:'large'}),target=path.join(state.root,'b.mov')
    const resource:PrivacyResource={key:'history-fixture',kind:'history',category:'browser-activity',source:{key:'fixture',name:'Fixture',bundleIds:[],iconPaths:[]},paths:[target],risk:'recent',supportsRange:true,scan:async()=>({count:7,size:2048,capability:'ready',preview:async()=>[],validate:async()=>undefined,clean:async()=>({count:7,size:0,changed:true,removedPaths:[]})})}
    ;(service as any).privacyService=new PrivacyService(async()=>[resource])
    const [item]=await service.scanPrivacy('all'),result=await service.cleanPrivacy({ids:[item.id],skipRunning:false})
    expect(result).toMatchObject({kind:'privacy',items:1,traces:7,bytes:0,failures:0,locations:[target],removedPaths:[],privacyIds:[item.id]})
    expect((await call('large',{generation:index!.generation,minimum:1,search:'',offset:0})).count).toBe(3)
    expect(await readFile(target)).toHaveLength(2048)
    const ledger=new StorageLedger(state.profile);expect(ledger.list()[0]).toEqual(result);ledger.close()
  })
  it('journals confirmed partial privacy removals and reconciles only those paths',async()=>{
    const service=new StorageService();await service.init();service.register()
    const index=await service.scan({mode:'large'}),target=path.join(state.root,'a.mov'),id=crypto.randomUUID()
    const result=await (service as any).activity('privacy',[{path:state.root,size:6144,privacyId:id,run:async()=>{await rm(target);throw new PrivacyCleanupError({count:1,size:2048,changed:true,removedPaths:[target]},new Error('privacy.sourceChanged'))}}])
    expect(result).toMatchObject({items:1,failures:1,traces:1,bytes:2048,locations:[state.root],removedPaths:[target],privacyIds:[id]})
    expect(result.errors[0].message).toContain('发生了变化')
    expect((await call('large',{generation:index!.generation,minimum:1,search:'',offset:0})).items.map((entry:StorageEntry)=>entry.name)).toEqual(['b.mov','c.mov'])
    expect(state.progress.filter((value)=>value.phase==='cleaning').map((value)=>value.entries)).toEqual([0,1])
    const ledger=new StorageLedger(state.profile);expect(ledger.list()[0]).toEqual(result);ledger.close()
  })
  it('persists skipped deep-clean sources even when no mutation jobs remain',async()=>{
    const service=new StorageService();await service.init();service.register()
    vi.spyOn(service as any,'deepProcesses').mockResolvedValue(()=>false)
    vi.spyOn((service as any).deepCleanService,'prepare').mockResolvedValue({entries:[],skipped:2})
    const result=await service.cleanDeep({ids:[crypto.randomUUID()],skipRunning:true})
    expect(result).toMatchObject({kind:'cleanup',items:0,bytes:0,failures:0,skipped:2,deepCleanIds:[],removedPaths:[],locations:[]})
    const ledger=new StorageLedger(state.profile);expect(ledger.list()[0]).toEqual(result);ledger.close()
  })
  it('rescanning one purpose expires only that purpose',async()=>{
    const service=new StorageService();service.register()
    const large=await service.scan({mode:'large'}),duplicates=await service.scan({mode:'duplicates'})
    await service.scan({mode:'large'})
    await expect(call('large',{generation:large!.generation,minimum:1,search:'',offset:0})).rejects.toThrow(/scan has changed/)
    expect((await call('large',{generation:duplicates!.generation,minimum:1,search:'',offset:0})).count).toBe(3)
    expect(state.engines.filter((engine)=>engine.index)[0].stopped).toBe(true)
    expect(state.engines.filter((engine)=>engine.index)[1].stopped).toBe(false)
  })
  it('trashes a file from analysis, reconciles other scans, and rejects directories or a mismatched purpose',async()=>{
    const service=new StorageService(()=> 'en-US');service.register()
    const analysis=await service.scan({mode:'analysis'}),large=await service.scan({mode:'large'})
    await expect(service.trash({generation:analysis!.generation,ids:[1],kind:'duplicates'})).rejects.toThrow('another scan')
    const engine=state.engines.find((engine)=>engine.index?.mode==='analysis')
    engine.entries.push({...engine.entries[0],id:4,directory:true})
    await expect(service.trash({generation:analysis!.generation,ids:[4],kind:'analysis'})).rejects.toThrow('protected')
    const result=await service.trash({generation:analysis!.generation,ids:[1],kind:'analysis'})
    expect(result).toMatchObject({kind:'analysis',items:1,bytes:2048,failures:0})
    expect((await call('large',{generation:large!.generation,minimum:1,search:'',offset:0})).count).toBe(2)
  })
  it('marks system files read-only during analysis and rejects removal with a localized explanation',async()=>{
    const service=new StorageService();service.register();const index=await service.scan({mode:'analysis'}),engine=state.engines.find((engine)=>engine.index)
    engine.entries.push({...engine.entries[0],id:4,path:'/private/var/db/fixture',name:'fixture'})
    const result=await call('children',{generation:index!.generation,id:0})
    expect(result.items.find((entry:StorageEntry)=>entry.id===4).trashable).toBe(false)
    expect(result.items.find((entry:StorageEntry)=>entry.id===1).trashable).toBe(true)
    await expect(service.trash({generation:index!.generation,ids:[4],kind:'analysis'})).rejects.toThrow('受保护')
    expect((await call('state')).history).toEqual([])
  })
  it('waits for a file scan before privacy cleanup and reconciles the completed index',async()=>{
    const service=new StorageService();service.register();let release!:()=>void
    state.scanGate=new Promise<void>((resolve)=>{release=resolve})
    const target=path.join(state.root,'b.mov'),stat=await lstat(target),id=crypto.randomUUID()
    ;(service as any).rules.set(id,{item:{id,path:target,paths:[target],size:2048,category:'privacy',nameKey:'recent',effectKey:'recent'},snapshots:[{path:target,dev:stat.dev,ino:stat.ino,modified:stat.mtimeMs,size:stat.size,directory:false}]})
    const scanning=service.scan({mode:'large'})
    let cleaning:ReturnType<StorageService['clean']>|undefined
    try{
      await vi.waitFor(()=>expect(state.engines.some((engine)=>engine.index)).toBe(true))
      cleaning=service.clean([id])
      await vi.waitFor(()=>expect(state.progress.some(value=>value.scope==='privacy'&&value.phase==='queued')).toBe(true))
      expect(await readFile(target)).toHaveLength(2048)
      expect((service as any).activeEngines.has('large')).toBe(true)
    }finally{state.scanGate=null;release()}
    const index=await scanning
    expect((await cleaning)!.items).toBe(1)
    await expect(lstat(target)).rejects.toMatchObject({code:'ENOENT'})
    expect((await call('large',{generation:index!.generation,minimum:1,search:'',offset:0})).items.map((entry:StorageEntry)=>entry.name)).toEqual(['a.mov','c.mov'])
  })
  it('waits for duplicate hashing before cleanup and invalidates the removed copy',async()=>{
    const service=new StorageService();service.register();const index=await service.scan({mode:'duplicates'});let release!:()=>void
    state.hashGate=new Promise<void>((resolve)=>{release=resolve})
    const target=path.join(state.root,'b.mov'),stat=await lstat(target),id=crypto.randomUUID()
    ;(service as any).rules.set(id,{item:{id,path:target,paths:[target],size:2048,category:'privacy',nameKey:'recent',effectKey:'recent'},snapshots:[{path:target,dev:stat.dev,ino:stat.ino,modified:stat.mtimeMs,size:stat.size,directory:false}]})
    const hashing=call('duplicates',{generation:index!.generation,minimum:10*1024**2})
    let cleaning:ReturnType<StorageService['clean']>|undefined
    try{
      await vi.waitFor(()=>expect((service as any).activeEngines.has('duplicates')).toBe(true))
      cleaning=service.clean([id])
      await vi.waitFor(()=>expect(state.progress.some(value=>value.scope==='privacy'&&value.phase==='queued')).toBe(true))
      expect(await readFile(target)).toHaveLength(2048)
    }finally{state.hashGate=null;release()}
    expect((await hashing).groups).toHaveLength(1)
    expect((await cleaning)!.items).toBe(1)
    await expect(lstat(target)).rejects.toMatchObject({code:'ENOENT'})
    expect((await call('duplicates',{generation:index!.generation,minimum:10*1024**2})).groups[0].files.every((entry:StorageEntry)=>entry.path!==target)).toBe(true)
  })
  it('preflights all duplicate groups before a batch and keeps each survivor',async()=>{
    const service=new StorageService();service.register();const index=await service.scan({mode:'duplicates'})
    const engine=state.engines.find((engine)=>engine.index),extra={...engine.entries[2],id:4,name:'d.mov',path:path.join(state.root,'d.mov')}
    await writeFile(extra.path,Buffer.alloc(2048));engine.entries.push(extra)
    const session=(service as any).sessions.get('duplicates')
    session.groups=new Map([['hash-a',{id:'hash-a',files:engine.entries.slice(0,2),reclaimable:2048}],['hash-b',{id:'hash-b',files:engine.entries.slice(2),reclaimable:2048}]])
    state.hashes.set(3,'hash-b');state.hashes.set(4,'changed')
    await expect(service.trash({generation:index!.generation,ids:[2,4],kind:'duplicates'})).rejects.toThrow('contents changed')
    expect((await call('state')).history).toEqual([])
    await expect(service.trash({generation:index!.generation,ids:[2,3,4],kind:'duplicates'})).rejects.toThrow('Keep at least one')
    state.hashes.set(4,'hash-b')
    const result=await service.trash({generation:index!.generation,ids:[2,4],kind:'duplicates'})
    expect(result).toMatchObject({items:2,failures:0,locations:[path.join(state.root,'b.mov'),extra.path]})
    expect(engine.entries.map((entry:StorageEntry)=>entry.id)).toEqual([1,3])
  })
  it('requires the browser to exit before removing a cookie database and its sidecars, preserving passwords and bookmarks',async()=>{
    const service=new StorageService(()=> 'en-US');service.register();const target=path.join(state.root,'Cookies'),paths=[target,target+'-wal',target+'-shm']
    for(const filename of [...paths,path.join(state.root,'Login Data'),path.join(state.root,'Bookmarks')])await writeFile(filename,'owned fixture')
    const snapshots=await Promise.all(paths.map(async(filename)=>{const stat=await lstat(filename);return {path:filename,dev:stat.dev,ino:stat.ino,modified:stat.mtimeMs,size:stat.size,directory:false}})),id=crypto.randomUUID()
    ;(service as any).rules.set(id,{item:{id,path:target,paths,size:39,category:'privacy',nameKey:'privacyCookies',effectKey:'accounts'},snapshots,browser:'Fixture Browser'})
    state.processCommands=['/Applications/Fixture Browser.app/Contents/MacOS/Fixture Browser']
    await expect(service.clean([id])).rejects.toThrow('Close Fixture Browser')
    expect((await call('state')).history).toEqual([]);for(const filename of paths)expect(await readFile(filename,'utf8')).toBe('owned fixture')
    state.processCommands=[];expect((await service.clean([id])).items).toBe(1)
    for(const filename of paths)await expect(lstat(filename)).rejects.toThrow()
    expect(await readFile(path.join(state.root,'Login Data'),'utf8')).toBe('owned fixture');expect(await readFile(path.join(state.root,'Bookmarks'),'utf8')).toBe('owned fixture')
  })
  it('registers only inspected descendants, rejects redirects and requires the whole app for uninstall',async()=>{
    const service=new StorageService();service.register()
    const applicationPath=path.join(state.root,'Fixture.app'),contents=path.join(applicationPath,'Contents')
    await mkdir(contents,{recursive:true});await writeFile(path.join(contents,'data.bin'),'fixture')
    if(process.platform!=='win32')await symlink(state.profile,path.join(applicationPath,'redirect'))
    const id=crypto.randomUUID()
    const application={id,name:'Fixture',version:'1',location:applicationPath,bundleId:null,size:2048,protected:false,method:'trash' as const}
    ;(service as unknown as {applications:Map<string,typeof application>}).applications.set(id,application)
    expect((await service.listApplications(false))[0].id).toBe(id)
    const roots=await service.inspectApplication(id),children=await service.relatedChildren({id:roots[0].id})
    expect(children.items.map((f)=>f.path)).toEqual([contents])
    expect(children.items[0].parentId).toBe(roots[0].id)
    await expect(service.uninstall({applicationId:id,ids:[children.items[0].id]})).rejects.toThrow(/Select the application/)
    await expect(service.relatedChildren({id:crypto.randomUUID()})).rejects.toThrow(/expired/)
    const result=await service.uninstall({applicationId:id,ids:[roots[0].id,children.items[0].id,roots[0].id]})
    expect(result).toMatchObject({items:1,failures:0,locations:[applicationPath]})
  })
  it('keeps the app removable when related file measurement fails, but rejects system applications',async()=>{
    const service=new StorageService();service.register();const id=crypto.randomUUID()
    const applicationPath=path.join(state.root,'UnreadableData.app'),bundle='test.diskcollie.'+crypto.randomUUID(),cache=path.join(os.homedir(),'Library/Caches',bundle)
    await mkdir(applicationPath);await mkdir(cache,{recursive:true});await writeFile(path.join(cache,'fixture.log'),'fixture')
    const application={id,name:'Fixture',version:'1',location:applicationPath,bundleId:bundle,size:2048,protected:false,method:'trash' as const,system:false}
    ;(service as any).applications.set(id,application)
    vi.spyOn((service as any).engine,'request').mockRejectedValue(new Error('Measurement failed'))
    try{
      const files=await service.inspectApplication(id)
      expect(files).toMatchObject([{kind:'application',path:applicationPath,size:2048}])
      application.system=true;await expect(service.uninstall({applicationId:id,ids:[files[0].id]})).rejects.toThrow('protected')
      application.system=false;expect(await service.uninstall({applicationId:id,ids:[files[0].id]})).toMatchObject({items:1,failures:0})
      expect(await readFile(path.join(cache,'fixture.log'),'utf8')).toBe('fixture')
    }finally{await rm(cache,{recursive:true,force:true})}
  })
  it('moves the app first and preserves selected settings if the app cannot be removed',async()=>{
    const service=new StorageService(()=>'en-US'),target=path.join(state.root,'Keep.app'),config=path.join(state.root,'keep-settings.plist'),id=crypto.randomUUID()
    service.register()
    await mkdir(target);await writeFile(config,'keep selected settings')
    ;(service as any).applications.set(id,{id,name:'Keep',version:'1',location:target,bundleId:null,size:100,protected:false,method:'trash'})
    const [application]=await service.inspectApplication(id),stat=await lstat(config),configurationId=crypto.randomUUID()
    ;(service as any).related.set(configurationId,{applicationId:id,file:{id:configurationId,path:config,kind:'preferences',size:stat.size,directory:false},snapshot:{path:config,dev:stat.dev,ino:stat.ino,modified:stat.mtimeMs,size:stat.size,directory:false}})
    state.fail=target
    const result=await service.uninstall({applicationId:id,ids:[configurationId,application.id]})
    expect(result).toMatchObject({items:0,failures:2,locations:[]})
    expect(result!.errors!.find(error=>error.path===config)!.message).toMatch(/related files were preserved/)
    expect(await readFile(config,'utf8')).toBe('keep selected settings')
    expect((await lstat(target)).isDirectory()).toBe(true)
    expect(service.applicationState().applications.some(application=>application.id===id)).toBe(true)
  })

})
