import {describe,it,expect,vi} from 'vitest'
import {StoragePending} from './storage-pending'

const item=(path:string,applicationData=false)=>({path,size:123,directory:applicationData,applicationData,sensitiveFiles:0})
describe('registered pending files',()=>{
  it('deduplicates paths, rejects overlapping trees and leaves files untouched during collection',()=>{
    const queue=new StoragePending(),validate=vi.fn(),trash=vi.fn()
    const first=queue.add(item('/home/user/project'),validate,trash)
    expect(queue.add(item('/home/user/project'),validate,trash).id).toBe(first.id)
    expect(()=>queue.add(item('/home/user/project/dist'),validate,trash)).toThrow('storage.pendingOverlap')
    expect(()=>queue.add(item('/home/user'),validate,trash)).toThrow('storage.pendingOverlap')
    queue.add(item('/home/user/project-copy'),validate,trash)
    expect(queue.list()).toHaveLength(2);expect(trash).not.toHaveBeenCalled()
  })
  it('validates the whole set before returning jobs and requires app-data acknowledgement',async()=>{
    const queue=new StoragePending(),trash=vi.fn(),firstCheck=vi.fn().mockResolvedValue(undefined)
    const first=queue.add(item('/home/user/download.zip'),firstCheck,trash)
    const second=queue.add(item('/home/user/Library/App',true),async()=>{throw new Error('changed')},trash)
    await expect(queue.prepare([first.id,second.id],false)).rejects.toThrow('storage.applicationDataAcknowledgement')
    expect(firstCheck).not.toHaveBeenCalled()
    await expect(queue.prepare([first.id,second.id],true)).rejects.toThrow('changed')
    expect(firstCheck).toHaveBeenCalledOnce();expect(trash).not.toHaveBeenCalled()
  })
  it('rejects expired IDs and prevents presentation data from mutating registered authority',async()=>{
    const queue=new StoragePending(),first=queue.add(item('/home/user/file'),async()=>{},async()=>{})
    queue.list()[0].path='/etc/passwd';first.path='/etc/passwd'
    expect((await queue.prepare([first.id,first.id],false))[0].item.path).toBe('/home/user/file')
    queue.clear();await expect(queue.prepare([first.id],true)).rejects.toThrow('storage.itemUnavailable')
  })
})
