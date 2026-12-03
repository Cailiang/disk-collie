import {describe,it,expect} from 'vitest'
import {selectedPhotos,removePhotoPaths} from './photo-review'
import type {SimilarPhotoScan,SimilarPhoto} from '../shared/review-types'
const photo=(id:number):SimilarPhoto=>({file:{id,parent:0,name:`${id}.png`,path:`/photos/${id}.png`,size:10,allocated:10,modified:0,directory:false,identity:String(id),links:1},width:20,height:20,distance:0})
const scan:SimilarPhotoScan={generation:1,root:'/photos',examined:4,total:4,remaining:0,skipped:0,directoryErrors:0,limited:false,elapsedMs:10,groups:[{id:'one',photos:[photo(1),photo(2)]},{id:'two',photos:[photo(3),photo(4)]}]}
describe('registered photo review',()=>{
  it('rejects unknown IDs and removal of every image in any group',()=>{
    expect(()=>selectedPhotos(scan,[99],true)).toThrow('storage.itemUnavailable')
    expect(()=>selectedPhotos(scan,[1,2,3],true)).toThrow('storage.photoKeepOne')
    expect(selectedPhotos(scan,[2,4,4],true).map(photo=>photo.file.id)).toEqual([2,4])
    expect(selectedPhotos(scan,[1,2],false)).toHaveLength(2)
  })
  it('removes ignored or trashed paths and retires singleton groups without mutating the original result',()=>{
    expect(removePhotoPaths(scan,['/photos/2.png']).groups.map(group=>group.id)).toEqual(['two'])
    expect(removePhotoPaths(scan,['/photos']).groups).toEqual([])
    expect(scan.groups).toHaveLength(2)
  })
})
