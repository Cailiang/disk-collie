import {randomUUID} from 'node:crypto'
import type {PendingFile} from '../shared/review-types'
import {pathContains} from '../shared/application-files'

export interface PendingRegistration {item:PendingFile;validate:()=>Promise<void>;trash:()=>Promise<void>}

/** Main-owned snapshots survive replacement scans, never arbitrary renderer paths. */
export class StoragePending {
  private entries=new Map<string,PendingRegistration>()
  list():PendingFile[]{return [...this.entries.values()].map(({item})=>({...item}))}
  clear():void{this.entries.clear()}
  remove(ids:string[]):void{for(const id of ids)this.entries.delete(id)}
  add(item:Omit<PendingFile,'id'|'addedAt'>,validate:()=>Promise<void>,trash:()=>Promise<void>):PendingFile{
    const identical=[...this.entries.values()].find((entry)=>entry.item.path===item.path)
    if(identical)return {...identical.item}
    if(this.entries.size>=500)throw new Error('storage.pendingLimit')
    if([...this.entries.values()].some((entry)=>pathContains(entry.item.path,item.path)||pathContains(item.path,entry.item.path)))throw new Error('storage.pendingOverlap')
    const value={...item,id:randomUUID(),addedAt:new Date().toISOString()}
    this.entries.set(value.id,{item:value,validate,trash});return {...value}
  }
  async prepare(ids:string[],acknowledgeApplicationData:boolean):Promise<PendingRegistration[]>{
    const entries=[...new Set(ids)].map((id)=>{const value=this.entries.get(id);if(!value)throw new Error('storage.itemUnavailable');return value})
    if(!entries.length)throw new Error('storage.itemUnavailable')
    if(entries.some(({item})=>item.applicationData)&&!acknowledgeApplicationData)throw new Error('storage.applicationDataAcknowledgement')
    // Fail the entire preflight before moving any item. Each job also validates at execution.
    for(const entry of entries)await entry.validate()
    return entries
  }
}
