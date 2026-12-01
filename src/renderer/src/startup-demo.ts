import { translate } from '../../shared/localization'
import type {StartupCatalog,StartupItem} from '../../shared/startup-types'
import type {AppLanguage} from '../../shared/app-settings'
const item=(id:string,value:Partial<StartupItem>):StartupItem=>({id,name:'',owner:'',ownerId:id,publisher:'',description:'',kind:'agent',scope:'user',state:'enabled',running:false,timing:['login'],configuration:'',target:'',orphan:false,issue:null,access:'user',canToggle:true,canRemove:true,icon:null,...value})
export function demoStartup(language:AppLanguage='zh-CN',legacy=false):StartupCatalog{const catalog:StartupCatalog={id:crypto.randomUUID(),scannedAt:new Date().toISOString(),elapsedMs:1380,coverage:[{source:'agent',status:'complete',message:'',count:4},{source:'daemon',status:'complete',message:'',count:1},{source:'login',status:'complete',message:'',count:3},{source:'background',status:'complete',message:'',count:1},{source:'embedded',status:'complete',message:'',count:1}],items:[
  item('thunder',{name:'Thunder login helper',owner:translate(language, "runtime.thunder.94d46e"),ownerId:'thunder',kind:'login',target:'/Applications/Thunder.app',configuration:'Login Items'}),
  item('code-login',{name:'Visual Studio Code',owner:'Visual Studio Code',ownerId:'vscode',publisher:'Microsoft',kind:'login',target:'/Applications/Visual Studio Code.app',configuration:'Login Items',running:true,description:'Open the editor at login.'}),
  item('code-update',{name:'Code updater',owner:'Visual Studio Code',ownerId:'vscode',publisher:'Microsoft',target:'/Applications/Visual Studio Code.app/Contents/MacOS/Electron',configuration:'/Users/alex/Library/LaunchAgents/com.microsoft.VSCode.update.plist',timing:['scheduled'],state:'disabled'}),
  item('figma',{name:'Figma',owner:'Figma',ownerId:'figma',publisher:'Figma',kind:'login',target:'/Applications/Figma.app',configuration:'Login Items',state:'disabled'}),
  item('sync',{name:'Collie Sync helper',owner:'Collie Sync',publisher:'Example Studio',target:'/Applications/Collie Sync.app/Contents/MacOS/Sync',configuration:'/Users/alex/Library/LaunchAgents/dev.example.sync.plist',timing:['login','background'],running:false}),
  item('old-cloud',{name:'Old Cloud updater',owner:'Old Cloud',publisher:'Example Studio',target:'/Applications/Old Cloud.app/Contents/MacOS/Updater',configuration:'/Users/alex/Library/LaunchAgents/dev.example.old-cloud.plist',orphan:true,issue:'startup.targetMissing',canToggle:false}),
  item('worker',{name:'Build worker',owner:'Build worker',target:'/usr/local/libexec/build-worker',configuration:'/Library/LaunchDaemons/dev.example.build.plist',kind:'daemon',scope:'machine',timing:['boot'],access:'administrator',state:'disabled'}),
  item('background',{name:'Background helper',owner:'Collie Backup',kind:'background',target:'/Applications/Collie Backup.app',configuration:'Background Task Management',access:'settings',canToggle:false,canRemove:false,state:'enabled',timing:['background']}),
  item('embedded',{name:'Missing Login Helper',owner:'Old Editor',kind:'embedded',target:'/Applications/Old Editor.app/Contents/Library/LoginItems/Helper.app',configuration:'Background Task Management',access:'settings',canToggle:false,canRemove:false,state:'unknown',orphan:true,issue:'startup.targetMissing'}),
  item('system',{name:'System notifications',owner:'macOS',publisher:'Apple',scope:'system',target:'/System/Library/CoreServices/NotificationCenter.app',configuration:'/System/Library/LaunchAgents/com.apple.notificationcenterui.plist',access:'protected',canToggle:false,canRemove:false,running:true})
]}
  if(legacy){
    catalog.items=catalog.items.filter(item=>!['background','embedded'].includes(item.kind))
    catalog.items.push(item('unresolved-login',{name:'Unavailable login alias',ownerId:'unresolved-login',kind:'login',state:'unknown',access:'settings',canToggle:false,canRemove:false,issue:'startup.targetUnknown'}))
    catalog.coverage=catalog.coverage.filter(source=>source.source!=='embedded').map(source=>source.source==='background'?{...source,status:'unavailable',message:'startup.backgroundUnsupported',count:0}:source.source==='login'?{...source,status:'partial',message:'startup.partial',count:4}:source)
  }
  return catalog
}
