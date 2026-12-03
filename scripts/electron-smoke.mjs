import {verifyProjectDirectoryElectron} from './project-directory-smoke.mjs'
import {verifyElectronSecurity} from './security-electron-smoke.mjs'
import {verifyResourceEfficiency} from './resource-efficiency-smoke.mjs'
import {verifyRestartUpdateElectron} from './update-smoke.mjs'
import {verifyFileActionsElectron} from './file-actions-smoke.mjs'
import {verifyApplicationDataElectron} from './application-data-smoke.mjs'
import {startupFixture,verifyStartupFixture} from './startup-electron-smoke.mjs'
import {acknowledgeMessage} from './message-smoke.mjs'
import { mkdtempSync, rmSync, writeFileSync, existsSync, readFileSync, mkdirSync, realpathSync, copyFileSync, readdirSync, lstatSync } from 'node:fs'
import { tmpdir, homedir } from 'node:os'
import path from 'node:path'
import { spawn,execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
const samePath=(left,right)=>process.platform==='win32'?path.resolve(left).toLowerCase()===path.resolve(right).toLowerCase():path.resolve(left)===path.resolve(right)
import { _electron as electronLauncher } from 'playwright-core'
import { verifyProviderKeyEditing } from './provider-key-smoke.mjs'
const {DatabaseSync}=createRequire(import.meta.url)('node:sqlite')
const {createPackage}=createRequire(import.meta.url)('@electron/asar')
const smokePrivacyRoot=realpathSync.native(mkdtempSync(path.join(tmpdir(),'diskcollie-privacy-electron-')))
function privacyFixture(){
  const now=Date.now(),times=[now-10*86400000,now-300000,now+86400000],chromeTime=(value)=>(BigInt(value)+11644473600000n)*1000n
  const roots=process.platform==='darwin'?['Library/Application Support/Google/Chrome','Library/Application Support/Microsoft Edge','Library/Application Support/Vivaldi']:process.platform==='win32'?['AppData/Local/Google/Chrome/User Data','AppData/Local/Microsoft/Edge/User Data','AppData/Local/Vivaldi/User Data']:['.config/google-chrome','.config/microsoft-edge','.config/vivaldi']
  const write=(relative,value)=>{const filename=path.join(smokePrivacyRoot,relative);mkdirSync(path.dirname(filename),{recursive:true});writeFileSync(filename,value);return filename}
  const databases=roots.map((root)=>{
    const filename=path.join(smokePrivacyRoot,root,'Default/History');mkdirSync(path.dirname(filename),{recursive:true});const database=new DatabaseSync(filename)
    database.exec('CREATE TABLE urls(id INTEGER PRIMARY KEY,url TEXT,title TEXT,last_visit_time INTEGER,visit_count INTEGER,typed_count INTEGER);CREATE TABLE visits(id INTEGER PRIMARY KEY,url INTEGER,visit_time INTEGER,from_visit INTEGER,opener_visit INTEGER,transition INTEGER);CREATE TABLE keyword_search_terms(keyword_id INTEGER,url_id INTEGER,term TEXT);CREATE TABLE downloads(id INTEGER PRIMARY KEY,target_path TEXT,start_time INTEGER);CREATE TABLE downloads_url_chains(id INTEGER,chain_index INTEGER,url TEXT);CREATE TABLE clusters_and_visits(cluster_id INTEGER,visit_id INTEGER,score REAL,PRIMARY KEY(cluster_id,visit_id)) WITHOUT ROWID;CREATE TABLE meta(key TEXT,value TEXT);INSERT INTO meta VALUES(\'fixture\',\'retain\')')
    for(const [index,time] of times.entries()){const id=index+1;database.prepare('INSERT INTO urls VALUES(?,?,?,?,1,1)').run(id,`https://fixture${id}.example/`,['Old synthetic visit','Recent synthetic visit','Future synthetic visit'][index],chromeTime(time));database.prepare('INSERT INTO visits VALUES(?,?,?,0,0,1)').run(id,id,chromeTime(time));database.prepare('INSERT INTO keyword_search_terms VALUES(?,?,?)').run(id,id,`Synthetic search ${id}`);database.prepare('INSERT INTO downloads VALUES(?,?,?)').run(id,path.join(smokePrivacyRoot,`download-${id}.zip`),chromeTime(time));database.prepare('INSERT INTO downloads_url_chains VALUES(?,0,?)').run(id,`https://downloads.fixture/${id}`)}
    database.exec('INSERT INTO clusters_and_visits VALUES(1,1,0.5),(2,2,0.7),(3,3,0.9)');database.close()
    const cookies=new DatabaseSync(path.join(path.dirname(filename),'Cookies'));cookies.exec('CREATE TABLE cookies(host_key TEXT,last_access_utc INTEGER,name TEXT,value TEXT,encrypted_value BLOB)');cookies.prepare('INSERT INTO cookies VALUES(?,?,?,?,?)').run('.fixture.example',chromeTime(times[1]),'SECRET_COOKIE_NAME','SECRET_COOKIE_VALUE',Buffer.from('SECRET_ENCRYPTED_COOKIE'));cookies.close()
    const logins=new DatabaseSync(path.join(path.dirname(filename),'Login Data'));logins.exec('CREATE TABLE logins(id INTEGER PRIMARY KEY,origin_url TEXT,username_value TEXT,password_value BLOB)');logins.prepare('INSERT INTO logins VALUES(1,?,?,?)').run('https://SECRET_USER:SECRET_PASS@fixture.example/login?token=SECRET_TOKEN','SECRET_USERNAME',Buffer.from('SECRET_PASSWORD'));logins.close()
    write(path.relative(smokePrivacyRoot,path.join(path.dirname(filename),'Bookmarks')),JSON.stringify({roots:{bookmark_bar:{children:[{url:'https://fixture2.example/'}]}}}))
    write(path.relative(smokePrivacyRoot,path.join(path.dirname(filename),'Preferences')),JSON.stringify({profile:{name:'Owned smoke profile'},session:{restore_on_startup:1}}))
    return filename
  })
  const download=write('download-2.zip','owned downloaded payload'),document=write('Documents/Synthetic Recent.txt','owned recent document')
  const codeRoot=process.platform==='darwin'?'Library/Application Support/Code':process.platform==='win32'?'AppData/Roaming/Code':'.config/Code'
  const edit=write(path.join(codeRoot,'User/History/owned-entry.json'),'owned edit activity'),settings=write(path.join(codeRoot,'User/settings.json'),'{"editor.fontSize":14}')
  const shell=process.platform==='win32'?null:write('.zsh_history',times.map((time,index)=>`: ${Math.floor(time/1000)}:0;echo synthetic-${index+1}\n`).join(''))
  const recent=process.platform==='darwin'?path.join(smokePrivacyRoot,'Library/Application Support/com.apple.sharedfilelist/com.apple.LSSharedFileList.RecentDocuments.sfl4'):null
  if(recent){mkdirSync(path.dirname(recent),{recursive:true});const script=String.raw`ObjC.import('Foundation');function run(argv){var root=$.NSMutableDictionary.alloc.init;var items=$.NSMutableArray.alloc.init;var item=$.NSMutableDictionary.alloc.init;item.setObjectForKey($('Synthetic Recent.txt'),$('Name'));var bookmark=$.NSURL.fileURLWithPath($(argv[1])).bookmarkDataWithOptionsIncludingResourceValuesForKeysRelativeToURLError(0,undefined,undefined,Ref());item.setObjectForKey(bookmark,$('Bookmark'));items.addObject(item);root.setObjectForKey(items,$('items'));root.setObjectForKey($({retained:'owned metadata'}),$('properties'));if(!$.NSKeyedArchiver.archiveRootObjectToFile(root,$(argv[0])))throw Error('Cannot create owned recent fixture');return 'created'}`;execFileSync('/usr/bin/osascript',['-l','JavaScript','-e',script,recent,document],{timeout:15000,stdio:'pipe'})}
  return {databases,download,document,edit,settings,shell,recent}
}
function privacyQuery(filename,sql){const database=new DatabaseSync(filename,{readOnly:true});try{return database.prepare(sql).all().map((row)=>({...row}))}finally{database.close()}}
async function waitPrivacy(page){await page.locator('.privacy-page').waitFor();await page.waitForFunction(()=>{const range=document.querySelector('.privacy-page .privacy-range select');return range&&!range.disabled},{},{timeout:90000})}
async function sourceSection(page,name){const section=page.locator('.privacy-source').filter({has:page.getByText(name,{exact:true})});const toggle=section.locator('.privacy-source-toggle');if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();return section}
async function verifyPrivacyFixture(page,owned){
  const rules=await page.evaluate(()=>window.diskCollie.storagePrivacyScan('all'))
  const eligible=rules.filter((item)=>item.kind==='history'&&item.capability==='ready'&&item.count===2&&!item.browserRunning)
  assert(eligible.length,'An owned browser fixture must be available without bypassing the browser-running guard')
  const browser=eligible[0],sourceName=browser.source.name,browserPath=browser.path
  assert(browserPath.startsWith(smokePrivacyRoot+path.sep))
  const credentialRules=rules.filter((item)=>item.source.key===browser.source.key&&['cookies','passwords'].includes(item.kind))
  for(const item of credentialRules){const preview=await page.evaluate(id=>window.diskCollie.storagePrivacyPreview({id,offset:0}),item.id);assert(preview.records.length);assert(!JSON.stringify(preview).includes('SECRET'),'Credential previews must expose only sites and counts')}
  const blocked=rules.find((item)=>item.kind==='history'&&item.browserRunning&&item.capability==='ready')
  if(blocked){const denied=await page.evaluate(id=>window.diskCollie.storagePrivacyClean({ids:[id],skipRunning:false}).then(()=>false,()=>true),blocked.id);assert(denied,'Running browser stores must be blocked before any cleanup')}
  await page.locator('.nav-button[title="隐私清理"]').click();await waitPrivacy(page)
  assert.equal(await page.locator('.privacy-categories button').count(),4);assert.equal(await page.locator('.privacy-record-row input:checked').count(),0)
  await page.getByRole('combobox',{name:'清理时间范围'}).selectOption('hour');await waitPrivacy(page)
  let source=await sourceSection(page,sourceName),history=source.locator('[data-privacy-kind="history"]')
  assert.equal(await history.locator('.privacy-record-stat b').innerText(),'1')
  await history.locator('.privacy-type-action').click();await page.locator('.privacy-record-item').first().waitFor();assert.match(await page.locator('.privacy-preview-scroll').innerText(),/Recent synthetic visit/);assert(!/Old synthetic visit|Future synthetic visit/.test(await page.locator('.privacy-preview-scroll').innerText()));await page.getByRole('dialog').getByRole('button',{name:'关闭',exact:true}).click()
  await page.getByRole('combobox',{name:'清理时间范围'}).selectOption('all');await waitPrivacy(page);source=await sourceSection(page,sourceName)
  for(const kind of ['history','search','downloads']){const row=source.locator(`[data-privacy-kind="${kind}"]`);assert.equal(await row.locator('.privacy-record-stat b').innerText(),'2');await row.locator('input').check()}
  await page.locator('.privacy-categories button').nth(2).click();const code=await sourceSection(page,'Visual Studio Code');const editorRunning=rules.find(item=>item.kind==='app-edit-history')?.browserRunning;if(!editorRunning)await code.locator('[data-privacy-kind="app-edit-history"] input').check();else assert(await page.evaluate(id=>window.diskCollie.storagePrivacyClean({ids:[id],skipRunning:false}).then(()=>false,()=>true),rules.find(item=>item.kind==='app-edit-history').id),'Running editor data must remain protected')
  let selected=editorRunning?3:4,traces=editorRunning?6:7
  await page.locator('.privacy-categories button').nth(3).click()
  if(owned.shell){await page.locator('[data-privacy-kind="shell-history"] input').check();selected++;traces+=2}
  if(owned.recent){await page.locator('[data-privacy-kind="recent-documents"] input').check();selected++;traces++}
  // Clipboard is the actual OS clipboard even in a fixture session; never select it.
  assert.equal(await page.locator('[data-privacy-kind="clipboard"] input:checked').count(),0)
  await page.getByRole('button',{name:'清理所选项目',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'取消',exact:true}).click();assert.equal(privacyQuery(browserPath,'SELECT COUNT(*) AS count FROM visits')[0].count,3);assert(existsSync(owned.edit))
  await page.getByRole('button',{name:'清理所选项目',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'清理所选项目',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'完成',exact:true}).click()
  assert.deepEqual(privacyQuery(browserPath,'SELECT id FROM visits'),[{id:3}]);assert.deepEqual(privacyQuery(browserPath,'SELECT term FROM keyword_search_terms'),[{term:'Synthetic search 3'}]);assert.deepEqual(privacyQuery(browserPath,'SELECT id FROM downloads'),[{id:3}]);assert.deepEqual(privacyQuery(browserPath,'SELECT id FROM urls'),[{id:3}]);assert.deepEqual(privacyQuery(browserPath,'SELECT value FROM meta'),[{value:'retain'}])
  assert.equal(readFileSync(owned.download,'utf8'),'owned downloaded payload');assert.equal(readFileSync(owned.document,'utf8'),'owned recent document');assert.equal(existsSync(owned.edit),Boolean(editorRunning));assert.match(readFileSync(owned.settings,'utf8'),/editor.fontSize/);assert.match(readFileSync(path.join(path.dirname(browserPath),'Bookmarks'),'utf8'),/fixture2.example/);assert.match(readFileSync(path.join(path.dirname(browserPath),'Preferences'),'utf8'),/Owned smoke profile/)
  if(owned.shell){const remaining=readFileSync(owned.shell,'utf8');assert(!/synthetic-[12]/.test(remaining));assert.match(remaining,/synthetic-3/)}
  const state=await page.evaluate(()=>window.diskCollie.storageState()),activity=state.history[0];assert.equal(activity.kind,'privacy');assert.equal(activity.items,selected);assert.equal(activity.traces,traces);assert.equal(activity.failures,0);assert(activity.locations.every((location)=>location.startsWith(smokePrivacyRoot+path.sep)))
  if(owned.recent){const script=String.raw`ObjC.import('Foundation');function run(argv){var root=$.NSKeyedUnarchiver.unarchiveObjectWithFile($(argv[0]));return JSON.stringify({count:Number(root.objectForKey($('items')).count),retained:ObjC.unwrap(root.objectForKey($('properties')).objectForKey($('retained')))})}`;assert.deepEqual(JSON.parse(execFileSync('/usr/bin/osascript',['-l','JavaScript','-e',script,owned.recent],{timeout:15000,encoding:'utf8'})),{count:0,retained:'owned metadata'})}
  const refreshed=await page.evaluate(()=>window.diskCollie.storagePrivacyScan('all'));assert(refreshed.filter((item)=>item.source.key===browser.source.key&&['history','search','downloads'].includes(item.kind)).every((item)=>item.capability==='empty'&&item.count===0));return {selected,traces}
}
const profile=mkdtempSync(path.join(tmpdir(),'diskcollie-electron-smoke-'))
writeFileSync(path.join(profile,'app-settings.json'),JSON.stringify({language:'zh-CN'}))
const fixture=mkdtempSync(path.join(homedir(),'diskcollie-smoke-'))
const analysisOnly=path.join(fixture,'diskcollie-smoke-analysis-only.bin')
writeFileSync(analysisOnly,Buffer.alloc(1024*1024,17))
const legacyActivity={id:'owned-legacy-record',date:new Date().toISOString(),kind:'cleanup',items:1,bytes:4096,failures:0,locations:[]}
writeFileSync(path.join(profile,'storage-history.json'),JSON.stringify([legacyActivity]))
const ownedAppName='DiskCollie Smoke '+crypto.randomUUID(),ownedBundleId='dev.diskcollie.smoke.'+crypto.randomUUID().replaceAll('-',''),ownedAppRoot=process.platform==='darwin'?path.join(homedir(),'Applications',ownedAppName):null,ownedApp=ownedAppRoot?path.join(ownedAppRoot,ownedAppName+'.app'):null
let ownedApplicationTrash=null
const ownedSupport=ownedApp?path.join(homedir(),'Library/Application Support',ownedBundleId):null,ownedPreferences=ownedApp?path.join(homedir(),'Library/Preferences',ownedBundleId+'.plist'):null
if(ownedApp){mkdirSync(path.join(ownedApp,'Contents'),{recursive:true});writeFileSync(path.join(ownedApp,'Contents/Info.plist'),`<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>CFBundleName</key><string>${ownedAppName}</string><key>CFBundleIdentifier</key><string>${ownedBundleId}</string><key>CFBundleShortVersionString</key><string>1.0</string><key>CFBundlePackageType</key><string>APPL</string></dict></plist>`)}
const first=path.join(fixture,'diskcollie-smoke-copy-a.bin'), second=path.join(fixture,'diskcollie-smoke-copy-b.bin'), third=path.join(fixture,'diskcollie-smoke-copy-c.bin'), fourth=path.join(fixture,'diskcollie-smoke-copy-d.bin'), unique=path.join(fixture,'diskcollie-smoke-unique.bin')
writeFileSync(first,Buffer.alloc(12*1024*1024,23));writeFileSync(second,Buffer.alloc(12*1024*1024,23));writeFileSync(unique,Buffer.alloc(12*1024*1024,47));writeFileSync(third,Buffer.alloc(12*1024*1024,91));writeFileSync(fourth,Buffer.alloc(12*1024*1024,91))
const ownedStartup=startupFixture()
let electronApp, ownedWorker
try{
  const launch=(privacyHome)=>electronLauncher.launch({...(process.env.DISKCOLLIE_SMOKE_EXECUTABLE?{executablePath:process.env.DISKCOLLIE_SMOKE_EXECUTABLE}:{}),args:[...(process.platform==='linux'?['--password-store=gnome-libsecret',...(!process.env.DISKCOLLIE_SMOKE_EXECUTABLE?['-r',path.resolve('scripts/electron-secret-service.cjs')]:[])]:[]),...(process.env.DISKCOLLIE_SMOKE_EXECUTABLE?[]:['.']),`--user-data-dir=${profile}`],env:{...process.env,DISKCOLLIE_TEST_RUN:'1',DISKCOLLIE_TEST_STARTUP_ROOT:ownedStartup.root,DISKCOLLIE_TEST_STORAGE_ROOT:fixture,DISKCOLLIE_TEST_PRIVACY_HOME:privacyHome||''}})
  electronApp=await launch()
  const p=await electronApp.firstWindow();const errors=[];p.on('pageerror',e=>errors.push(e.message))
  await p.locator('.nav-button[title="首页"]').waitFor({timeout:20000})
  if(process.platform==='linux'){
    const encryption=await electronApp.evaluate(({safeStorage})=>({available:safeStorage.isEncryptionAvailable(),backend:safeStorage.getSelectedStorageBackend()}))
    assert(encryption.available&&encryption.backend==='gnome_libsecret','Linux smoke requires the real Secret Service: '+JSON.stringify(encryption))
    console.log('Linux credential backend: '+encryption.backend)
  }
  assert(await p.evaluate(()=>Boolean(window.diskCollie?.storageScan&&window.diskCollie.storageDuplicates&&window.diskCollie.storageUninstall&&window.diskCollie.storageOpenApplication&&window.diskCollie.storageCheckUpdates&&window.diskCollie.storageUpdateApplication&&window.diskCollie.storageRelatedChildren&&window.diskCollie.terminateOverviewProcess)))
  const initial=await p.evaluate(()=>window.diskCollie.storageState());assert.equal(initial.index,null,'Launch must not silently scan the home directory');assert(initial.history.some(record=>record.id===legacyActivity.id),'Legacy cleanup history must be restored')
  const startupInventory=await p.evaluate(()=>window.diskCollie.storageApplicationState());assert(startupInventory.refreshing||startupInventory.updatedAt,'Application inventory must start without visiting Applications')
  const version=await p.evaluate(()=>window.diskCollie.getVersion());assert.match(await p.locator('.brand-version').innerText(),new RegExp(version.replaceAll('.','\\.')))
  assert.equal(await p.title(),'DiskCollie')
  assert.equal(await p.locator('.brand-copy>strong').innerText(),'DiskCollie')
  assert.equal(await p.evaluate(()=>typeof window.memento),'undefined','Only the DiskCollie preload bridge should be exposed')
  const providers=await p.evaluate(()=>window.diskCollie.listAgentProviders());assert(!providers.some(p=>'apiKey'in p));assert.equal(providers.length,0,'Fresh profiles must not import external AI credentials automatically')
  await verifyElectronSecurity(electronApp,p,profile)
  await verifyResourceEfficiency(electronApp,p,profile)
  await p.evaluate(()=>{window.__advisorScanEvents=0;window.__stopAdvisorScan=window.diskCollie.onScanProgress(()=>{window.__advisorScanEvents++})})
  await p.locator('.nav-button[title="清理顾问"]').click();await p.locator('.advisor-start').waitFor();await p.waitForTimeout(350);assert.equal(await p.evaluate(()=>window.__advisorScanEvents),0,'Visiting Cleanup advisor must not silently start evidence discovery');assert.equal(await p.locator('.agent-rail').count(),0);assert.equal(await p.locator('.brand-mascot svg').getAttribute('data-facing'),'left');await p.waitForFunction(()=>{const svg=document.querySelector('.brand-mascot svg'),owner=svg?.closest('.collie-mark');return Boolean(svg?.querySelector('path')&&owner&&getComputedStyle(svg).fill===getComputedStyle(owner).color)},undefined,{timeout:10000});await p.evaluate(()=>{window.__stopAdvisorScan();delete window.__stopAdvisorScan;delete window.__advisorScanEvents})

  await p.locator('.nav-button[title="进程管理"]').click();await p.locator('.space-process-row').first().waitFor({timeout:20000});const metrics=await p.evaluate(()=>window.diskCollie.getOverviewMetrics());assert(metrics.processes.length>0);assert(metrics.memory.totalBytes>0);assert(Number.isFinite(metrics.cpu.usagePercent))
  assert.equal(await p.locator('.space-processes .space-segmented .is-active').innerText(),'用户');assert.equal(await p.getByRole('columnheader',{name:/CPU/}).getAttribute('aria-sort'),'descending');assert.equal(await p.locator('.space-process-detail').count(),0);const iconCommands=metrics.processes.filter(p=>/^\/(Applications|System\/Applications|System\/Library\/CoreServices)\//.test(p.command)&&p.command.includes('.app/')).map(process=>process.command);if(iconCommands.length){let found=false;for(const command of iconCommands.slice(0,12)){const icon=await p.evaluate(command=>window.diskCollie.getProcessIcon(command),command);if(icon?.startsWith('data:image/')){found=true;break}}assert(found,'A live installed application must expose its OS icon')}await p.screenshot({path:'/tmp/diskcollie-electron-processes.png'})
  // Independent production scans must not queue behind another workspace.
  const simultaneous=await p.evaluate(async()=>{const progress=[];const stop=window.diskCollie.onStorageProgress(value=>progress.push(value));try{const results=await Promise.all([window.diskCollie.storageScan({mode:'large',includeHidden:true}),window.diskCollie.storageCleanup(true)]);return {ok:Boolean(results[0]),queued:progress.some(value=>value.scope==='privacy'&&value.phase==='queued')}}finally{stop()}});assert(simultaneous.ok&&!simultaneous.queued,'Privacy discovery must run independently from a file scan');
  ownedWorker=spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{stdio:'ignore'});await new Promise((resolve,reject)=>{ownedWorker.once('spawn',resolve);ownedWorker.once('error',reject)});const workerExit=new Promise(resolve=>ownedWorker.once('exit',resolve));await p.evaluate(pid=>window.diskCollie.terminateOverviewProcess({pid,force:true}),ownedWorker.pid);await workerExit;assert(ownedWorker.signalCode||ownedWorker.exitCode!==null,'Force quit must verify a real owned process exits');
  await p.locator('.nav-button[title="空间分析"]').click();await p.getByRole('button',{name:'开始扫描',exact:true}).click();await p.locator('.space-treemap-cell').first().waitFor({timeout:30000});await p.waitForFunction(()=>document.querySelectorAll('.space-folder-row').length===7)
  await p.locator('.space-treemap-cell').filter({hasText:'diskcollie-smoke-analysis-only.bin'}).click()
  const treeActions=p.getByRole('tree',{name:'文件夹内容'}).locator('.space-folder-row').filter({hasText:'diskcollie-smoke-analysis-only.bin'});await treeActions.waitFor();assert.equal(await treeActions.getAttribute('aria-selected'),'true');assert.equal(await p.locator('.space-file-details').count(),0);assert.equal(await treeActions.getByRole('button',{name:'打开所在位置 diskcollie-smoke-analysis-only.bin',exact:true}).count(),1);assert.equal(await treeActions.getByRole('button',{name:'询问 AI diskcollie-smoke-analysis-only.bin',exact:true}).count(),1)
  await treeActions.getByRole('button',{name:'移到废纸篓 diskcollie-smoke-analysis-only.bin',exact:true}).click();await p.getByRole('dialog').getByRole('button',{name:'取消',exact:true}).click();assert(existsSync(analysisOnly))
  writeFileSync(analysisOnly,Buffer.alloc(1024*1024,21));await treeActions.getByRole('button',{name:'移到废纸篓 diskcollie-smoke-analysis-only.bin',exact:true}).click();await p.getByRole('dialog').getByRole('button',{name:'移到废纸篓',exact:true}).click();await p.getByRole('alertdialog').waitFor();await p.screenshot({path:'/tmp/diskcollie-file-error-1.0.15.png'});await acknowledgeMessage(p,/文件已发生变化/);assert(existsSync(analysisOnly),'Failed validation must keep the file')
  await p.locator('.space-disk .space-heading .space-button.primary').click();await p.locator('.space-disk .space-progress').waitFor({state:'hidden'});await p.locator('.space-treemap-cell').filter({hasText:'diskcollie-smoke-analysis-only.bin'}).click();await treeActions.getByRole('button',{name:'移到废纸篓 diskcollie-smoke-analysis-only.bin',exact:true}).click();await p.getByRole('dialog').getByRole('button',{name:'移到废纸篓',exact:true}).click();await p.getByRole('dialog').getByRole('button',{name:'完成',exact:true}).click();assert(!existsSync(analysisOnly));await p.waitForFunction(()=>document.querySelectorAll('.space-folder-row').length===6);assert.equal(await p.locator('.space-folder-row .file-trash').count(),5);assert.equal(await p.locator('.space-file-details').count(),0)
  const state=await p.evaluate(()=>window.diskCollie.storageState());assert.equal(state.index.entries,7);assert.equal(state.index.root.size,60*1024**2);assert.equal(state.index.errors,0)
  const large=await p.evaluate(generation=>window.diskCollie.storageLarge({generation,minimum:1,search:'',offset:0}),state.index.generation);assert.equal(large.count,5)
  await p.locator('.nav-button[title="大文件"]').click();await p.locator('.space-large .space-heading .space-button.primary').click();await p.getByRole('combobox',{name:'最小文件大小'}).selectOption(String(10*1024**2));await p.locator('.space-file-row').first().waitFor();assert.equal(await p.locator('.space-file-row input:checked').count(),0)
  await p.getByRole('searchbox',{name:'搜索文件'}).fill('unique');await p.waitForFunction(()=>document.querySelectorAll('.space-file-row').length===1)
  assert.equal(await p.getByRole('alertdialog').count(),0,(await p.getByRole('alertdialog').allTextContents()).join('\n'))
  await p.locator('.space-file-row input').check();await p.getByRole('button',{name:'删除所选项目',exact:true}).click();await p.getByRole('dialog').getByRole('button',{name:'移到废纸篓',exact:true}).click();await p.locator('.space-cleaning-animation').waitFor();await p.getByRole('dialog').getByRole('button',{name:'完成',exact:true}).click();assert(!existsSync(unique));assert.equal(await p.getByRole('button',{name:'开始扫描',exact:true}).count(),0)
  await p.getByRole('searchbox',{name:'搜索文件'}).fill('');await p.waitForFunction(()=>document.querySelectorAll('.space-file-row').length===4)
  await p.locator('.nav-button[title="重复文件"]').click();await p.getByRole('button',{name:'开始扫描',exact:true}).click();await p.locator('.space-duplicate-group').first().waitFor({timeout:30000});const duplicateState=await p.evaluate(()=>window.diskCollie.storageState());const duplicates=await p.evaluate(g=>window.diskCollie.storageDuplicates(g),duplicateState.index.generation);assert.equal(duplicates.groups.length,2)
  await p.locator('.nav-button[title="大文件"]').click();assert.equal(await p.locator('.space-file-row').count(),4);assert.equal(await p.getByRole('combobox',{name:'最小文件大小'}).inputValue(),String(10*1024**2))
  const preserved=await p.evaluate(generation=>window.diskCollie.storageLarge({generation,minimum:1,search:'',offset:0}),state.index.generation);assert.equal(preserved.count,4,'Other scan modes must not invalidate earlier indexes')
  await p.locator('.nav-button[title="重复文件"]').click()
  const belowMinimum=await p.evaluate(async(generation)=>{try{await window.diskCollie.storageDuplicates(generation,1024);return false}catch{return true}},duplicateState.index.generation);assert(belowMinimum,'Duplicate IPC must reject sizes below 8 KiB')
  const g=duplicates.groups[0]
  const blocked=await p.evaluate(async({generation,group})=>{try{await window.diskCollie.storageTrash({generation,ids:group.files.map(f=>f.id),kind:'duplicates',groupId:group.id});return false}catch(e){return /Keep at least one/.test(String(e))}},{generation:duplicateState.index.generation,group:g});assert(blocked,'Main process must prevent deleting every copy')
  await p.getByRole('button',{name:'选择所有多余副本',exact:true}).click();await p.getByRole('button',{name:'移走所选副本',exact:true}).click();await p.getByRole('dialog').getByRole('button',{name:'取消',exact:true}).click();assert([first,second,third,fourth].every(existsSync),'Cancellation must preserve every duplicate')
  await p.getByRole('button',{name:'移走所选副本',exact:true}).click();await p.getByRole('dialog').getByRole('button',{name:'移到废纸篓',exact:true}).click();await p.getByRole('dialog').getByRole('button',{name:'完成',exact:true}).click();assert(existsSync(first)!==existsSync(second)&&existsSync(third)!==existsSync(fourth),'One verified survivor must remain in each group')
  assert.equal(await p.locator('.nav-button[title="清理记录"]').count(),0,'Cleanup history must not remain in the sidebar')
  const after=await p.evaluate(()=>window.diskCollie.storageState());assert.equal(after.history[0].items,2);assert.equal(after.history[0].failures,0);assert(after.index,'Cleanup must retain its index');assert.equal(after.index.generation,duplicateState.index.generation)
  await p.locator('.nav-button[title="首页"]').click();assert.notEqual(await p.getByTestId('organized-total').innerText(),'0 B');assert.equal(await p.getByRole('group',{name:'每日清理',exact:true}).getByRole('button').count(),14)
  await p.locator('.nav-button[title="大文件"]').click();await p.waitForFunction(()=>document.querySelectorAll('.space-file-row').length===2);assert.equal(await p.getByRole('button',{name:'开始扫描',exact:true}).count(),0)
  const remaining=await p.evaluate(generation=>window.diskCollie.storageLarge({generation,minimum:1,search:'',offset:0}),state.index.generation);assert.equal(remaining.count,2,'Confirmed removal must reconcile every index')
  await p.locator('.nav-button[title="空间分析"]').click();await p.waitForFunction(()=>document.querySelectorAll('.space-folder-row').length===3)
  // Directory review and exclusions use only this smoke-owned tree.
  const trashFolder=path.join(fixture,'diskcollie-owned-folder'),excludedFolder=path.join(fixture,'diskcollie-excluded-folder')
  mkdirSync(path.join(trashFolder,'.hidden'),{recursive:true});writeFileSync(path.join(trashFolder,'visible.txt'),'owned visible');writeFileSync(path.join(trashFolder,'.hidden/keep-until-confirmed.txt'),'owned hidden')
  const ownedBundle=path.join(trashFolder,'node_modules/electron/dist/Electron.app/Contents/MacOS');mkdirSync(ownedBundle,{recursive:true});writeFileSync(path.join(ownedBundle,'Electron'),'owned project dependency runtime')
  const archiveSource=path.join(profile,'owned-archive-source'),archive=path.join(ownedBundle,'../Resources/app.asar')
  mkdirSync(archiveSource);writeFileSync(path.join(archiveSource,'.env.example'),'SYNTHETIC_EXAMPLE=true');mkdirSync(path.dirname(archive),{recursive:true});await createPackage(archiveSource,archive)
  // Electron caches archive handles on Windows. Probe a separate copy so the test
  // itself does not lock the archive that the physical folder operation must move.
  const archiveProbe=path.join(profile,'owned-archive-probe.asar');copyFileSync(archive,archiveProbe)
  const archiveStats=await electronApp.evaluate((_,archive)=>{const load=process.getBuiltinModule('module').createRequire(process.execPath),virtual=load('node:fs').lstatSync(archive),physical=load('original-fs').lstatSync(archive);return {virtualDirectory:virtual.isDirectory(),physicalFile:physical.isFile()}},archiveProbe)
  assert(archiveStats.virtualDirectory&&archiveStats.physicalFile,'Regression fixture must exercise Electron’s real ASAR filesystem patch')
  mkdirSync(excludedFolder);writeFileSync(path.join(excludedFolder,'not-scanned.bin'),Buffer.alloc(1024,13))
  await electronApp.evaluate(({dialog},folder)=>{globalThis.__diskcollieOriginalFolderPicker=dialog.showOpenDialog;dialog.showOpenDialog=async()=>({canceled:false,filePaths:[folder]})},excludedFolder)
  const excludedSettings=await p.evaluate(()=>window.diskCollie.addScanExcludedDirectory()),savedExclusion=excludedSettings.scanExcludedDirectories.find(directory=>samePath(directory,excludedFolder));assert(savedExclusion)
  await electronApp.evaluate(({dialog})=>{dialog.showOpenDialog=globalThis.__diskcollieOriginalFolderPicker;delete globalThis.__diskcollieOriginalFolderPicker})
  const invalidated=await p.evaluate(()=>window.diskCollie.storageState());assert.equal(invalidated.index,null);assert.deepEqual(invalidated.indexes,{})
  const directoryIndex=await p.evaluate(()=>window.diskCollie.storageScan({mode:'analysis',includeHidden:false}))
  const rootChildren=await p.evaluate(generation=>window.diskCollie.storageChildren({generation,id:0}),directoryIndex.generation)
  assert(!rootChildren.items.some(entry=>samePath(entry.path,excludedFolder)),'Excluded folder must be pruned by the real native scanner')
  const directoryEntry=rootChildren.items.find(entry=>samePath(entry.path,trashFolder));assert(directoryEntry?.trashable)
  let directoryPlan=await p.evaluate(input=>window.diskCollie.storageDirectoryPlan(input),{generation:directoryIndex.generation,id:directoryEntry.id});assert.equal(directoryPlan.files,4);assert.equal(directoryPlan.hiddenFiles,1);assert(existsSync(trashFolder),'Review must leave the complete folder intact');assert.equal(directoryPlan.size,readFileSync(archive).length+Buffer.byteLength('owned visibleowned hiddenowned project dependency runtime'),'Count the physical archive bytes once, without traversing its virtual .env.example')
  writeFileSync(archive,Buffer.concat([readFileSync(archive),Buffer.from('changed owned archive')]))
  const changedArchive=await p.evaluate(async input=>{try{await window.diskCollie.storageTrash(input);return false}catch{return true}},{generation:directoryIndex.generation,ids:[directoryEntry.id],kind:'analysis',directoryPlanId:directoryPlan.id});assert(changedArchive);assert(existsSync(trashFolder),'An archive changed after review must not authorize Trash')
  directoryPlan=await p.evaluate(input=>window.diskCollie.storageDirectoryPlan(input),{generation:directoryIndex.generation,id:directoryEntry.id})
  writeFileSync(path.join(trashFolder,'.hidden/changed.txt'),'new hidden work')
  const changedDirectory=await p.evaluate(async input=>{try{await window.diskCollie.storageTrash(input);return false}catch{return true}},{generation:directoryIndex.generation,ids:[directoryEntry.id],kind:'analysis',directoryPlanId:directoryPlan.id});assert(changedDirectory);assert(existsSync(trashFolder),'Changed directory must not move to Trash')
  const refreshedDirectoryPlan=await p.evaluate(input=>window.diskCollie.storageDirectoryPlan(input),{generation:directoryIndex.generation,id:directoryEntry.id})
  const directoryOutcome=await p.evaluate(input=>window.diskCollie.storageTrash(input),{generation:directoryIndex.generation,ids:[directoryEntry.id],kind:'analysis',directoryPlanId:refreshedDirectoryPlan.id});assert.equal(directoryOutcome.items,1,JSON.stringify(directoryOutcome));assert.equal(directoryOutcome.failures,0);assert(!existsSync(trashFolder));assert(existsSync(path.join(excludedFolder,'not-scanned.bin')))
  assert.equal((await p.evaluate(generation=>window.diskCollie.storageChildren({generation,id:0}),directoryIndex.generation)).items.some(entry=>entry.path===trashFolder),false)
  const removedExclusion=await p.evaluate(directory=>window.diskCollie.removeScanExcludedDirectory(directory),savedExclusion);assert.deepEqual(removedExclusion.scanExcludedDirectories,[])
  const restoredIndex=await p.evaluate(()=>window.diskCollie.storageScan({mode:'analysis'}));assert((await p.evaluate(generation=>window.diskCollie.storageChildren({generation,id:0}),restoredIndex.generation)).items.some(entry=>samePath(entry.path,excludedFolder)),'Removed exclusion must appear in the next native scan')
  await p.evaluate(directories=>window.diskCollie.updateAppSettings({scanExcludedDirectories:directories}),[excludedFolder])
  // Await the coalesced startup discovery, including its cache write, instead of a Promise-valued browser predicate.
  const beforeApps=await p.evaluate(()=>window.diskCollie.storageApplications(true));assert(beforeApps.length>0);const completedInventory=await p.evaluate(()=>window.diskCollie.storageApplicationState());assert(completedInventory.updatedAt&&!completedInventory.refreshing&&!completedInventory.error,'Application discovery must complete successfully');const cached=JSON.parse(readFileSync(path.join(profile,'application-inventory.json'),'utf8'));assert.equal(cached.entries.length,beforeApps.length,'Startup inventory must persist its complete cache');
  await p.locator('.nav-button[title="应用管理"]').click();await p.locator('.space-app-row').first().waitFor({timeout:90000});const applicationCount=await p.locator('.space-app-row').count();assert(applicationCount>0);assert.equal(await p.getByRole('tab',{name:/用户应用/}).getAttribute('aria-selected'),'true');assert(await p.locator('.manager-row .space-app-row>b').first().innerText());assert.equal(await p.getByRole('button',{name:'开始扫描',exact:true}).count(),0);if(process.platform==='darwin'){await p.waitForFunction(()=>new Set(Array.from(document.querySelectorAll('.space-app-row img')).filter(image=>image.complete&&image.naturalWidth>=32).map(image=>image.src)).size>=3,null,{timeout:30000});const icons=await p.locator('.space-app-row img').evaluateAll(images=>images.map(image=>image.src));assert(new Set(icons).size>=3,'Applications must expose distinct real artwork');assert((await p.locator('.space-app-monogram').first().boundingBox()).width<=40)}await p.getByRole('tab',{name:/系统应用/}).click();assert.equal(await p.getByRole('button',{name:/查看卸载文件/}).count(),0);await p.getByRole('tab',{name:/用户应用/}).click();const sizeHeader=p.getByRole('columnheader',{name:'大小',exact:true});await sizeHeader.getByRole('button').click();assert.equal(await sizeHeader.getAttribute('aria-sort'),'descending');await p.getByRole('columnheader',{name:'应用程序',exact:true}).getByRole('button').click()
  await p.screenshot({path:'/tmp/diskcollie-applications-1.0.13.png'})
  const visibleIds=await p.locator('.manager-application').evaluateAll((rows)=>rows.map((row)=>row.getAttribute('data-application-id')))
  await p.getByRole('button',{name:'检查更新',exact:true}).click();await acknowledgeMessage(p,/更新检查完成/);assert.deepEqual(await p.locator('.manager-application').evaluateAll((rows)=>rows.map((row)=>row.getAttribute('data-application-id'))),visibleIds,'Update checks must preserve application registrations')
  const invalidAppOperations=await p.evaluate(async()=>{const id=crypto.randomUUID();return Promise.all([window.diskCollie.storageOpenApplication(id),window.diskCollie.storageUpdateApplication(id),window.diskCollie.storageRelatedChildren({id})].map((operation)=>operation.then(()=>false,()=>true)))});assert(invalidAppOperations.every(Boolean),'Application actions must reject unregistered IDs')
  if(ownedApp){
    assert(beforeApps.some(application=>application.location===ownedApp),'Owned nested app fixture must be discovered')
    assert.equal(await p.getByRole('button',{name:'选择应用卸载…',exact:true}).count(),0,'App selection uses the searchable inventory')
    await p.getByRole('searchbox',{name:'搜索应用'}).fill(ownedAppName)
    await p.getByRole('button',{name:`查看卸载文件 ${ownedAppName}`,exact:true}).click();await p.locator('.manager-empty-related').waitFor()
    assert.equal(await p.locator('.manager-files .manager-file').count(),1,'An app without related data must remain removable')
    assert(existsSync(ownedApp),'Search opens uninstall review without removing the app')
    mkdirSync(path.join(ownedSupport,'nested'),{recursive:true});writeFileSync(path.join(ownedSupport,'nested/settings.json'),'{}');writeFileSync(ownedPreferences,'owned preferences')
    // Keep the explorer open inside a bundle which another workspace will remove.
    await electronApp.evaluate((_,root)=>{process.env.DISKCOLLIE_TEST_STORAGE_ROOT=root},ownedAppRoot)
    await p.locator('.nav-button[title="空间分析"]').click();await p.locator('.space-disk .space-heading .space-button.primary,.space-disk .space-start .space-button.primary').click()
    await p.locator('.space-disk .space-progress').waitFor({state:'hidden'})
    await p.locator('.tree-folder-name').filter({hasText:ownedAppName+'.app'}).click()
    await p.locator('.tree-folder-name[title="'+path.join(ownedApp,'Contents')+'"]').click()
    await electronApp.evaluate((_,root)=>{process.env.DISKCOLLIE_TEST_STORAGE_ROOT=root},fixture)
    await p.locator('.nav-button[title="应用管理"]').click();await p.getByRole('button',{name:`查看卸载文件 ${ownedAppName}`,exact:true}).click()
    await p.getByRole('checkbox',{name:ownedSupport,exact:true}).waitFor()
    assert.equal(await p.getByRole('checkbox',{name:ownedSupport,exact:true}).isChecked(),false)
    await p.getByRole('button',{name:'展开 '+ownedSupport,exact:true}).click()
    await p.getByRole('checkbox',{name:path.join(ownedSupport,'nested'),exact:true}).waitFor()
    await p.getByRole('checkbox',{name:ownedSupport,exact:true}).check();await p.getByRole('checkbox',{name:ownedPreferences,exact:true}).check()
    assert(await p.getByRole('checkbox',{name:path.join(ownedSupport,'nested'),exact:true}).isDisabled(),'A selected parent covers its children')
    // Hold a different owned mutation so the uninstall really enters the queue.
    const queuedIndex=await p.evaluate(()=>window.diskCollie.storageScan({mode:'large'})),queuedFiles=await p.evaluate(generation=>window.diskCollie.storageLarge({generation,minimum:1,search:'',offset:0}),queuedIndex.generation),queuedFile=queuedFiles.items[0]
    assert(queuedFile&&queuedFile.path.startsWith(fixture+path.sep))
    const originalApplicationInode=lstatSync(ownedApp).ino
    await electronApp.evaluate(({shell},{target,application})=>{
      globalThis.__ownedOriginalTrash=shell.trashItem;globalThis.__ownedTrashWaiting=false;globalThis.__ownedApplicationTrashFailures=0
      shell.trashItem=async location=>{
        if(location===application){globalThis.__ownedApplicationTrashFailures++;throw new Error('未能将应用移到废纸篓，因为您没有权限来访问该诊断报告。')}
        if(location===target){globalThis.__ownedTrashWaiting=true;await new Promise(resolve=>{globalThis.__releaseOwnedTrash=resolve})}
        return globalThis.__ownedOriginalTrash(location)
      }
    },{target:queuedFile.path,application:ownedApp})
    await p.evaluate(input=>{window.__ownedMutation=window.diskCollie.storageTrash(input)},{generation:queuedIndex.generation,ids:[queuedFile.id],kind:'large'})
    for(let attempt=0;attempt<100&&!await electronApp.evaluate(()=>globalThis.__ownedTrashWaiting);attempt++)await p.waitForTimeout(20)
    assert(await electronApp.evaluate(()=>globalThis.__ownedTrashWaiting))
    try{
      await p.getByRole('button',{name:'卸载所选项目',exact:true}).click();assert.equal(await p.locator('.space-dialog-files>div').count(),3,'Only the app and two selected configuration roots are confirmed')
      await p.getByRole('dialog').getByRole('button',{name:'移到废纸篓',exact:true}).click()
      await p.locator('.space-cleaning-animation').getByText('正在等待文件操作',{exact:true}).waitFor()
      assert.doesNotMatch(await p.getByRole('dialog').innerText(),/扫描|scan/i)
      await p.screenshot({path:'/tmp/diskcollie-uninstall-waiting.png'})
    }finally{await electronApp.evaluate(()=>globalThis.__releaseOwnedTrash?.())}
    await p.evaluate(async()=>{await window.__ownedMutation;delete window.__ownedMutation})
    await p.getByRole('dialog').getByRole('button',{name:'完成',exact:true}).click()
    assert(!existsSync(ownedApp)&&!existsSync(ownedSupport)&&!existsSync(ownedPreferences),'Only owned app/config fixtures must move to Trash')
    assert.equal(await electronApp.evaluate(()=>globalThis.__ownedApplicationTrashFailures),1,'The real IPC path must recover from the native diagnostic-report error')
    const trash=path.join(homedir(),'.Trash'),reserved=readdirSync(trash).filter(name=>name.startsWith('DiskCollie-'+path.basename(ownedApp)+'-'))
    assert.equal(reserved.length,1)
    ownedApplicationTrash=path.join(trash,reserved[0])
    assert.equal(lstatSync(path.join(ownedApplicationTrash,path.basename(ownedApp))).ino,originalApplicationInode,'Fallback must move the exact registered bundle without copying')
    await p.locator('.nav-button[title="空间分析"]').click()
    await p.waitForFunction(root=>document.querySelector('.space-breadcrumbs')?.textContent.includes(root)&&!document.querySelector('.space-breadcrumbs')?.textContent.includes('.app'),ownedAppName)
    assert.equal(await p.getByRole('alertdialog').count(),0,'Reconciliation must not request a removed bundle or descendant from the hidden explorer')
    assert.equal(await p.locator('.tree-folder-name').filter({hasText:ownedAppName+'.app'}).count(),0)
    await electronApp.evaluate(({shell})=>{shell.trashItem=globalThis.__ownedOriginalTrash;delete globalThis.__ownedOriginalTrash;delete globalThis.__ownedTrashWaiting;delete globalThis.__releaseOwnedTrash;delete globalThis.__ownedApplicationTrashFailures})
  }
  // Real privacy discovery is read-only. Do not preview user records or clean any real source.
  await p.locator('.nav-button[title="隐私清理"]').click();await waitPrivacy(p);assert.equal(await p.locator('.privacy-categories button').count(),4);assert.equal(await p.locator('.privacy-record-row input:checked').count(),0)
  const privacyRules=await p.evaluate(()=>window.diskCollie.storagePrivacyScan('all'));assert(privacyRules.length);assert(privacyRules.every(rule=>rule.privacyCategory&&rule.source&&rule.kind&&['ready','empty','permission-required','unavailable','range-unsupported'].includes(rule.capability)&&(rule.count===null||Number.isSafeInteger(rule.count))))
  const sourceRule=privacyRules.find(rule=>rule.source?.key==='chrome'||rule.source?.key==='safari')
  const windowsBrowserIcons=[...beforeApps.filter(application=>/chrome/i.test(application.name)).map(application=>application.iconPath),...[process.env.ProgramFiles,process.env['ProgramFiles(x86)'],process.env.LOCALAPPDATA,'C:\\Program Files','C:\\Program Files (x86)'].filter(Boolean).map(root=>path.join(root,'Google/Chrome/Application/chrome.exe'))]
  // Old browser profiles can remain after uninstall; OS artwork requires an installed executable.
  if(sourceRule&&(process.platform!=='win32'||windowsBrowserIcons.some(filename=>filename&&existsSync(filename)))){const icon=await p.evaluate(id=>window.diskCollie.storageCleanupIcon(id),sourceRule.id);assert(icon?.startsWith('data:image/'),'Privacy applications must expose complete OS icons: '+JSON.stringify(beforeApps.filter(application=>/chrome|safari/i.test(application.name)).map(({name,location,iconPath})=>({name,location,iconPath}))))}
  await verifyApplicationDataElectron(p,fixture)
  await verifyStartupFixture(p,ownedStartup)
  await verifyProviderKeyEditing(p)
  const masterKey=readFileSync(path.join(profile,'agent-master.key')),keyHeader=Buffer.from('DiskCollie protected key v1\0')
  assert(masterKey.subarray(0,keyHeader.length).equals(keyHeader),'AI master key must use the protected format')
  assert(await electronApp.evaluate(({safeStorage},encrypted)=>Buffer.from(safeStorage.decryptString(Buffer.from(encrypted,'base64')),'base64').length===32,masterKey.subarray(keyHeader.length).toString('base64')),'The actual system credential store must recover the AI master key')
  assert.deepEqual(errors,[])
  await electronApp.close();const ownedPrivacy=privacyFixture();electronApp=await launch(smokePrivacyRoot);const restarted=await electronApp.firstWindow();restarted.on('pageerror',e=>errors.push(e.message));await restarted.locator('.nav-button[title="首页"]').waitFor({timeout:20000});assert((await restarted.evaluate(()=>window.diskCollie.getAppSettings())).scanExcludedDirectories.some(directory=>samePath(directory,excludedFolder)),'Excluded directories must persist after restart');const restoredInventory=await restarted.evaluate(()=>window.diskCollie.storageApplicationState());assert(restoredInventory.applications.some(application=>application.id===beforeApps[0].id),'Warm launch must restore stable application IDs without opening Applications');const restoredHistory=await restarted.evaluate(()=>window.diskCollie.storageState());assert.equal(restoredHistory.history.filter(record=>record.id===legacyActivity.id).length,1);assert(restoredHistory.history.some(record=>record.kind==='analysis'&&record.items===1),'Explorer cleanup must survive restart');assert.equal(await restarted.locator('.overview-recent').count(),0)
  const privacyOutcome=await verifyPrivacyFixture(restarted,ownedPrivacy);assert.deepEqual(errors,[])
  await electronApp.close();electronApp=await launch(smokePrivacyRoot);const privacyRestarted=await electronApp.firstWindow();await privacyRestarted.locator('.nav-button[title="首页"]').waitFor({timeout:20000});const persistedPrivacy=await privacyRestarted.evaluate(()=>window.diskCollie.storageState());assert(persistedPrivacy.history.some(record=>record.kind==='privacy'&&record.items===privacyOutcome.selected&&record.traces===privacyOutcome.traces),'Verified privacy outcomes must persist after restart')
  const ignoreFixture=path.join(fixture,'ignore-owned-fixture');mkdirSync(ignoreFixture);writeFileSync(path.join(ignoreFixture,'ignore-me.txt'),'owned fixture');writeFileSync(path.join(ignoreFixture,'keep-me.txt'),'keep')
  const parentIgnoreFixture=path.join(fixture,'ignore-parent-fixture');mkdirSync(path.join(parentIgnoreFixture,'work','标书'),{recursive:true});mkdirSync(path.join(parentIgnoreFixture,'work-copy'));writeFileSync(path.join(parentIgnoreFixture,'work','标书','response.docx'),'nested owned file');writeFileSync(path.join(parentIgnoreFixture,'work','other.txt'),'sibling owned file');writeFileSync(path.join(parentIgnoreFixture,'work-copy','outside.txt'),'outside')
  await verifyFileActionsElectron(privacyRestarted,fixture)
  await verifyProjectDirectoryElectron(privacyRestarted,fixture)
  await verifyRestartUpdateElectron(electronApp,privacyRestarted,version)
  assert(existsSync(path.join(ignoreFixture,'ignore-me.txt')),'Ignore must never remove the source file')
  assert(existsSync(path.join(parentIgnoreFixture,'work','标书','response.docx'))&&existsSync(path.join(parentIgnoreFixture,'work','other.txt')),'Ignoring a parent must leave every source file in place')
  console.log(`Electron smoke passed: production IPC, native scan (${state.index.elapsedMs}ms), tree file actions, physical ASAR directory review and changed-archive rejection, cross-group duplicate batch guard and real Trash operations on owned fixtures, persisted activity, ${metrics.processes.length} processes, ${applicationCount} applications, registered application actions, queued app/config uninstall with hidden explorer reconciliation, read-only real privacy scan, ${privacyOutcome.traces} owned privacy traces, encrypted provider editing. Version ${version}.`)
}finally{
  try{ownedStartup.cleanup()}catch(error){console.error('Startup fixture cleanup failed',error);process.exitCode=1}
  if(ownedWorker?.exitCode===null&&!ownedWorker.signalCode)ownedWorker.kill('SIGKILL')
  await electronApp?.close().catch(()=>undefined)
  if(ownedApplicationTrash)rmSync(ownedApplicationTrash,{recursive:true,force:true})
  rmSync(profile,{recursive:true,force:true});rmSync(fixture,{recursive:true,force:true});rmSync(smokePrivacyRoot,{recursive:true,force:true});if(ownedAppRoot)rmSync(ownedAppRoot,{recursive:true,force:true});if(ownedSupport)rmSync(ownedSupport,{recursive:true,force:true});if(ownedPreferences)rmSync(ownedPreferences,{force:true})
}
