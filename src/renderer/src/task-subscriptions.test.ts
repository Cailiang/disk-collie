import {describe, expect, it, vi} from 'vitest'
import {TaskSubscriptions} from './task-subscriptions'
describe('task action subscriptions',()=>{
  it('notifies only changed tasks and clears cancelled snapshots',()=>{
    const store=new TaskSubscriptions(),a=vi.fn(),b=vi.fn(),first={key:'a',phase:'running'}
    const unsubscribe=store.subscribe('a',a);store.subscribe('b',b)
    store.update([first]);expect(a).toHaveBeenCalledTimes(1);expect(b).not.toHaveBeenCalled()
    store.update([first,{key:'b',phase:'ready'}]);expect(a).toHaveBeenCalledTimes(1);expect(b).toHaveBeenCalledTimes(1)
    store.update([{key:'a',phase:'cancelled'}]);expect(store.get('a')).toBeUndefined();expect(a).toHaveBeenCalledTimes(2)
    unsubscribe();store.update([first]);expect(a).toHaveBeenCalledTimes(2)
  })
})
