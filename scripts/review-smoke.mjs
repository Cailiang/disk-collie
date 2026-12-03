import {_electron as electron} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,existsSync,rmSync,utimesSync,realpathSync} from 'node:fs'
import {homedir,tmpdir} from 'node:os'
import path from 'node:path'
import {deflateSync} from 'node:zlib'
import {fileURLToPath} from 'node:url'

function png(width,height,blue=80){
  const crc=data=>{let value=0xffffffff;for(const byte of data){value^=byte;for(let bit=0;bit<8;bit++)value=(value>>>1)^((value&1)?0xedb88320:0)}return (value^0xffffffff)>>>0}
  const chunk=(name,data)=>{const type=Buffer.from(name),size=Buffer.alloc(4),sum=Buffer.alloc(4);size.writeUInt32BE(data.length);sum.writeUInt32BE(crc(Buffer.concat([type,data])));return Buffer.concat([size,type,data,sum])}
  const header=Buffer.alloc(13);header.writeUInt32BE(width);header.writeUInt32BE(height,4);header[8]=8;header[9]=2
  const rows=Buffer.alloc((width*3+1)*height)
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){const offset=y*(width*3+1)+1+x*3;rows[offset]=Math.floor(x*255/width);rows[offset+1]=Math.floor(y*255/height);rows[offset+2]=blue}
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(rows)),chunk('IEND',Buffer.alloc(0))])
}

export async function verifyReviewElectron(){
  const fixture=realpathSync(mkdtempSync(path.join(homedir(),'diskcollie-review-smoke-'))),profile=mkdtempSync(path.join(tmpdir(),'diskcollie-review-profile-'))
  const folders=['A','B','photos','deep-home'].map(name=>path.join(fixture,name));for(const folder of folders)mkdirSync(folder)
  const [a,b,photos,deep]=folders,unique=path.basename(fixture),fileA=path.join(a,unique+'-a.bin'),fileB=path.join(b,unique+'-b.bin')
  writeFileSync(fileA,Buffer.alloc(8192,17));writeFileSync(fileB,Buffer.alloc(8192,29))
  writeFileSync(path.join(a,'copy-1.bin'),Buffer.alloc(8192,42));writeFileSync(path.join(a,'copy-2.bin'),Buffer.alloc(8192,42))
  writeFileSync(path.join(photos,'large.png'),png(96,72));writeFileSync(path.join(photos,'small.png'),png(48,36));writeFileSync(path.join(photos,'different.png'),png(48,36,240))
  const cache=path.join(deep,'.bun/install/cache'),keep=path.join(deep,'.codex/sessions/keep.jsonl');mkdirSync(cache,{recursive:true});mkdirSync(path.dirname(keep),{recursive:true})
  writeFileSync(path.join(cache,'owned-cache.bin'),'synthetic cache');writeFileSync(path.join(cache,'config.json'),'synthetic protected config');writeFileSync(keep,'synthetic session')
  utimesSync(path.join(cache,'owned-cache.bin'),new Date(0),new Date(0))
  const localRoot=process.platform==='darwin'?path.join(deep,'Library/Containers/com.tencent.xinWeChat'):process.platform==='win32'?path.join(deep,'Documents/WeChat Files'):path.join(deep,'.config/wechat')
  mkdirSync(localRoot,{recursive:true});writeFileSync(path.join(localRoot,'messages.db'),'synthetic chat database')
  mkdirSync(path.join(localRoot,'Cache'));writeFileSync(path.join(localRoot,'Cache/owned.tmp'),'owned cache')
  mkdirSync(path.join(localRoot,'Media'));writeFileSync(path.join(localRoot,'Media/owned.jpg'),'owned media')
  for(let i=0;i<130;i++)writeFileSync(path.join(localRoot,`Media/image-${i}.jpg`),'owned media')
  for(const name of ['Cache/owned.dat','Cache/owned.bin','messages.db-wal'])writeFileSync(path.join(localRoot,name),'protected data')
  const actionPhotos=path.join(fixture,'photo-actions');mkdirSync(actionPhotos)
  for(const [name,width,height]of [['one.png',96,72],['two.png',64,48],['three.png',48,36]])writeFileSync(path.join(actionPhotos,name),png(width,height))
  writeFileSync(path.join(profile,'app-settings.json'),JSON.stringify({language:'zh-CN'}))
  let app
  const errors=[]
  const launch=()=>electron.launch({...(process.env.DISKCOLLIE_SMOKE_EXECUTABLE?{executablePath:process.env.DISKCOLLIE_SMOKE_EXECUTABLE}:{}),args:[...(process.platform==='linux'?['--password-store=gnome-libsecret',...(!process.env.DISKCOLLIE_SMOKE_EXECUTABLE?['-r',path.resolve('scripts/electron-secret-service.cjs')]:[])]:[]),...(process.env.DISKCOLLIE_SMOKE_EXECUTABLE?[]:['.']),`--user-data-dir=${profile}`],env:{...process.env,DISKCOLLIE_TEST_RUN:'1',DISKCOLLIE_TEST_STORAGE_ROOT:fixture,DISKCOLLIE_TEST_DEEP_HOME:deep}})
  try{
    app=await launch();let page=await app.firstWindow();page.on('pageerror',error=>errors.push(error.message));await page.locator('.nav-button[title="首页"]').waitFor({timeout:20000})
    const choose=async(folder)=>{await app.evaluate(({dialog},folder)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[folder]})},folder);return page.evaluate(()=>window.diskCollie.storageChooseLocation())}
    const scopeA=await choose(a),scopeB=await choose(b)
    assert.equal(scopeA.path,a);assert.equal(scopeB.path,b)
    assert(await page.evaluate(()=>window.diskCollie.storageScan({scopeId:'/etc'}).then(()=>false,()=>true)),'Renderer paths must not authorize scans')
    const scanA=await page.evaluate(scopeId=>window.diskCollie.storageScan({mode:'analysis',scopeId}),scopeA.id)
    const entriesA=await page.evaluate(generation=>window.diskCollie.storageChildren({generation,id:0}),scanA.generation)
    const entryA=entriesA.items.find(item=>item.path===fileA);assert(entryA)
    await page.evaluate(input=>window.diskCollie.storageAddPending(input),{generation:scanA.generation,ids:[entryA.id]})
    const scanB=await page.evaluate(scopeId=>window.diskCollie.storageScan({mode:'analysis',scopeId}),scopeB.id)
    const entriesB=await page.evaluate(generation=>window.diskCollie.storageChildren({generation,id:0}),scanB.generation)
    await page.evaluate(input=>window.diskCollie.storageAddPending(input),{generation:scanB.generation,ids:[entriesB.items[0].id]})
    let pending=await page.evaluate(()=>window.diskCollie.storagePending());assert.equal(pending.length,2,'Replacement scans retain registered pending snapshots')
    writeFileSync(fileA,'changed')
    assert(await page.evaluate(ids=>window.diskCollie.storageCleanPending({ids,acknowledgeApplicationData:false}).then(()=>false,()=>true),pending.map(item=>item.id)))
    assert(existsSync(fileA)&&existsSync(fileB),'Failed batch preflight must not trash an unchanged sibling')
    await page.evaluate(ids=>window.diskCollie.storageRemovePending(ids),pending.filter(item=>item.path===fileA).map(item=>item.id))
    const freshA=await page.evaluate(scopeId=>window.diskCollie.storageScan({mode:'analysis',scopeId}),scopeA.id)
    const freshEntries=await page.evaluate(generation=>window.diskCollie.storageChildren({generation,id:0}),freshA.generation)
    await page.evaluate(input=>window.diskCollie.storageAddPending(input),{generation:freshA.generation,ids:[freshEntries.items.find(item=>item.path===fileA).id]})
    const fine=await page.evaluate(async scopeId=>{const scan=await window.diskCollie.storageScan({mode:'duplicates',scopeId,minimum:8192});return window.diskCollie.storageDuplicates(scan.generation,8192)},scopeA.id)
    assert.equal(fine.groups.length,1);assert.equal(fine.groups[0].files.length,2);assert.equal(fine.groups[0].files[0].size,8192)
    await page.locator('.nav-button[title="审阅中心"]').click();await page.locator('.review-row').first().waitFor()
    await page.getByRole('checkbox',{name:'选择当前显示的项目',exact:true}).check();await page.getByRole('button',{name:'审阅所选项目',exact:true}).click()
    await page.getByRole('dialog').getByRole('button',{name:'取消',exact:true}).click();assert(existsSync(fileA)&&existsSync(fileB))
    await page.getByRole('button',{name:'审阅所选项目',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'确认执行',exact:true}).click()
    await page.getByRole('alertdialog').getByRole('button',{name:'知道了',exact:true}).click();assert(!existsSync(fileA)&&!existsSync(fileB))
    const history=await page.evaluate(()=>window.diskCollie.storageState());assert.equal(history.history[0].items,2);assert(history.history[0].recovery.every(item=>item.method==='trash'))
    const photoScope=await choose(photos),photoScan=await page.evaluate(scopeId=>window.diskCollie.storagePhotos({scopeId,distance:4}),photoScope.id)
    assert.equal(photoScan.groups.length,1);assert.equal(photoScan.groups[0].photos.length,2);assert.equal(photoScan.examined,3);assert.equal(photoScan.total,3);assert.equal(photoScan.remaining,0);assert.equal(photoScan.skipped,0)
    const photo=photoScan.groups[0].photos[0]
    assert.match(await page.evaluate(input=>window.diskCollie.storagePhotoPreview(input),{generation:photoScan.generation,id:photo.file.id}),/^data:image\/jpeg;base64,/)
    writeFileSync(photo.file.path,'changed')
    assert(await page.evaluate(input=>window.diskCollie.storagePhotoPreview(input).then(()=>false,()=>true),{generation:photoScan.generation,id:photo.file.id}),'Preview must reject changed files')
    const remainingPhoto=photoScan.groups[0].photos[1],photoIndex=await page.evaluate(scopeId=>window.diskCollie.storageScan({mode:'analysis',scopeId}),photoScope.id)
    const photoEntries=await page.evaluate(generation=>window.diskCollie.storageChildren({generation,id:0}),photoIndex.generation)
    await page.evaluate(target=>window.diskCollie.storageIgnore(target),{type:'entry',generation:photoIndex.generation,id:photoEntries.items.find(item=>item.path===remainingPhoto.file.path).id})
    assert(await page.evaluate(input=>window.diskCollie.storagePhotoPreview(input).then(()=>false,()=>true),{generation:photoScan.generation,id:remainingPhoto.file.id}),'Adding an exclusion must retire the photo preview authority')
    assert(existsSync(remainingPhoto.file.path),'Ignoring a photo preserves its source')
    const actionsScope=await choose(actionPhotos),actions=await page.evaluate(scopeId=>window.diskCollie.storagePhotos({scopeId,distance:4}),actionsScope.id)
    assert.equal(actions.groups[0].photos.length,3)
    const all=actions.groups[0].photos
    assert(await page.evaluate(input=>window.diskCollie.storagePhotoClean(input).then(()=>false,()=>true),{generation:actions.generation,ids:all.map(photo=>photo.file.id)}),'Main process must retain one photo per group')
    const resumed=await page.evaluate(input=>window.diskCollie.storagePhotos(input),{scopeId:actionsScope.id,distance:4,resume:actions.generation});assert.equal(resumed.examined,3)
    const ignored=await page.evaluate(input=>window.diskCollie.storagePhotoIgnore(input),{generation:actions.generation,ids:[all[2].file.id]})
    assert.equal(ignored.groups[0].photos.length,2);assert(existsSync(all[2].file.path))
    const photoRemoved=await page.evaluate(input=>window.diskCollie.storagePhotoClean(input),{generation:actions.generation,ids:[all[1].file.id]})
    assert.equal(photoRemoved.items,1);assert.equal(photoRemoved.failures,0);assert(!existsSync(all[1].file.path));assert(existsSync(all[0].file.path))
    assert(await page.evaluate(input=>window.diskCollie.storagePhotoClean(input).then(()=>false,()=>true),{generation:actions.generation,ids:[all[0].file.id]}),'Retired singleton groups must not authorize further removal')
    const local=await page.evaluate(()=>window.diskCollie.storageLocalSpace());assert(local.items.some(item=>item.application==='WeChat'&&item.category==='database'))
    const localPage=async category=>page.evaluate(id=>window.diskCollie.storageLocalFiles({id}),local.items.find(item=>item.category===category).id)
    const localDb=await localPage('database'),localCache=await localPage('cache'),localMedia=await localPage('media')
    assert.equal(localDb.files.length,0);assert.equal(localDb.item.protectedCount,2)
    assert(localCache.files[0].path.endsWith(path.join('Cache','owned.tmp')));assert.equal(localCache.total,1);assert.equal(localCache.item.protectedCount,2)
    const allImages=await page.evaluate(id=>window.diskCollie.storageLocalSelect({id,group:'images'}),localMedia.item.id)
    assert.equal(localMedia.files.length,100);assert.equal(allImages.length,131)
    assert(allImages.every(file=>file.path.endsWith('.jpg')))
    const runningApps=await page.evaluate(()=>window.diskCollie.storageLocalStatus());assert(Array.isArray(runningApps))
    await app.evaluate(({shell})=>{globalThis.__reviewRevealed=[];shell.showItemInFolder=target=>globalThis.__reviewRevealed.push(target)})
    await page.evaluate(async ids=>{for(const id of ids)await window.diskCollie.storageLocalReveal(id)},[localMedia.files[0].id,localCache.files[0].id])
    assert.deepEqual(await app.evaluate(()=>globalThis.__reviewRevealed),[localMedia.files[0].path,localCache.files[0].path])
    assert(await page.evaluate(ids=>window.diskCollie.storageLocalClean({ids,acknowledgeData:true}).then(()=>false,()=>true),[localDb.item.id]),'Protected database inventories must not authorize removal')
    assert(await page.evaluate(ids=>window.diskCollie.storageLocalClean({ids,acknowledgeData:false}).then(()=>false,()=>true),[localMedia.files[0].id]),'Attachments require explicit acknowledgement')
    const localRemoval=await page.evaluate(id=>window.diskCollie.storageLocalClean({ids:[id],acknowledgeData:false}).catch(error=>({blocked:String(error)})),localCache.files[0].id)
    if(localRemoval.blocked){assert.match(localRemoval.blocked,/仍在运行|is running|実行中/);assert(existsSync(localCache.files[0].path))}
    else{assert.equal(localRemoval.items,1);assert(!existsSync(localCache.files[0].path))}
    assert(existsSync(localMedia.files[0].path),'Unselected media must remain untouched')
    assert.equal(readFileSync(path.join(localRoot,'messages.db'),'utf8'),'synthetic chat database')
    for(const name of ['Cache/owned.dat','Cache/owned.bin','messages.db-wal'])assert.equal(readFileSync(path.join(localRoot,name),'utf8'),'protected data')
    // Exercise the running-app guidance without quitting or changing any real user app.
    await app.evaluate(({ipcMain})=>{globalThis.__reviewRunningApps=['WeChat'];ipcMain.removeHandler('diskcollie:storage:local-status');ipcMain.handle('diskcollie:storage:local-status',()=>globalThis.__reviewRunningApps)})
    await page.getByRole('tab',{name:'本地应用空间',exact:true}).click()
    await page.getByRole('tabpanel').getByRole('button',{name:'开始扫描',exact:true}).click()
    await page.getByRole('tabpanel').getByRole('button',{name:'查看文件',exact:true}).first().click()
    const localDialog=page.locator('.review-files-dialog');await localDialog.getByText(/WeChat 仍在运行/).waitFor()
    await localDialog.getByRole('checkbox',{name:'全选图片（131 个文件）',exact:true}).check()
    await localDialog.getByRole('button',{name:'移到废纸篓',exact:true}).click()
    const localConfirm=page.getByRole('dialog');await localConfirm.getByRole('checkbox').check()
    assert(await localConfirm.getByRole('button',{name:'确认执行',exact:true}).isDisabled(),'Running apps block execution before any attempt')
    await app.evaluate(()=>{globalThis.__reviewRunningApps=[]})
    await localConfirm.getByRole('button',{name:'重新检查运行状态',exact:true}).click()
    await localConfirm.getByText('相关应用已退出，可以继续审阅。',{exact:true}).waitFor()
    assert(await localConfirm.getByRole('button',{name:'确认执行',exact:true}).isEnabled())
    await localConfirm.getByRole('button',{name:'取消',exact:true}).click()
    assert.match(await page.getByRole('tabpanel').locator('.review-footer').innerText(),/131/,'Rechecking and cancellation preserve the complete type selection')
    const developer=await page.evaluate(()=>window.diskCollie.storageDeepScan()),source=developer.items.flatMap(item=>item.sources).find(source=>source.path===cache)
    assert(source,'Developer review must find owned Bun cache');const preview=await page.evaluate(id=>window.diskCollie.storageDeepPreview({id}),source.id)
    assert.equal(preview.files.length,1);assert(preview.files[0].path.endsWith('owned-cache.bin'));assert.equal(readFileSync(keep,'utf8'),'synthetic session')
    if(source.status==='ready'){const result=await page.evaluate(id=>window.diskCollie.storageDeepClean({ids:[id],skipRunning:false}),source.id);assert.equal(result.failures,0);assert.equal(result.recovery[0].method,'permanent');assert(!existsSync(path.join(cache,'owned-cache.bin')))}
    assert.equal(readFileSync(path.join(cache,'config.json'),'utf8'),'synthetic protected config')
    await app.evaluate(({BrowserWindow})=>{const window=BrowserWindow.getAllWindows()[0];window.show();window.focus()})
    await page.locator('.nav-button[title="进程管理"]').click()
    await page.getByRole('button',{name:'暂停刷新',exact:true}).click()
    const realMetrics=await page.evaluate(()=>window.diskCollie.getProcessMetrics())
    const first={pid:800001,name:'Owned first',command:'/owned/first',cpuPercent:58.7,memoryPercent:1,memoryBytes:1024**2,isSystem:false}
    const second={...first,pid:800002,name:'Owned second',command:'/owned/second',cpuPercent:2}
    await app.evaluate(({ipcMain},metrics)=>{globalThis.__reviewMetrics=metrics;ipcMain.removeHandler('diskcollie:processes:get');ipcMain.handle('diskcollie:processes:get',()=>globalThis.__reviewMetrics)},{...realMetrics,processes:[first,second]})
    await page.getByRole('searchbox').fill('Owned')
    await page.getByRole('button',{name:'继续刷新',exact:true}).click()
    await page.waitForFunction(()=>document.querySelector('.space-process-row [data-cpu]')?.dataset.cpu==='58.7')
    const firstRow=page.locator('.space-process-row').first();await firstRow.hover();await firstRow.locator('.ai-action').focus()
    await app.evaluate((_,metrics)=>{globalThis.__reviewMetrics=metrics},{...realMetrics,processes:[{...first,cpuPercent:0.4},{...second,cpuPercent:70}]})
    await page.waitForFunction(()=>document.querySelector('.space-process-row [data-cpu]')?.dataset.cpu==='70')
    assert.match(await firstRow.innerText(),/Owned second/)
    await page.getByRole('columnheader',{name:/CPU/}).getByRole('button').click()
    await page.waitForFunction(()=>document.querySelector('.space-process-row [data-cpu]')?.dataset.cpu==='0.4')
    assert.deepEqual(errors,[]);await app.close();app=await launch();page=await app.firstWindow();await page.locator('.nav-button[title="首页"]').waitFor({timeout:20000})
    const restored=await page.evaluate(()=>window.diskCollie.storageState());assert(restored.history.some(item=>item.recovery?.filter(entry=>entry.method==='trash').length===2));assert.deepEqual(await page.evaluate(()=>window.diskCollie.storagePending()),[])
    console.log('Review smoke passed: chosen scopes, 8 KiB duplicate verification, pending snapshots across rescans, changed-file batch rejection, real owned Trash operations, persisted recovery methods, photo selection/ignore/Trash and survivors, accurate/resumable photo counts, category-specific app files with guarded cleanup, strict live CPU sort while hovered/focused, developer cache and protected settings.')
  }finally{await app?.close().catch(()=>undefined);rmSync(profile,{recursive:true,force:true});rmSync(fixture,{recursive:true,force:true})}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))await verifyReviewElectron()
