import {afterEach,describe,it,expect,vi} from 'vitest'
import {mkdtemp,mkdir,realpath,rm,writeFile,readFile,symlink,link,lstat as nodeLstat} from 'node:fs/promises'
import * as physicalFs from './physical-fs'
import path from 'node:path'
import os from 'node:os'
import {LocalApplicationSpace,localApplicationRoots,localSpaceCategory,localFileGroup,runningLocalApplications} from './local-application-space'
const roots:string[]=[]
afterEach(async()=>{vi.restoreAllMocks();await Promise.all(roots.splice(0).map((root)=>rm(root,{recursive:true,force:true})))})
describe('local application storage review',()=>{
  it('prioritizes user data over cache guesses and defines platform-specific known roots',()=>{
    expect(localSpaceCategory('Cache/messages.sqlite-wal')).toBe('database')
    expect(localSpaceCategory('Cache/auth.json')).toBe('settings')
    expect(localSpaceCategory('Cache/picture.jpg')).toBe('cache')
    expect(localSpaceCategory('Downloads/picture.jpg')).toBe('media')
    expect(localApplicationRoots('C:\\Users\\Fixture','win32',{}).every((item)=>path.win32.isAbsolute(item.path))).toBe(true)
  })
  it('only reads files, respects exclusions and does not follow redirects',async()=>{
    const home=await realpath(await mkdtemp(path.join(os.tmpdir(),'collie-local-')));roots.push(home)
    const cache=path.join(home,'Cache'),excluded=path.join(home,'Private');await mkdir(cache);await mkdir(excluded)
    await writeFile(path.join(cache,'data.bin'),'cache');await writeFile(path.join(home,'messages.db'),'keep messages');await writeFile(path.join(excluded,'private.json'),'private')
    if(process.platform!=='win32')await symlink(excluded,path.join(home,'alias'))
    const service=new LocalApplicationSpace(),scan=await service.scan([{application:'Fixture',path:home}],[excluded])
    expect(scan.items.map((item)=>item.category).sort()).toEqual(['cache','database'])
    expect(await readFile(path.join(home,'messages.db'),'utf8')).toBe('keep messages')
    expect(scan.errors).toBe(0);expect(scan.limited).toBe(false)
    expect(service.get(scan.items[0].id).path).toBe(home)
    service.clear();expect(()=>service.get(scan.items[0].id)).toThrow('storage.itemUnavailable')
  })
  it('separates attachments from database folders and excludes protected files even inside cache/media paths',async()=>{
    const home=await realpath(await mkdtemp(path.join(os.tmpdir(),'collie-local-actions-')));roots.push(home)
    await mkdir(path.join(home,'Cache'));await mkdir(path.join(home,'Messages'))
    for(const name of ['Cache/a.tmp','Cache/state.db','Cache/blob.dat','Cache/model.bin','Messages/a.jpg','Messages/a.mp4','messages.db','messages.db-wal','messages.db-shm','messages.db-journal','messages.db.backup','auth.json','account.plist','unknown'])await writeFile(path.join(home,name),name)
    const service=new LocalApplicationSpace(),scan=await service.scan([{application:'WeChat',path:home}],[])
    const cache=service.page(scan.items.find(item=>item.category==='cache')!.id),media=service.page(scan.items.find(item=>item.category==='media')!.id),db=service.page(scan.items.find(item=>item.category==='database')!.id)
    expect(cache.files.map(file=>path.basename(file.path))).toEqual(['a.tmp'])
    expect(media.files.map(file=>file.group).sort()).toEqual(['images','videos'])
    expect(db.total).toBe(0);expect(db.item.protectedCount).toBe(db.item.count)
    expect(scan.items.reduce((sum,item)=>sum+item.protectedCount,0)).toBe(11)
    expect(()=>service.file(db.item.id)).toThrow('storage.itemUnavailable')
    await expect(service.prepare([media.files[0].id],false,()=>false,[])).rejects.toThrow('storage.localDataAcknowledgement')
    await expect(service.prepare([cache.files[0].id],true,name=>name==='Weixin',[])).rejects.toThrow('storage.localApplicationRunning')
    expect(runningLocalApplications(media.files,name=>name==='WeChat')).toEqual(['WeChat'])
    expect(await service.prepare(media.files.map(file=>file.id),true,()=>false,[])).toHaveLength(2)
    await writeFile(cache.files[0].path,'changed after review')
    await expect(service.prepare([media.files[0].id,cache.files[0].id],true,()=>false,[])).rejects.toThrow('storage.changed')
    expect(await readFile(media.files[0].path,'utf8')).toMatch(/^Messages/)
    service.forget(media.files.map(file=>file.path));expect(service.list().some(item=>item.category==='media')).toBe(false)
  })
  it('selects a whole type across pages without admitting protected binary data',async()=>{
    const home=await realpath(await mkdtemp(path.join(os.tmpdir(),'collie-local-groups-')));roots.push(home)
    await Promise.all(Array.from({length:130},(_,i)=>writeFile(path.join(home,`${i}.JPG`),'owned image')))
    await writeFile(path.join(home,'other.mp4'),'owned video');await writeFile(path.join(home,'image.dat'),'protected')
    const service=new LocalApplicationSpace(),scan=await service.scan([{application:'Fixture',path:home}],[])
    const id=scan.items.find(item=>item.category==='media')!.id,first=service.page(id,0,'images'),second=service.page(id,100,'images')
    expect(first.files).toHaveLength(100);expect(second.files).toHaveLength(30);expect(first.total).toBe(130)
    expect(first.groups.map(group=>[group.kind,group.count]).sort()).toEqual([['images',130],['videos',1]])
    const selection=service.select(id,'images');expect(selection).toHaveLength(130)
    expect(await service.prepare(selection.map(file=>file.id),true,()=>false,[])).toHaveLength(130)
    expect(service.select(id,'videos')).toHaveLength(1)
  })
  it.each(['Cache/SESSION.DB','Media/picture.dat','Cache/content.bin','Messages/chat.sqlite-wal','db-journal','database.db.backup','auth/config.jpg','settings/photo.png','Cache/unknown','state.ldb','MANIFEST-00001'])( 'protects %s',target=>expect(localFileGroup(target)).toBeNull())
  it('preserves distinct 64-bit file IDs, deduplicates hard links and rejects replaced files',async()=>{
    const home=await realpath(await mkdtemp(path.join(os.tmpdir(),'collie-local-identities-')));roots.push(home)
    const first=path.join(home,'a.jpg'),second=path.join(home,'b.jpg'),alias=path.join(home,'alias.jpg')
    await writeFile(first,'owned image');await writeFile(second,'owned image');await link(first,alias)
    const firstId=2n**60n,secondId=firstId+1n
    expect(Number(firstId)).toBe(Number(secondId))
    const identities=new Map([[first,firstId],[alias,firstId],[second,secondId]])
    vi.spyOn(physicalFs,'lstat').mockImplementation((async(target,options)=>{
      const stat=await nodeLstat(target,options),identity=identities.get(String(target))
      if(identity!==undefined)stat.ino=typeof stat.ino==='bigint'?identity:Number(identity)
      return stat
    }) as typeof physicalFs.lstat)
    const service=new LocalApplicationSpace(),scan=await service.scan([{application:'Fixture',path:home}],[])
    const files=service.select(scan.items[0].id)
    expect(scan.errors).toBe(0);expect(files).toHaveLength(2)
    expect(files.some(file=>file.path===second)).toBe(true)
    expect(await service.prepare(files.map(file=>file.id),true,()=>false,[])).toHaveLength(2)
    const replaced=files.find(file=>file.path===second)!
    identities.set(second,secondId+1n)
    await expect(service.validate(replaced.id,[])).rejects.toThrow('storage.changed')
  })
  it('cancellation never publishes a partial inventory',async()=>{
    const controller=new AbortController();controller.abort()
    await expect(new LocalApplicationSpace().scan([],[],controller.signal)).rejects.toThrow('storage.reviewCancelled')
  })
})
