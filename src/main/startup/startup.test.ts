import {afterEach,describe,expect,it,vi} from 'vitest'
import {mkdtemp,mkdir,readFile,rm,writeFile,symlink} from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import {macStartup,macLoginReader,backgroundRecords,disabledServices,launchTarget} from './macos'
import {macStartupSettingsUrl} from './macos-compat'
import {linuxStartup,desktopFields,hiddenDesktop} from './linux'
import {baseItem,digest,command} from './common'
import {encodePowershell,startupWindowsProgram} from './windows'
import {windowsStartupScript} from './windows-script'
import {gunzipSync} from 'node:zlib'
import {runInNewContext} from 'node:vm'
import type {AppLanguage} from '../../shared/app-settings'
import * as physicalFs from '../physical-fs'
const fixtures:string[]=[]
async function fixture():Promise<string>{const root=await mkdtemp(path.join(os.tmpdir(),'diskcollie-startup-test-'));fixtures.push(root);return root}
afterEach(async()=>{await Promise.all(fixtures.splice(0).map(root=>rm(root,{recursive:true,force:true})))})
describe('startup source semantics',()=>{
  it('reads each login item in one native property call and retains isolated-property fallbacks',()=>{
    const properties=vi.fn(()=>({name:'Readable',path:'/Applications/Readable.app',hidden:true}))
    const broken={properties:()=>{throw new Error('Unavailable properties')},name:()=> 'Broken',path:()=>{throw new Error('Unresolved alias')},hidden:()=>false}
    const result=runInNewContext(macLoginReader+';run()', {Application:()=>({loginItems:()=>[{properties},broken]})})
    expect(JSON.parse(result)).toEqual([{name:'Readable',path:'/Applications/Readable.app',hidden:true},{name:'Broken',hidden:false}])
    expect(properties).toHaveBeenCalledTimes(1)
  })
  it('isolates failed native property reads while preserving deletion errors and the saved hidden setting',async()=>{
    const root=await fixture(),target=path.join(root,'program');await writeFile(target,'owned program')
    const readable={name:()=> 'Readable login',path:()=>target,hidden:()=>true},broken={name:()=> 'Unreadable login',path:()=>{throw new Error('Unresolved alias')},hidden:()=>{throw new Error('Missing property')}}
    let rows=[readable,broken],failDelete=false
    const app={loginItems:()=>rows,delete:vi.fn((item:typeof readable)=>{if(failDelete)throw new Error('Native deletion denied');rows=rows.filter(row=>row!==item)})}
    const folders=vi.spyOn(physicalFs,'readdir').mockResolvedValue([] as any)
    const run:typeof command=async(_file,args)=>{
      if(args[3]?.includes("Application('System Events')"))return runInNewContext(args[3]+';run(argv)',{Application:()=>app,argv:args.slice(4)})||''
      return args[0]==='-l'?'[]':''
    }
    try{
      const result=await macStartup({home:root,profile:root,uid:501,run,trash:async()=>{throw new Error('Login changes never delete files')}}).scan()
      expect(result.records.map(record=>record.item.name)).toEqual(['Readable login','Unreadable login'])
      const record=result.records[0]
      expect(await record.validate()).toBe(record.signature)
      await record.change('disable')
      expect(rows).toEqual([broken]);expect(app.delete).toHaveBeenCalledTimes(1)
      expect(JSON.parse(await readFile(path.join(root,'disabled-login-items.json'),'utf8'))).toEqual([{name:'Readable login',path:target,hidden:true}])
      const disabled=await record.readBack!()
      expect(disabled?.item.state).toBe('disabled')
      expect(await disabled!.validate()).toBe(disabled!.signature)
      await disabled!.change('remove')
      expect(await disabled!.readBack!()).toBeNull()
      expect(await readFile(target,'utf8')).toBe('owned program')
      rows=[readable,broken];failDelete=true
      await expect(record.change('remove')).rejects.toThrow('Native deletion denied')
      expect(rows).toContain(readable);expect(await readFile(target,'utf8')).toBe('owned program')
    }finally{folders.mockRestore()}
  })
  it('keeps readable sources and unresolved login items when System Events returns missing or non-string paths',async()=>{
    const root=await fixture(),directory=path.join(root,'Library/LaunchAgents'),file=path.join(directory,'dev.fixture.plist'),target=path.join(root,'program'),data={Label:'dev.fixture',Program:target}
    await mkdir(directory,{recursive:true});await writeFile(file,JSON.stringify(data));await writeFile(target,'owned program')
    const folders=vi.spyOn(physicalFs,'readdir').mockImplementation(async(location)=>String(location)===directory?['dev.fixture.plist'] as any:[])
    const run=vi.fn<typeof command>(async(fileName,args)=>{
      if(fileName==='/bin/launchctl'||args[0]==='-e')return ''
      if(args[3]?.includes("Application('System Events')"))return JSON.stringify([{name:'Readable login',path:target,hidden:true},{name:'Missing alias',path:null},{name:'Unavailable alias',path:{missing:true}},null,{}])
      return JSON.stringify([{path:file,data}])
    })
    try{
      const result=await macStartup({home:root,profile:root,uid:501,run,trash:async()=>{throw new Error('Read-only scan')}}).scan()
      expect(result.records.map(record=>record.item.name)).toEqual(['dev.fixture','Readable login','Missing alias','Unavailable alias'])
      expect(result.records.find(record=>record.item.name==='Readable login')!.item).toMatchObject({state:'enabled',canToggle:true})
      expect(result.records.filter(record=>/alias/.test(record.item.name)).map(record=>record.item)).toEqual(expect.arrayContaining([
        expect.objectContaining({name:'Missing alias',state:'unknown',access:'settings',canToggle:false,canRemove:false}),
        expect.objectContaining({name:'Unavailable alias',state:'unknown',access:'settings',canToggle:false,canRemove:false})
      ]))
      expect(result.coverage).toContainEqual({source:'login',status:'partial',message:'startup.partial',count:3})
      const readable=result.records.find(record=>record.item.name==='Readable login')!
      expect(await readable.validate()).toBe(readable.signature)
      run.mockResolvedValueOnce(JSON.stringify([{name:'Missing alias',path:null},{name:'Unavailable alias',path:null}]))
      expect(await readable.validate()).not.toBe(readable.signature)
      run.mockResolvedValueOnce(JSON.stringify([{name:'Missing alias',path:null},{name:'Unavailable alias',path:null}]))
      expect(await readable.readBack!()).toBeNull()
      run.mockResolvedValueOnce(JSON.stringify([{name:'Readable login',path:null}]))
      await expect(readable.readBack!()).rejects.toThrow('startup.loginIncomplete')
      run.mockResolvedValueOnce(JSON.stringify([null]))
      await expect(readable.validate()).rejects.toThrow('startup.loginIncomplete')
      run.mockResolvedValueOnce(JSON.stringify([{name:'New unknown alias',path:null}]))
      await expect(readable.readBack!()).rejects.toThrow('startup.loginIncomplete')
      await writeFile(path.join(root,'disabled-login-items.json'),JSON.stringify([{name:'Previously disabled',path:path.join(root,'saved-program'),hidden:true}]))
      const refreshed=await macStartup({home:root,profile:root,uid:501,run,trash:async()=>{throw new Error('Read-only scan')}}).scan()
      expect(refreshed.records.find(record=>record.item.name==='Previously disabled')!.item).toMatchObject({state:'unknown',access:'settings',canToggle:false,canRemove:false})
    }finally{folders.mockRestore()}
  })
  it.each(['null','{}','invalid JSON'])('reports an unreadable login source for native output %s without failing the scan',async(output)=>{
    const root=await fixture(),folders=vi.spyOn(physicalFs,'readdir').mockResolvedValue([] as any)
    const run=vi.fn<typeof command>(async(_file,args)=>args[3]?.includes("Application('System Events')")?output:args[0]==='-l'?'[]':'')
    try{
      const result=await macStartup({home:root,profile:root,uid:501,run,darwinRelease:'25.6.0',trash:async()=>{throw new Error('Read-only scan')}}).scan()
      expect(result.coverage).toContainEqual({source:'login',status:'unavailable',message:'startup.loginInvalid',count:0})
    }finally{folders.mockRestore()}
  })
  it.each([['20.6.0',false],['21.6.0',false],['22.0.0',true],['25.6.0',true]] as const)('limits the modern background read on Darwin %s to supported systems',async(darwinRelease,supported)=>{
    const root=await fixture(),folders=vi.spyOn(physicalFs,'readdir').mockResolvedValue([] as any)
    const run=vi.fn<typeof command>(async(_file,args)=>args[0]==='-l'?'[]':'')
    try{
      const result=await macStartup({home:root,profile:root,uid:501,run,darwinRelease,trash:async()=>{throw new Error('Read-only scan')}}).scan()
      expect(run.mock.calls.filter(([,args])=>args[0]==='-e')).toHaveLength(supported?1:0)
      expect(result.coverage).toContainEqual({source:'background',status:supported?'complete':'unavailable',message:supported?'':'startup.backgroundUnsupported',count:0})
      expect(result.coverage.find(source=>source.source==='login')!.status).toBe('complete')
      expect(macStartupSettingsUrl('startup',darwinRelease)).toBe(supported?'x-apple.systempreferences:com.apple.LoginItems-Settings.extension':'x-apple.systempreferences:com.apple.preferences.users?startupItemsPref')
      expect(macStartupSettingsUrl('automation',darwinRelease)).toBe('x-apple.systempreferences:com.apple.preference.security?Privacy_Automation')
    }finally{folders.mockRestore()}
  })
  it('retains normal launch results when background scan authorization is cancelled',async()=>{
    const root=await fixture(),directory=path.join(root,'Library/LaunchAgents'),file=path.join(directory,'dev.fixture.plist'),target=path.join(root,'program'),data={Label:'dev.fixture',Program:target}
    await mkdir(directory,{recursive:true});await writeFile(file,JSON.stringify(data));await writeFile(target,'owned program')
    const folders=vi.spyOn(physicalFs,'readdir').mockImplementation(async(location)=>String(location)===directory?['dev.fixture.plist'] as any:[])
    const run=vi.fn<typeof command>(async(command,args)=>{
      if(command==='/bin/launchctl')return ''
      if(command==='/usr/bin/osascript'&&args[0]==='-e')throw new Error('User cancelled (-128)')
      if(args[3]?.includes("Application('System Events')"))return '[]'
      return JSON.stringify([{path:file,data}])
    })
    try{
      const result=await macStartup({home:root,profile:root,uid:501,run,darwinRelease:'25.6.0',trash:async()=>{throw new Error('Read-only scan')}}).scan()
      expect(result.records).toHaveLength(1)
      expect(result.records[0].item).toMatchObject({name:'dev.fixture',state:'enabled',target})
      expect(result.coverage).toContainEqual({source:'background',status:'unavailable',message:'startup.backgroundCancelled',count:0})
      expect(run.mock.calls.some(([command])=>command==='/usr/bin/sfltool')).toBe(false)
      expect(run.mock.calls.filter(([,args])=>args[0]==='-e')).toHaveLength(1)
    }finally{folders.mockRestore()}
  })
  it.skipIf(process.platform==='win32')('uses localized app names for main and nested startup helpers, preserving native identities when language changes',async()=>{
    const root=await fixture(),app=path.join(root,'Thunder.app'),directory=path.join(root,'Library/LaunchAgents'),main=path.join(app,'Contents/MacOS/main'),helper=path.join(app,'Contents/Library/LoginItems/Helper.app/Contents/MacOS/helper')
    await mkdir(directory,{recursive:true});await mkdir(path.dirname(main),{recursive:true});await mkdir(path.dirname(helper),{recursive:true});await mkdir(path.join(app,'Contents/Resources'),{recursive:true})
    await writeFile(main,'owned main');await writeFile(helper,'owned helper')
    await writeFile(path.join(app,'Contents/Info.plist'),JSON.stringify({CFBundleName:'Thunder',CFBundleDisplayName:'Thunder'}))
    await writeFile(path.join(app,'Contents/Resources/InfoPlist.strings'),JSON.stringify({CFBundleDisplayName:'(null)',CFBundleName:'迅雷'}))
    for(const [name,program] of [['main',main],['helper',helper]])await writeFile(path.join(directory,`dev.fixture.${name}.plist`),JSON.stringify({Label:`dev.fixture.${name}`,Program:program}))
    const run=vi.fn<typeof command>(async(file,args)=>file==='/usr/bin/osascript'?JSON.stringify(await Promise.all(args.slice(4).map(async file=>{try{return {path:file,data:JSON.parse(await readFile(file,'utf8'))}}catch{return {path:file,data:null}}}))):'')
    let language:AppLanguage='zh-CN'
    const adapter=macStartup({home:root,profile:root,fixture:root,uid:501,run,language:()=>language,trash:async()=>{throw new Error('Read-only fixture')}})
    const chinese=(await adapter.scan()).records
    expect(chinese.map(record=>record.item.owner)).toEqual(['迅雷','迅雷'])
    expect(new Set(chinese.map(record=>record.item.ownerId)).size).toBe(1)
    language='en-US';const english=(await adapter.scan()).records
    expect(english.map(record=>record.item.owner)).toEqual(['Thunder','Thunder'])
    expect(english.map(record=>[record.key,record.signature,record.item.target])).toEqual(chinese.map(record=>[record.key,record.signature,record.item.target]))
    expect(run.mock.calls.filter(([file])=>file==='/usr/bin/osascript')).toHaveLength(4)
  })
  it('removes native null placeholders before choosing names, owners and publishers',()=>{
    expect(baseItem({name:'(null)',kind:'background',owner:'null',publisher:'<null>',description:'undefined',configuration:'/Library/LaunchAgents/dev.worker.plist'})).toMatchObject({name:'dev.worker.plist',owner:'',publisher:'',description:'',issue:'startup.stateUnavailable'})
    const [row]=backgroundRecords('Records for UID 501 :\n#1:\n Name: (null)\n Developer Name: null\n Identifier: dev.worker\n URL: (null)\n Disposition: [enabled, allowed]',501)
    expect(row).toMatchObject({name:'dev.worker',publisher:'',url:'',state:'enabled'})
  })
  it('reads launchctl boolean and word overrides without equating loaded with enabled',()=>{
    expect([...disabledServices('"a" => true\n"b" => false\n"c" => disabled\n"d" => enabled')]).toEqual([['a',true],['b',false],['c',true],['d',false]])
    expect(launchTarget({ProgramArguments:['/bin/sh','/Users/owner/start.sh']})).toBe('/Users/owner/start.sh')
    expect(launchTarget({ProgramArguments:['/bin/sh','-c','echo /missing'] })).toBe('/bin/sh')
    expect(launchTarget({ProgramArguments:['/opt/tools/node','/Users/owner/missing-main.js']})).toBe('/Users/owner/missing-main.js')
    expect(launchTarget({ProgramArguments:['/usr/bin/env','PATH=/usr/bin','node','/Users/owner/missing-main.js']})).toBe('/Users/owner/missing-main.js')
    expect(launchTarget({ProgramArguments:['/usr/bin/env','-S','node /Users/owner/main.js']})).toBe('/usr/bin/env')
    expect(launchTarget({ProgramArguments:['relative-program']})).toBe('')
  })
  it('parses background records for the current user and machine without inventing missing states',()=>{
    const text='Records for UID 501 :\n#1:\n Name: Mail helper\n Type: login item\n Disposition: [enabled, allowed, visible]\n Identifier: mail.helper\n URL: file:///Applications/Mail%20Client.app/\n#2:\n Name: Disabled helper\n Disposition: [allowed, visible]\n Identifier: disabled\nRecords for UID 502 :\n#1:\n Name: Other user\n Disposition: [enabled, allowed]\nRecords for UID -2 :\n#1:\n Name: Machine helper\n Identifier: machine\n'
    const rows=backgroundRecords(text,501)
    expect(rows.map(row=>[row.name,row.state])).toEqual([['Mail helper','enabled'],['Disabled helper','disabled'],['Machine helper','unknown']])
    expect(rows[0].url).toContain('Mail%20Client')
  })
  it('toggles an owned launch registration using overrides, preserves the program and rejects changed configuration fingerprints',async()=>{
    const root=await fixture(),directory=path.join(root,'Library/LaunchAgents'),target=path.join(root,'owned-program'),config=path.join(directory,'dev.fixture.worker.plist'),overrides=new Map<string,boolean>()
    await mkdir(directory,{recursive:true});await writeFile(target,'owned program')
    const data={Label:'dev.fixture.worker',Program:target,RunAtLoad:true};await writeFile(config,JSON.stringify(data))
    const run=vi.fn<typeof command>(async(file,args)=>{
      if(file==='/usr/bin/osascript')return JSON.stringify(await Promise.all(args.slice(4).map(async file=>({path:file,data:JSON.parse(await readFile(file,'utf8'))}))))
      if(args[0]==='print-disabled')return [...overrides].map(([label,disabled])=>`"${label}" => ${disabled}`).join('\n')
      if(args[0]==='list')return 'PID Status Label\n- 0 dev.fixture.worker\n'
      if(args[0]==='disable'||args[0]==='enable'){overrides.set(args[1].split('/').at(-1)!,args[0]==='disable');return ''}
      throw new Error('Unexpected fixture command')
    })
    const trash=vi.fn(async(file:string)=>{await rm(file)})
    const adapter=macStartup({home:root,profile:path.join(root,'profile'),fixture:root,uid:501,run,trash})
    let record=(await adapter.scan()).records[0]
    expect(record.item).toMatchObject({state:'enabled',running:false,canToggle:true,canRemove:true,orphan:false})
    expect(await record.validate()).toBe(record.signature)
    await record.change('disable');expect(await readFile(config,'utf8')).toBe(JSON.stringify(data))
    expect(await readFile(target,'utf8')).toBe('owned program')
    record=(await adapter.scan()).records[0];expect(record.item.state).toBe('disabled');expect(await record.validate()).toBe(record.signature)
    await record.change('enable');record=(await adapter.scan()).records[0];expect(record.item.state).toBe('enabled')
    await writeFile(config,JSON.stringify({...data,Program:'/different'}));expect(await record.validate()).not.toBe(record.signature)
    await writeFile(config,JSON.stringify(data));record=(await adapter.scan()).records[0];await record.change('remove')
    expect(trash).toHaveBeenCalledWith(config);expect(await readFile(target,'utf8')).toBe('owned program')
  })
  it('snapshots a launch alias and removes the alias while preserving its target configuration',async()=>{
    const root=await fixture(),directory=path.join(root,'Library/LaunchAgents'),config=path.join(directory,'dev.fixture.link.plist'),real=path.join(root,'outside.plist'),program=path.join(root,'program')
    await mkdir(directory,{recursive:true});await writeFile(program,'owned program');await writeFile(real,JSON.stringify({Label:'dev.fixture.link',Program:program}));await symlink(real,config)
    const run:typeof command=async(file,args)=>file==='/usr/bin/osascript'?JSON.stringify([{path:config,data:JSON.parse(await readFile(real,'utf8'))}]):''
    const adapter=macStartup({home:root,profile:root,fixture:root,uid:501,run,trash:async file=>rm(file)})
    const [record]=(await adapter.scan()).records
    expect(record.item.canToggle).toBe(true);expect(record.item.canRemove).toBe(true)
    expect(await record.validate()).toBe(record.signature)
    await record.change('remove')
    expect(JSON.parse(await readFile(real,'utf8')).Program).toBe(program);expect(await readFile(program,'utf8')).toBe('owned program')
  })
  it('reads back only the selected launch source after toggling/removal, with fresh rollback state and no osascript or sfltool probes',async()=>{
    const root=await fixture(),directory=path.join(root,'Library/LaunchAgents'),config=path.join(directory,'dev.fixture.worker.plist'),program=path.join(root,'program')
    await mkdir(directory,{recursive:true});await writeFile(program,'owned executable');await writeFile(config,JSON.stringify({Label:'dev.fixture.worker',Program:program}))
    let disabled=false,discovered=false,trashFails=false
    const run=vi.fn<typeof command>(async(file,args)=>{
      if(file==='/usr/bin/osascript'&&!discovered)return JSON.stringify([{path:config,data:JSON.parse(await readFile(config,'utf8'))}])
      if(file!=='/bin/launchctl')throw new Error('Unexpected permission probe: '+file)
      if(args[0]==='print-disabled')return '"dev.fixture.worker" => '+disabled
      if(args[0]==='list')return ''
      disabled=args[0]==='disable';return ''
    })
    const adapter=macStartup({home:root,profile:root,fixture:root,uid:501,run,trash:async file=>{if(trashFails)throw new Error('Trash failed');await rm(file)}})
    let [record]=(await adapter.scan()).records;discovered=true;run.mockClear()
    await record.change('disable');record=(await record.readBack!())!
    expect(record.item.state).toBe('disabled');expect(await record.validate()).toBe(record.signature)
    trashFails=true;await expect(record.change('remove')).rejects.toThrow('Trash failed');expect(disabled).toBe(true)
    await record.change('enable');record=(await record.readBack!())!
    expect(record.item.state).toBe('enabled');expect(await record.validate()).toBe(record.signature)
    await expect(record.change('remove')).rejects.toThrow('Trash failed');expect(disabled).toBe(false)
    trashFails=false;await record.change('remove');expect(await record.readBack!()).toBeNull()
    expect(run.mock.calls.every(([file])=>file==='/bin/launchctl')).toBe(true)
    expect(await readFile(program,'utf8')).toBe('owned executable')
  })
  it('does not treat a surviving broken alias or changed definition as a verified removal',async()=>{
    const root=await fixture(),directory=path.join(root,'Library/LaunchAgents'),config=path.join(directory,'dev.fixture.link.plist'),real=path.join(root,'outside.plist')
    await mkdir(directory,{recursive:true});await writeFile(real,JSON.stringify({Label:'dev.fixture.link',Program:'/missing'}));await symlink(real,config)
    const run:typeof command=async(file)=>file==='/usr/bin/osascript'?JSON.stringify([{path:config,data:JSON.parse(await readFile(real,'utf8'))}]):''
    const [record]=(await macStartup({home:root,profile:root,fixture:root,uid:501,run,trash:async file=>rm(file)}).scan()).records
    await writeFile(real,'changed definition');await expect(record.readBack!()).rejects.toThrow('startup.changed')
    await rm(real);await expect(record.readBack!()).rejects.toMatchObject({code:'ENOENT'})
    await rm(config);expect(await record.readBack!()).toBeNull()
  })
  it('binds only manageable machine records to one batch and reuses original snapshots safely across rescans',async()=>{
    const root=await fixture(),directory=path.join(root,'Library/LaunchDaemons'),files=['dev.fixture.first','dev.fixture.second','com.apple.protected'].map(label=>path.join(directory,label+'.plist'))
    await mkdir(directory,{recursive:true})
    for(const file of files)await writeFile(file,JSON.stringify({Label:path.basename(file,'.plist'),Program:path.join(root,'missing-program')}))
    const run=vi.fn<typeof command>(async(file,args)=>{
      if(file==='/usr/bin/osascript'&&args[0]==='-l')return JSON.stringify(await Promise.all(args.slice(4).map(async file=>({path:file,data:JSON.parse(await readFile(file,'utf8'))}))))
      if(file==='/usr/bin/osascript'&&args[0]==='-e'){await Promise.all(files.slice(0,2).map(file=>rm(file)));return 'DiskCollieStartupResult:0:ok\nDiskCollieStartupResult:1:ok\n'}
      if(file==='/bin/launchctl')return ''
      throw new Error('Unexpected permission probe')
    })
    const adapter=macStartup({home:root,profile:root,fixture:root,uid:501,run,trash:async()=>{throw new Error('Machine config uses authorized batch')}})
    const first=await adapter.scan(),manageable=first.records.filter(record=>record.item.canRemove),protectedItem=first.records.find(record=>record.item.access==='protected')!
    expect(manageable).toHaveLength(2);expect(manageable.every(record=>record.batch===manageable[0].batch)).toBe(true);expect(protectedItem.batch).toBeUndefined()
    await adapter.scan();run.mockClear()
    await expect(manageable[0].batch!.apply([protectedItem],'remove')).rejects.toThrow('startup.readonly')
    expect((await manageable[0].batch!.apply(manageable,'remove')).every(result=>result.error===null)).toBe(true)
    expect(run.mock.calls.filter(([file])=>file==='/usr/bin/osascript')).toHaveLength(1)
    expect(await Promise.all(manageable.map(record=>record.readBack!()))).toEqual([null,null])
    expect(await readFile(protectedItem.item.configuration,'utf8')).toContain('com.apple.protected')
  })
  it('retains desktop keys, applies user overrides, and never deletes an executable',async()=>{
    const root=await fixture(),directory=path.join(root,'autostart'),target=path.join(root,'program'),file=path.join(directory,'fixture.desktop')
    await mkdir(directory);await writeFile(target,'owned executable')
    const source=`[Desktop Entry]\nType=Application\nName=Fixture\nExec="${target}" --flag\nOnlyShowIn=GNOME;\nX-Custom=retain\n[Other]\nHidden=retain\n`
    await writeFile(file,source)
    const adapter=linuxStartup({home:root,profile:root,fixture:root,env:{XDG_CURRENT_DESKTOP:'GNOME'},trash:async file=>rm(file)})
    let [record]=(await adapter.scan()).records
    expect(record.item.state).toBe('enabled');await record.change('disable')
    expect(desktopFields(await readFile(file,'utf8'))).toMatchObject({Hidden:'true','X-Custom':'retain'})
    expect(await readFile(file,'utf8')).toContain('[Other]\nHidden=retain')
    ;[record]=(await adapter.scan()).records;expect(record.item.state).toBe('disabled');await record.change('enable')
    ;[record]=(await adapter.scan()).records;expect(record.item.state).toBe('enabled');await record.change('remove')
    expect(await readFile(target,'utf8')).toBe('owned executable')
    expect(()=>hiddenDesktop('[Not Desktop]\nName=x',true)).toThrow('startup.invalid')
  })
  it('canonicalizes native snapshots independently of PowerShell object property order',()=>{
    expect(digest({state:1,data:{x:2,y:3}})).toBe(digest({data:{y:3,x:2},state:1}))
    expect(digest({state:1})).not.toBe(digest({state:2}))
  })
  it('packs the complete fixed Windows adapter below the native command-line limit without truncating its program',()=>{
    const encoded=encodePowershell(windowsStartupScript),wrapper=Buffer.from(encoded,'base64').toString('utf16le'),packed=/FromBase64String\('([^']+)'\)/.exec(wrapper)![1]
    expect(encoded.length).toBeLessThan(30000)
    expect(gunzipSync(Buffer.from(packed,'base64')).toString('utf8')).toBe(windowsStartupScript)
    for(const pickKind of ['registry','folder','task','service']){
      const request={mode:'change',pickKind,pickKey:'owned fixture',action:'disable',expected:{data:'owned value',state:'enabled'}}
      const single=encodePowershell(startupWindowsProgram(request))
      expect(encodePowershell(`Start-Process powershell.exe -Verb RunAs -ArgumentList @('-EncodedCommand','${single}') -Wait`).length).toBeLessThan(30000)
    }
  })
})
