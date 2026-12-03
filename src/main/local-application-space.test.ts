import {afterEach,describe,it,expect} from 'vitest'
import {mkdtemp,mkdir,realpath,rm,writeFile,readFile,symlink} from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import {LocalApplicationSpace,localApplicationRoots,localSpaceCategory} from './local-application-space'
const roots:string[]=[]
afterEach(async()=>{await Promise.all(roots.splice(0).map((root)=>rm(root,{recursive:true,force:true})))})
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
  it('lists actual category files and requires acknowledgement, closed apps and complete database families',async()=>{
    const home=await realpath(await mkdtemp(path.join(os.tmpdir(),'collie-local-actions-')));roots.push(home)
    await mkdir(path.join(home,'Cache'));await mkdir(path.join(home,'Media'))
    for(const name of ['Cache/a.tmp','Media/a.jpg','messages.db','messages.db-wal'])await writeFile(path.join(home,name),name)
    const service=new LocalApplicationSpace(),scan=await service.scan([{application:'WeChat',path:home}],[])
    const cache=service.page(scan.items.find(item=>item.category==='cache')!.id),media=service.page(scan.items.find(item=>item.category==='media')!.id),db=service.page(scan.items.find(item=>item.category==='database')!.id)
    expect(cache.files[0].path).toBe(path.join(home,'Cache/a.tmp'));expect(media.files[0].path).toBe(path.join(home,'Media/a.jpg'))
    await expect(service.prepare([media.files[0].id],false,()=>false,[])).rejects.toThrow('storage.localDataAcknowledgement')
    await expect(service.prepare([cache.files[0].id],true,name=>name==='Weixin',[])).rejects.toThrow('storage.localApplicationRunning')
    await expect(service.prepare([db.files[0].id],true,()=>false,[])).rejects.toThrow('storage.localDatabaseFamily')
    expect(await service.prepare(db.files.map(file=>file.id),true,()=>false,[])).toHaveLength(2)
    await writeFile(cache.files[0].path,'changed after review')
    await expect(service.prepare([media.files[0].id,cache.files[0].id],true,()=>false,[])).rejects.toThrow('storage.changed')
    expect(await readFile(media.files[0].path,'utf8')).toBe('Media/a.jpg')
    service.forget([media.files[0].path]);expect(service.list().some(item=>item.category==='media')).toBe(false)
    expect(()=>service.file(media.files[0].id)).toThrow('storage.itemUnavailable')
  })
  it('cancellation never publishes a partial inventory',async()=>{
    const controller=new AbortController();controller.abort()
    await expect(new LocalApplicationSpace().scan([],[],controller.signal)).rejects.toThrow('storage.reviewCancelled')
  })
})
