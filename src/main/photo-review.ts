import type {SimilarPhoto,SimilarPhotoScan} from '../shared/review-types'
import {scanPathMatcher} from '../shared/scan-exclusions'

export function selectedPhotos(scan:SimilarPhotoScan,ids:number[],removing=false):SimilarPhoto[]{
  const selected=new Set(ids),known=new Map(scan.groups.flatMap(group=>group.photos).map(photo=>[photo.file.id,photo]))
  if(!selected.size||[...selected].some(id=>!known.has(id)))throw new Error('storage.itemUnavailable')
  if(removing&&scan.groups.some(group=>group.photos.every(photo=>selected.has(photo.file.id))))throw new Error('storage.photoKeepOne')
  return [...selected].map(id=>known.get(id)!)
}
export function removePhotoPaths(scan:SimilarPhotoScan,paths:string[]):SimilarPhotoScan{
  const removed=scanPathMatcher(paths)
  return {...scan,groups:scan.groups.map(group=>({...group,photos:group.photos.filter(photo=>!removed(photo.file.path))})).filter(group=>group.photos.length>1)}
}
