import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'

/** Exercise the actual Electron boundary using only inert pages and read-only IPC. */
export async function verifyElectronSecurity(application,page,profile){
  const originalUrl=page.url()
  await application.evaluate(({BrowserWindow})=>{
    const main=BrowserWindow.getAllWindows()[0]
    globalThis.__smokeNavigationSeen=false
    main.webContents.once('will-frame-navigate',()=>{globalThis.__smokeNavigationSeen=true})
  })
  await page.evaluate(()=>{const link=document.createElement('a');link.href='https://diskcollie-navigation.invalid/';document.body.append(link);link.click();link.remove()})
  for(let attempt=0;attempt<50&&!await application.evaluate(()=>globalThis.__smokeNavigationSeen);attempt++)await page.waitForTimeout(20)
  assert(await application.evaluate(()=>globalThis.__smokeNavigationSeen),'Must exercise a real navigation request')
  assert.equal(page.url(),originalUrl,'External navigation must be blocked')
  await application.evaluate(()=>{delete globalThis.__smokeNavigationSeen})
  await page.evaluate(()=>window.open('https://diskcollie-popup.invalid/'))
  await page.waitForTimeout(100)
  assert.equal(await application.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().length),1,'Popups must be denied')
  const denied=await application.evaluate(async({BrowserWindow,app})=>{
    const preload=process.getBuiltinModule('node:path').join(app.getAppPath(),'out/preload/index.js')
    const probe=new BrowserWindow({show:false,webPreferences:{preload,contextIsolation:true,nodeIntegration:false,sandbox:true}})
    try{
      await probe.loadURL('data:text/html,<title>Owned IPC probe</title>')
      return await probe.webContents.executeJavaScript("(async()=>{try {await window.diskCollie.getVersion();return {rejected:false}}catch(error){return {rejected:true,message:String(error),bridge:typeof window.diskCollie}}})()")
    }finally{probe.destroy()}
  })
  assert(denied.rejected&&/Untrusted application request/.test(denied.message),'The preload bridge in an untrusted window must not invoke privileged IPC: '+JSON.stringify(denied))
  assert(await page.evaluate(()=>window.diskCollie.trashDiskUsageNode('owned-invalid-id').then(()=>false,error=>String(error).includes('No handler registered'))),'Legacy deletion must have no IPC handler')
  // Reset Playwright's provisional navigation state after Electron cancels the request.
  await page.reload({waitUntil:'domcontentloaded'})
  await page.locator('.nav-button[title="首页"]').waitFor()

  // The second launch must exit before opening the shared database or another window.
  const {executable,testFlags}=await application.evaluate(({app})=>({
    executable:process.execPath,
    // Keep the second process consistent with Playwright's Linux CI launch.
    testFlags:process.platform==='linux'&&app.commandLine.hasSwitch('no-sandbox')?['--no-sandbox']:[]
  }))
  let duplicateErrors=''
  const duplicate=spawn(executable,[...testFlags,...(process.env.DISKCOLLIE_SMOKE_EXECUTABLE?[]:['.']),`--user-data-dir=${profile}`],{env:{...process.env,DISKCOLLIE_TEST_RUN:'1'},stdio:['ignore','ignore','pipe']})
  duplicate.stderr.on('data',chunk=>{duplicateErrors=(duplicateErrors+chunk.toString()).slice(-8000)})
  const result=await new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>{duplicate.kill('SIGKILL');reject(new Error('Second instance did not exit'))},15000)
    duplicate.once('error',error=>{clearTimeout(timeout);reject(error)})
    duplicate.once('exit',(code,signal)=>{clearTimeout(timeout);resolve({code,signal})})
  })
  assert.deepEqual(result,{code:0,signal:null},'Second instance must exit successfully: '+duplicateErrors)
  assert.equal(await application.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().length),1)
  assert(await page.evaluate(()=>window.diskCollie.getVersion()),'The original instance must remain responsive')

  await page.evaluate(()=>{window.__languageScans=0;window.__stopLanguageScans=window.diskCollie.onScanProgress(()=>window.__languageScans++)})
  try{
    await page.locator('.nav-button[title="设置"]').click()
    await page.getByRole('combobox',{name:'Language',exact:true}).selectOption('en-US')
    await page.waitForFunction(()=>document.documentElement.lang==='en-US')
    await page.getByRole('combobox',{name:'Language',exact:true}).selectOption('zh-CN')
    await page.waitForFunction(()=>document.documentElement.lang==='zh-CN')
    await page.waitForTimeout(350)
    assert.equal(await page.evaluate(()=>window.__languageScans),0,'Changing language before the first scan must not start discovery')
  }finally{await page.evaluate(()=>{window.__stopLanguageScans();delete window.__stopLanguageScans;delete window.__languageScans})}
}
