import type {StorageEntry} from './storage-types'

export interface ScanLocation {id:string;path:string;kind:'system'|'home'|'volume'|'folder'}
export interface PendingFile {id:string;path:string;size:number;directory:boolean;applicationData:boolean;sensitiveFiles:number;addedAt:string}
export type LocalFileGroup='images'|'videos'|'audio'|'documents'|'archives'|'cache'
export interface LocalSpaceItem {id:string;application:string;path:string;category:'cache'|'media'|'database'|'settings'|'other';size:number;errors:number;count:number;protectedCount:number;protectedSize:number}
export interface LocalSpaceFile {id:string;itemId:string;application:string;category:LocalSpaceItem['category'];group:LocalFileGroup;path:string;size:number;modified:number}
export interface LocalSpaceFiles {item:LocalSpaceItem;files:LocalSpaceFile[];total:number;nextOffset:number|null;groups:Array<{kind:LocalFileGroup;count:number;size:number}>}
export interface LocalSpaceScan {items:LocalSpaceItem[];elapsedMs:number;limited:boolean;errors:number}
export interface SimilarPhoto {file:StorageEntry;width:number;height:number;distance:number}
export interface SimilarPhotoGroup {id:string;photos:SimilarPhoto[]}
export interface SimilarPhotoScan {generation:number;groups:SimilarPhotoGroup[];examined:number;total:number;remaining:number;directoryErrors:number;skipped:number;limited:boolean;elapsedMs:number;root:string}
