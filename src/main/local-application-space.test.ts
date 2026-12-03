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
  it('cancellation never publishes a partial inventory',async()=>{
    const controller=new AbortController();controller.abort()
    await expect(new LocalApplicationSpace().scan([],[],controller.signal)).rejects.toThrow('storage.reviewCancelled')
  })
})
