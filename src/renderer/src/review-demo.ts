import type {DeepCleanScan} from '../../shared/deep-clean-types'
import type {StorageEntry} from '../../shared/storage-types'
import type {LocalSpaceScan,LocalSpaceFiles,LocalSpaceFile,LocalFileGroup,PendingFile,SimilarPhotoScan} from '../../shared/review-types'
const MB=1024**2
const pending:PendingFile[]=[]
export const demoPending=():PendingFile[]=>[...pending]
export function addDemoPending(file:StorageEntry):void{if(!pending.some((item)=>item.path===file.path))pending.push({id:crypto.randomUUID(),path:file.path,size:file.allocated,directory:file.directory,applicationData:Boolean(file.applicationData),sensitiveFiles:0,addedAt:new Date().toISOString()})}
export function removeDemoPending(ids:string[]):PendingFile[]{for(let i=pending.length-1;i>=0;i--)if(ids.includes(pending[i].id))pending.splice(i,1);return demoPending()}
export const demoDeveloper:DeepCleanScan={elapsedMs:810,scannedAt:new Date().toISOString(),errors:0,limited:false,items:[
  {id:'dev1',key:'npm',name:{zh:'npm 下载缓存',en:'npm download cache'},description:{zh:'可重新生成的缓存。清理后首次启动或下载可能更慢，账号、设置和文档会保留。',en:'Regenerable cache. The next launch or download may be slower; accounts, settings and documents are kept.'},group:'development',risk:'safe',recommended:true,size:380*MB,count:120,status:'ready',runningApps:[],sources:[{id:'dev-source1',name:'_cacache',path:'/Users/jamie/.npm/_cacache',size:380*MB,count:120,modified:Date.now(),status:'ready',cleanupMethod:'delete'}]},
  {id:'dev2',key:'codex-diagnostics',name:{zh:'Codex 日志与临时缓存',en:'Codex logs and temporary cache'},description:{zh:'仅处理诊断日志和临时文件，保留凭据、配置、会话与工作树。',en:'Only diagnostic logs and temporary files; credentials, settings, sessions and worktrees are kept.'},group:'ai',risk:'safe',recommended:true,size:64*MB,count:8,status:'ready',runningApps:[],sources:[{id:'dev-source2',name:'log',path:'/Users/jamie/.codex/log',size:64*MB,count:8,modified:Date.now(),status:'ready',cleanupMethod:'delete'}]},
  {id:'dev3',key:'project:demo',name:{zh:'website / dist',en:'website / dist'},description:{zh:'已识别的构建目录或项目依赖会移到废纸篓；保留项目根目录和源码。包含 Git 或密钥、扫描不完整、内容变化时不处理。',en:'Recognized build output or dependencies move to Trash; project roots and source are kept. Git/key material, incomplete scans or changed contents block cleanup.'},group:'project',risk:'review',recommended:false,size:142*MB,count:42,status:'ready',runningApps:[],sources:[{id:'dev-source3',name:'dist',path:'/Users/jamie/Projects/website/dist',size:142*MB,count:42,modified:Date.now(),status:'ready',cleanupMethod:'trash'}]}
]}
export const demoLocalSpace:LocalSpaceScan={elapsedMs:640,errors:0,limited:false,items:[
  {id:'local1',application:'WeChat',path:'/Users/jamie/Library/Containers/com.tencent.xinWeChat',category:'media',size:8.2*1024**3,errors:0,count:124,protectedCount:0,protectedSize:0},
  {id:'local2',application:'WeChat',path:'/Users/jamie/Library/Containers/com.tencent.xinWeChat',category:'database',size:1.2*1024**3,errors:0,count:2,protectedCount:2,protectedSize:1.2*1024**3},
  {id:'local3',application:'WeChat',path:'/Users/jamie/Library/Containers/com.tencent.xinWeChat',category:'cache',size:360*MB,errors:0,count:2,protectedCount:0,protectedSize:0},
  {id:'local4',application:'QQ',path:'/Users/jamie/Library/Containers/com.tencent.qq',category:'settings',size:4*MB,errors:0,count:2,protectedCount:2,protectedSize:4*MB}
]}
const photo=(id:number,name:string,size:number):StorageEntry=>({id,parent:0,name,path:'/Users/jamie/Pictures/'+name,size,allocated:size,directory:false,modified:Date.now()*1e6,identity:'demo:'+id,links:1})
export const demoPhotos:SimilarPhotoScan={generation:1,root:'/Users/jamie/Pictures',examined:18,total:18,remaining:0,directoryErrors:0,skipped:0,limited:false,elapsedMs:440,groups:[{id:'photo1',photos:[{file:photo(1,'mountains.jpg',4*MB),width:4032,height:3024,distance:0},{file:photo(2,'mountains-small.jpg',MB),width:1600,height:1200,distance:2}]}]}
export const demoPhotoPreview='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600"><rect width="800" height="600" fill="#c7d5d1"/><circle cx="620" cy="140" r="58" fill="#e9d5ad"/><path d="M0 450L240 170 470 430 620 270 800 450V600H0" fill="#6c8b80"/><path d="M0 520L300 350 550 510 800 380V600H0" fill="#355e54"/></svg>')

export function demoLocalFiles(id:string,offset=0,group?:LocalFileGroup,all=false):LocalSpaceFiles{
  const item=demoLocalSpace.items.find(item=>item.id===id)!
  const folder=item.category==='cache'?'Data/Library/Caches':'Data/Documents/Media'
  const names=item.category==='cache'?['thumbnail.cache','download.tmp']:item.category==='media'?[...Array.from({length:120},(_,i)=>`photo-${i+1}.jpg`),'attachment.mp4','voice.mp3','document.pdf','archive.zip']:[]
  const files:LocalSpaceFile[]=names.map((name,index)=>({id:id+'-'+index,itemId:id,application:item.application,category:item.category,group:item.category==='cache'?'cache':name.endsWith('.jpg')?'images':name.endsWith('.mp4')?'videos':name.endsWith('.mp3')?'audio':name.endsWith('.pdf')?'documents':'archives',path:item.path+'/'+folder+'/'+name,size:item.size/names.length,modified:Date.now()}))
  const groups:LocalSpaceFiles['groups']=[]
  for(const file of files){let summary=groups.find(summary=>summary.kind===file.group);if(!summary){summary={kind:file.group,count:0,size:0};groups.push(summary)}summary.count++;summary.size+=file.size}
  const matching=group?files.filter(file=>file.group===group):files
  return {item,files:all?matching:matching.slice(offset,offset+100),total:matching.length,nextOffset:!all&&offset+100<matching.length?offset+100:null,groups}
}
