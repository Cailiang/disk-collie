import assert from 'node:assert/strict'

export async function verifyRestartUpdateUi(browser,baseUrl,directory,viewports){
  for(const viewport of viewports){
    const store=await browser.newPage({viewport})
    try{
      await store.goto(baseUrl+'?demoUpdate=store-managed')
      await store.locator('.nav-button[title="设置"]').click()
      await store.locator('.software-update-row').getByText(/更新由 Microsoft Store 管理/).waitFor()
      assert.equal(await store.locator('.update-check-button,.brand-update-button,.brand-update-progress').count(),0,'Store installations must not offer direct updates')
      await store.locator('.store-startup-row').getByText(/Windows 设置.*启动/).waitFor()
      assert.equal(await store.locator('.store-startup-row input').count(),0,'Store startup is managed by Windows')
      await store.screenshot({path:`${directory}/${viewport.width}-store-settings.png`})
      if(viewport.width===390){
        await store.getByTestId('language-selector').selectOption('en-US')
        await store.locator('.software-update-row').getByText(/Updates are managed by Microsoft Store/).waitFor()
        await store.getByTestId('language-selector').selectOption('ja-JP')
        await store.locator('.software-update-row').getByText(/更新は Microsoft Store/).waitFor()
      }
    }finally{await store.close()}
    for(const phase of ['downloading','preparing']){
      const background=await browser.newPage({viewport})
      try{
        await background.goto(baseUrl+'?demoUpdate='+phase)
        await background.locator('.brand-update-progress').waitFor()
        assert.equal(await background.getByRole('button',{name:'重启并更新',exact:true}).count(),0)
        assert.equal(await background.locator('.app-update-dialog').count(),0,'Background updates must not block the workspace')
        await background.locator('.nav-button[title="设置"]').click()
        const copy=await background.locator('.software-update-row').innerText()
        assert.match(copy,phase==='preparing'?/后台准备更新.*可继续使用/:/后台下载 42%.*可继续使用/)
        assert.doesNotMatch(copy,/正在检查更新/)
        await background.screenshot({path:`${directory}/${viewport.width}-update-${phase}.png`})
        await background.locator('.nav-button[title="大文件"]').click();await background.locator('.space-large').waitFor()
      }finally{await background.close()}
    }
    const page=await browser.newPage({viewport})
    try{
      await page.goto(baseUrl+'?demoUpdate=downloaded')
      const ready=page.getByRole('button',{name:'重启并更新',exact:true})
      await ready.waitFor();assert.equal(await ready.innerText(),'','The compact restart entry is an icon with an accessible label')
      const compact=await ready.evaluate(button=>{const version=button.parentElement.querySelector('.brand-version').getBoundingClientRect(),box=button.getBoundingClientRect();return {width:box.width,height:box.height,centers:Math.abs((version.top+version.height/2)-(box.top+box.height/2))}})
      assert(compact.width<=24&&compact.height<=24&&compact.centers<=1,'Restart icon and version must share one line: '+JSON.stringify(compact))
      assert.equal(await ready.locator('.lucide-circle-arrow-up').count(),1)
      assert.match(await ready.getAttribute('title'),/需要重启/)
      assert(await page.locator('.brand').evaluate(node=>node.scrollWidth<=node.clientWidth+1),'Update entry must fit beside the brand')
      await page.screenshot({path:`${directory}/${viewport.width}-update-ready.png`})
      await ready.click();const dialog=page.locator('.app-update-dialog')
      await dialog.waitFor();assert.match(await dialog.innerText(),/关闭并安装更新.*自动重新打开/)
      assert.match(await dialog.innerText(),/请先完成当前操作/)
      const box=await dialog.locator('.space-dialog').boundingBox()
      assert(box.x>=0&&box.y>=0&&box.x+box.width<=viewport.width+1&&box.y+box.height<=viewport.height+1)
      await page.screenshot({path:`${directory}/${viewport.width}-update-confirm.png`})
      await dialog.getByRole('button',{name:'取消',exact:true}).click();await dialog.waitFor({state:'hidden'})
      assert(await ready.isVisible(),'Cancelling must keep the downloaded update available')
      await ready.click();await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'})
      await page.locator('.nav-button[title="设置"]').click()
      assert.match(await page.locator('.software-update-row').innerText(),/退出或重启后会自动安装/)
      if(viewport.width===390){
        await page.getByTestId('language-selector').selectOption('en-US')
        const english=page.getByRole('button',{name:'Restart and update',exact:true})
        await english.waitFor();assert(await page.locator('.brand').evaluate(node=>node.scrollWidth<=node.clientWidth+1))
        await english.click();assert.match(await dialog.innerText(),/close, install the update and reopen automatically/)
        assert(!/[\u4e00-\u9fff]/.test(await dialog.innerText()))
        await page.screenshot({path:`${directory}/390-update-confirm-en.png`})
        await dialog.getByRole('button',{name:'Restart and update',exact:true}).click()
      }else{
        await ready.click();await dialog.getByRole('button',{name:'重启并更新',exact:true}).click()
      }
      await page.locator('.app-update-installing').waitFor()
      assert.match(await page.locator('.app-update-installing').innerText(),/自动重新打开|reopen automatically/)
      await page.keyboard.press('Escape');assert(await page.locator('.app-update-installing').isVisible())
      assert.equal(await page.locator('.brand-update-button').count(),0)
      await page.screenshot({path:`${directory}/${viewport.width}-update-installing.png`})
    }finally{await page.close()}
  }
  console.log('App update UI passed: compact icon without wrapping, background download and native preparation, restart readiness, cancel/Escape, confirmation, installing status, English and four viewports')
}

export async function verifyRestartUpdateElectron(electronApp,page,version){
  // Wait for startup settings/providers before injecting a simulated updater state.
  await page.locator('.nav-button[title="设置"]').click()
  const providers=await page.evaluate(()=>window.diskCollie.listAgentProviders())
  if(providers.length)await page.locator('.provider-item').filter({hasText:providers[0].name}).first().waitFor()
  await page.locator('.page-stack').evaluate(node=>{node.scrollTop=0})
  const spacing=await page.locator('.settings-page').evaluate(node=>{
    const stack=node.closest('.page-stack').getBoundingClientRect(),title=node.querySelector('.settings-section-title').getBoundingClientRect()
    return {top:title.top-stack.top,left:title.left-node.getBoundingClientRect().left}
  })
  assert(spacing.top>=16&&spacing.top<=40&&Math.abs(spacing.left)<=1,'Packaged Settings must start at the content margin: '+JSON.stringify(spacing))
  // This isolated process must never install an update. Keep its simulated UI
  // events separate from the packaged app's real automatic update-check events.
  const state={currentVersion:version,latestVersion:'9.9.9',phase:'downloaded',updateAvailable:true,downloadPercent:100,checkedAt:new Date().toISOString(),error:null}
  await electronApp.evaluate(({ipcMain,BrowserWindow},state)=>{
    globalThis.__updateInstallCalls=0
    ipcMain.removeHandler('diskcollie:update:install')
    ipcMain.handle('diskcollie:update:install',()=>{globalThis.__updateInstallCalls++})
    const originals=BrowserWindow.getAllWindows().map(window=>{
      const contents=window.webContents,send=contents.send
      contents.send=function(channel,...args){if(channel!=='diskcollie:update-state')return send.call(this,channel,...args)}
      return {contents,send}
    })
    globalThis.__publishOwnedUpdate=state=>{for(const {contents,send} of originals)if(!contents.isDestroyed())send.call(contents,'diskcollie:update-state',state)}
    globalThis.__restoreUpdateEvents=()=>{for(const {contents,send} of originals)if(!contents.isDestroyed())contents.send=send}
    globalThis.__publishOwnedUpdate({...state,phase:'downloading',downloadPercent:42})
  },state)
  try{
    assert.equal(await page.getByRole('button',{name:'重启并更新',exact:true}).count(),0)
    await page.locator('.software-update-row').getByText(/后台下载 42%/).waitFor()
    await page.locator('.nav-button[title="大文件"]').click();await page.locator('.space-large').waitFor()
    await electronApp.evaluate((_electron,state)=>globalThis.__publishOwnedUpdate({...state,phase:'preparing'}),state)
    await page.locator('.brand-update-progress').waitFor();assert.equal(await page.getByRole('button',{name:'重启并更新',exact:true}).count(),0)
    await page.locator('.nav-button[title="设置"]').click();await page.locator('.software-update-row').getByText(/后台准备更新/).waitFor()
    await electronApp.evaluate((_electron,state)=>globalThis.__publishOwnedUpdate(state),state)
    const ready=page.getByRole('button',{name:'重启并更新',exact:true})
    await ready.waitFor();await ready.click()
    const dialog=page.locator('.app-update-dialog')
    assert.match(await dialog.innerText(),/9\.9\.9.*关闭并安装更新.*自动重新打开/)
    await dialog.getByRole('button',{name:'取消',exact:true}).click()
    assert.equal(await electronApp.evaluate(()=>globalThis.__updateInstallCalls),0)
    await ready.click();await dialog.getByRole('button',{name:'重启并更新',exact:true}).click()
    await page.locator('.app-update-installing').waitFor()
    // Main deliberately emits no installing event: feedback must be immediate.
    assert.equal(await electronApp.evaluate(()=>globalThis.__updateInstallCalls),1)
    assert.equal(await page.locator('.brand-update-button').count(),0)
    await electronApp.evaluate((_electron,state)=>globalThis.__publishOwnedUpdate({...state,phase:'error',error:'Owned synthetic update failure'}),state)
    await page.locator('.app-update-installing').waitFor({state:'hidden'})
    const failure=page.getByRole('alertdialog')
    await failure.waitFor();assert.match(await failure.innerText(),/Owned synthetic update failure/)
    await failure.getByRole('button',{name:'知道了',exact:true}).click()
    console.log('App update Electron passed: compact Settings position, explicit restart confirmation, cancel without IPC, one install IPC, immediate feedback and failure recovery')
  }finally{
    await electronApp.evaluate(()=>{globalThis.__restoreUpdateEvents();delete globalThis.__restoreUpdateEvents;delete globalThis.__publishOwnedUpdate})
  }
}
