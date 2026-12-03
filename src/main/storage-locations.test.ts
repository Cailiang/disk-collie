import {afterEach,describe,it,expect} from 'vitest'
import {mkdtemp,mkdir,realpath,rm,symlink,writeFile} from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {StorageLocations} from './storage-locations'
const roots:string[]=[]
afterEach(async()=>{await Promise.all(roots.splice(0).map((root)=>rm(root,{recursive:true,force:true})))})
describe('registered scan locations',()=>{
  it('resolves only known IDs, canonicalizes picked directories and rejects changed targets',async()=>{
    const home=await realpath(await mkdtemp(path.join(os.tmpdir(),'collie-locations-')));roots.push(home)
    const directory=path.join(home,'photos');await mkdir(directory)
    const locations=new StorageLocations(home,home),registered=await locations.register(directory)
    expect(await locations.resolve(registered.id)).toBe(directory)
    expect((await locations.register(directory)).id).toBe(registered.id)
    await expect(locations.resolve('/etc')).rejects.toThrow('storage.locationUnavailable')
    await rm(directory,{recursive:true});await writeFile(directory,'not a directory')
    await expect(locations.resolve(registered.id)).rejects.toThrow('storage.locationUnavailable')
  })
  it.skipIf(process.platform==='win32')('does not let a registered folder turn into a symlink',async()=>{
    const home=await realpath(await mkdtemp(path.join(os.tmpdir(),'collie-locations-')));roots.push(home)
    const directory=path.join(home,'photos');await mkdir(directory)
    const locations=new StorageLocations(home,home),registered=await locations.register(directory)
    await rm(directory,{recursive:true});await symlink(home,directory)
    await expect(locations.resolve(registered.id)).rejects.toThrow('storage.locationUnavailable')
  })
})
