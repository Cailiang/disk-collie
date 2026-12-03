import {describe,expect,it} from 'vitest'
import type {OverviewProcess} from '../../shared/types'
import {processRows} from './process-list'
const process=(pid:number,cpuPercent:number,memoryBytes=1024):OverviewProcess=>({pid,cpuPercent,memoryBytes,memoryPercent:1,name:`App ${pid}`,command:`/Applications/App${pid}`,isSystem:false})
describe('live process sorting',()=>{
  it('sorts changing CPU readings strictly in both directions',()=>{
    const live=[process(1,0.4,2048),process(2,70),process(3,12)]
    expect(processRows(live,'','user','cpuPercent',false).map(p=>p.cpuPercent)).toEqual([70,12,0.4])
    expect(processRows(live,'','user','cpuPercent',true).map(p=>p.cpuPercent)).toEqual([0.4,12,70])
    expect(live.map(p=>p.pid)).toEqual([1,2,3])
  })
  it('sorts new arrivals immediately and resolves ties deterministically',()=>{
    expect(processRows([process(2,0.3),process(3,99),process(1,99)],'','user','cpuPercent',false).map(p=>p.pid)).toEqual([1,3,2])
    expect(processRows([process(2,0.1)],'','user','cpuPercent',false).map(p=>p.pid)).toEqual([2])
  })
  it('keeps scope, search, name and memory sorting consistent',()=>{
    const live=[process(1,1,4096),process(2,50,8192),{...process(3,60),isSystem:true}]
    expect(processRows(live,'APP','user','name',true).map(p=>p.pid)).toEqual([1,2])
    expect(processRows(live,'3','system','pid',false).map(p=>p.pid)).toEqual([3])
    expect(processRows(live,'','user','memoryBytes',false).map(p=>p.pid)).toEqual([2,1])
  })
})
