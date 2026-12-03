import {randomUUID} from 'node:crypto'
import path from 'node:path'
import {lstat,realpath} from './physical-fs'
import type {ScanLocation} from '../shared/review-types'

export class StorageLocations {
  private locations=new Map<string,ScanLocation>()
  constructor(private readonly home:string,private readonly defaultRoot=path.parse(home).root){
    this.locations.set('system',{id:'system',path:defaultRoot,kind:'system'})
    this.locations.set('home',{id:'home',path:home,kind:'home'})
  }
  list():ScanLocation[]{return [...this.locations.values()].map((value)=>({...value}))}
  async register(target:string,kind:ScanLocation['kind']='folder'):Promise<ScanLocation>{
    const resolved=await realpath(target),stat=await lstat(resolved)
    if(!stat.isDirectory())throw new Error('storage.locationUnavailable')
    const existing=this.list().find((item)=>item.path===resolved)
    if(existing)return existing
    // Bound session-only history. Roots currently in use remain in native sessions.
    if(this.locations.size>=32){const oldest=this.list().find((item)=>!['system','home'].includes(item.id));if(oldest)this.locations.delete(oldest.id)}
    const location={id:randomUUID(),path:resolved,kind};this.locations.set(location.id,location);return {...location}
  }
  async resolve(id='system'):Promise<string>{
    const location=this.locations.get(id);if(!location)throw new Error('storage.locationUnavailable')
    const resolved=await realpath(location.path),stat=await lstat(resolved)
    if(!stat.isDirectory()||location.kind==='folder'&&resolved!==location.path)throw new Error('storage.locationUnavailable')
    return resolved
  }
}
