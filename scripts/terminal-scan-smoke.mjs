import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {_electron} from 'playwright-core'
import {acknowledgeMessage} from './message-smoke.mjs'

async function navigate(page,name){
  await page.locator('.nav-button').filter({hasText:name}).filter({visible:true}).click()
}
async function switchLanguage(page,language){
  await page.getByTestId('language-selector').selectOption(language)
  await page.waitForFunction(value=>document.documentElement.lang===value,language)
}
async function switchBeforeFirstScan(page){
  await navigate(page,'设置')
  await switchLanguage(page,'en-US')
  await switchLanguage(page,'ja-JP')
  await switchLanguage(page,'zh-CN')
}
function assertNoResults(terminal){
  return terminal.locator('.cleanup-summary-band,.cleanup-workspace,.cleanup-selection-bar').count().then(count=>assert.equal(count,0,'An unfinished scan must not claim any results'))
}

export async function verifyTerminalFirstScanUi(browser,baseUrl,viewport,directory){
  const page=await browser.newPage({viewport}),errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  try{
    await page.goto(baseUrl+'?demoScanMs=3000')
    await switchBeforeFirstScan(page)
    await navigate(page,'终端优化')
    const terminal=page.locator('.terminal-cleanup')
    await terminal.locator('.terminal-scan-area').waitFor()
    await assertNoResults(terminal)
    await page.screenshot({path:`${directory}/${viewport.width}-terminal-first-scan.png`})
    await terminal.locator('.cleanup-workspace').waitFor({timeout:15000})
    assert.match(await terminal.locator('.cleanup-scan-button').innerText(),/重新扫描/)
    assert.deepEqual(errors,[])
  }finally{await page.close()}
}

async function verifyTerminalElectron(){
  const profile=mkdtempSync(path.join(tmpdir(),'diskcollie-terminal-regression-'))
  writeFileSync(path.join(profile,'app-settings.json'),JSON.stringify({language:'zh-CN'}))
  let app
  try{
    const executablePath=process.env.DISKCOLLIE_SMOKE_EXECUTABLE
    app=await _electron.launch({...(executablePath?{executablePath}:{}),args:[...(process.platform==='linux'?['--password-store=gnome-libsecret',...(!executablePath?['-r',path.resolve('scripts/electron-secret-service.cjs')]:[])]:[]),...(executablePath?[]:['.']),`--user-data-dir=${profile}`],env:{...process.env,DISKCOLLIE_TEST_RUN:'1'}})
    const page=await app.firstWindow(),errors=[]
    page.on('pageerror',error=>errors.push(error.message))
    await page.locator('.nav-button[title="首页"]').waitFor()
    // Replace only this isolated test session's scan handler; never scan or edit user shell files.
    await app.evaluate(({ipcMain})=>{
      globalThis.__terminalScanCalls=[]
      ipcMain.removeHandler('diskcollie:scan')
      ipcMain.handle('diskcollie:scan',(_event,language)=>{
        globalThis.__terminalScanCalls.push(language)
        return new Promise((resolve,reject)=>{globalThis.__terminalResolve=resolve;globalThis.__terminalReject=reject})
      })
    })
    await switchBeforeFirstScan(page)
    assert.deepEqual(await app.evaluate(()=>globalThis.__terminalScanCalls),[])
    await navigate(page,'终端优化')
    const terminal=page.locator('.terminal-cleanup')
    await terminal.locator('.terminal-scan-area').waitFor()
    await assertNoResults(terminal)
    assert.deepEqual(await app.evaluate(()=>globalThis.__terminalScanCalls),['zh-CN'])
    await app.evaluate(()=>globalThis.__terminalReject(new Error('Owned terminal scan failure')))
    await terminal.locator('[data-scan-state="failed"]').waitFor()
    await acknowledgeMessage(page,/Owned terminal scan failure/)
    await assertNoResults(terminal)
    assert.equal(await terminal.locator('.cleanup-scan-button').innerText(),'重试')
    await navigate(page,'首页');await navigate(page,'终端优化')
    await terminal.locator('[data-scan-state="failed"]').waitFor()
    assert.equal(await app.evaluate(()=>globalThis.__terminalScanCalls.length),1,'Failure must not cause an automatic retry loop')
    await page.screenshot({path:'/tmp/diskcollie-terminal-failure.png'})
    await terminal.locator('.cleanup-scan-button').click()
    await terminal.locator('.terminal-scan-area').waitFor()
    assert.equal(await app.evaluate(()=>globalThis.__terminalScanCalls.length),2)
    const result={scanId:'owned-terminal-regression',startedAt:new Date().toISOString(),completedAt:new Date().toISOString(),system:{hostname:'Owned test',osVersion:'test'},candidates:[],applications:[],ignoredApplications:[],terminal:{shell:'zsh',baselineMs:null,startupMs:null,sampleCount:0,findings:[],configFiles:[]},timings:[],diagnostics:[],warnings:[]}
    await app.evaluate((_electron,value)=>globalThis.__terminalResolve(value),result)
    await terminal.locator('.cleanup-workspace').waitFor()
    assert.equal(await terminal.locator('.cleanup-scan-button').innerText(),'重新扫描')
    await navigate(page,'设置');await switchLanguage(page,'en-US')
    await page.waitForFunction(()=>!document.querySelector('.terminal-cleanup'))
    assert.deepEqual(await app.evaluate(()=>globalThis.__terminalScanCalls),['zh-CN','zh-CN','en-US'],'Existing scan results must be refreshed in the selected language')
    await app.evaluate((_electron,value)=>globalThis.__terminalResolve(value),result)
    await navigate(page,'Terminal')
    await terminal.locator('.cleanup-workspace').waitFor()
    await navigate(page,'Settings');await switchLanguage(page,'ja-JP')
    assert.deepEqual(await app.evaluate(()=>globalThis.__terminalScanCalls),['zh-CN','zh-CN','en-US','ja-JP'])
    await app.evaluate((_electron,value)=>globalThis.__terminalResolve(value),result)
    await navigate(page,'ターミナル')
    await terminal.locator('.cleanup-workspace').waitFor()
    assert.equal(await terminal.locator('.cleanup-scan-button').innerText(),'再スキャン')
    assert.match(await terminal.locator('.cleanup-empty').innerText(),/最適化できるターミナル起動項目はありません/)
    await app.close();app=null
    app=await _electron.launch({...(executablePath?{executablePath}:{}),args:[...(process.platform==='linux'?['--password-store=gnome-libsecret',...(!executablePath?['-r',path.resolve('scripts/electron-secret-service.cjs')]:[])]:[]),...(executablePath?[]:['.']),`--user-data-dir=${profile}`],env:{...process.env,DISKCOLLIE_TEST_RUN:'1'}})
    const reopened=await app.firstWindow()
    await reopened.waitForFunction(()=>document.documentElement.lang==='ja-JP')
    await navigate(reopened,'設定')
    assert.equal(await reopened.getByTestId('language-selector').inputValue(),'ja-JP')
    assert.deepEqual(errors,[])
    console.log('Terminal Electron regression passed: language before first scan, failure, retry, completed empty result and translated rescan.')
  }finally{await app?.close().catch(()=>undefined);rmSync(profile,{recursive:true,force:true})}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)await verifyTerminalElectron()
