import {FolderOpen} from 'lucide-react'
import {useEffect,useState} from 'react'
import type {ScanLocation} from '../../shared/review-types'
import {useI18n} from './i18n'
import {useMessages} from './Messages'
import {readableTaskError} from './AiTasks'
import './ReviewWorkspace.css'

export const demoLocations:ScanLocation[]=[{id:'system',path:'/',kind:'system'},{id:'home',path:'/Users/jamie',kind:'home'}]
export function ScanLocationPicker({value,onChange,disabled,extra}:{value:string;onChange:(location:ScanLocation)=>void;disabled?:boolean;extra?:ScanLocation|null}):React.JSX.Element {
  const {t}=useI18n(),{show}=useMessages()
  const [locations,setLocations]=useState<ScanLocation[]>(demoLocations),[choosing,setChoosing]=useState(false)
  useEffect(()=>{let mounted=true;if(window.diskCollie)void window.diskCollie.storageLocations().then((list)=>{if(mounted)setLocations(list)}).catch((error)=>show({message:readableTaskError(error),tone:'error'}));return()=>{mounted=false}},[])
  const list=[...locations.filter((location)=>location.id!==extra?.id),...(extra?[extra]:[])]
  const choose=async():Promise<void>=>{
    setChoosing(true)
    try{
      const location=window.diskCollie?await window.diskCollie.storageChooseLocation():{id:'demo-folder',path:'/Users/jamie/Pictures',kind:'folder' as const}
      if(location){setLocations((old)=>[...old.filter((item)=>item.id!==location.id),location]);onChange(location)}
    }catch(error){show({message:readableTaskError(error),tone:'error'})}finally{setChoosing(false)}
  }
  return <div className="review-location"><label>{t('review.location')}<select aria-label={t('review.location')} disabled={disabled||choosing} value={list.some((item)=>item.id===value)?value:''} onChange={(event)=>{const next=list.find((item)=>item.id===event.target.value);if(next)onChange(next)}}>{!list.some((item)=>item.id===value)&&<option value="">{t('review.chooseFolder')}</option>}{list.map((item)=><option key={item.id} value={item.id}>{item.kind==='system'?t('review.system'):item.kind==='home'?t('review.home'):item.path}</option>)}</select></label><button className="space-button" disabled={disabled||choosing} onClick={()=>void choose()}><FolderOpen size={15}/>{t('review.chooseFolder')}</button></div>
}
