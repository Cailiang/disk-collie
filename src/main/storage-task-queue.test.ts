import {describe,expect,it} from 'vitest'
import {StorageTaskQueue} from './storage-task-queue'
function deferred(){let resolve!:()=>void;const promise=new Promise<void>((done)=>{resolve=done});return {promise,resolve}}
describe('storage task scheduling',()=>{
  it('runs independent discovery concurrently but waits for a scan before cleaning',async()=>{
    const gate=deferred(),order:string[]=[],queue=new StorageTaskQueue()
    const scan=queue.run('large',async()=>{order.push('scan-start');await gate.promise;order.push('scan-end')})
    const privacy=queue.run('privacy',async()=>{order.push('privacy');return 7})
    expect(await privacy).toBe(7)
    const clean=queue.run('privacy',async()=>{order.push('clean')},true)
    await Promise.resolve()
    expect(order).toEqual(['scan-start','privacy']);expect(queue.activeScopes).toContain('large')
    gate.resolve();await Promise.all([scan,clean])
    expect(order).toEqual(['scan-start','privacy','scan-end','clean'])
  })
  it('orders same-scope work, cancels only its waiting job and recovers after errors',async()=>{
    const gate=deferred(),queue=new StorageTaskQueue();let ran=false
    const scan=queue.run('large',()=>gate.promise),waiting=queue.run('large',async()=>{ran=true})
    const rejected=expect(waiting).rejects.toThrow('cancelled');queue.cancelPending('large');await rejected
    expect(queue.activeScopes).toContain('large');expect(await queue.run('privacy',async()=>true)).toBe(true)
    gate.resolve();await scan;expect(ran).toBe(false)
    await expect(queue.run('apps',async()=>{throw new Error('fixture failure')})).rejects.toThrow('fixture failure')
    expect(await queue.run('apps',async()=>9)).toBe(9)
  })
  it('blocks reads during mutations and limits heavy scans to two',async()=>{
    const gate=deferred(),events:unknown[]=[],queue=new StorageTaskQueue((...event)=>events.push(event));let updated=false
    const clean=queue.run('privacy',()=>gate.promise,true),update=queue.run('apps',async()=>{updated=true},true)
    let read=false;const scan=queue.run('large',async()=>{read=true})
    await Promise.resolve();expect(read).toBe(false);expect(updated).toBe(false)
    gate.resolve();await Promise.all([clean,update,scan]);expect(updated).toBe(true);expect(read).toBe(true);expect(events).toContainEqual(['apps',true,'privacy'])
    const first=deferred(),second=deferred();const a=queue.run('large',()=>first.promise),b=queue.run('duplicates',()=>second.promise)
    let third=false;const c=queue.run('analysis',async()=>{third=true})
    await queue.run('privacy',async()=>true);expect(third).toBe(false);first.resolve();await a;await c;expect(third).toBe(true);second.resolve();await b
  })
  it('does not starve a queued mutation with later independent reads',async()=>{
    const gate=deferred(),order:string[]=[],queue=new StorageTaskQueue()
    const first=queue.run('analysis',()=>gate.promise)
    const mutation=queue.run('apps',async()=>{order.push('mutation')},true)
    const later=queue.run('privacy',async()=>{order.push('read')})
    await Promise.resolve();expect(order).toEqual([])
    gate.resolve();await Promise.all([first,mutation,later]);expect(order).toEqual(['mutation','read'])
  })
})
