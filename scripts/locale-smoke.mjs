import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {_electron} from 'playwright-core'

// Supply OS language preferences before app readiness without a production override.
if (!process.env.DISKCOLLIE_SMOKE_EXECUTABLE) {
  const root=mkdtempSync(path.join(tmpdir(),'diskcollie-first-language-'))
  let app
  async function launch(profile,systemLanguage) {
    const bootstrap=path.join(root,'system-language.cjs')
    writeFileSync(bootstrap,`const {app}=require('electron');app.getPreferredSystemLanguages=()=>${JSON.stringify([systemLanguage])};`)
    app=await _electron.launch({args:['-r',bootstrap,'.',`--user-data-dir=${profile}`],env:{...process.env,DISKCOLLIE_TEST_RUN:'1'}})
    return app.firstWindow()
  }
  try {
    for(const [system,expected] of [['ja-JP','ja-JP'],['en-GB','en-US'],['de-DE','en-US']]) {
      const profile=path.join(root,system),page=await launch(profile,system)
      await page.waitForFunction(language=>document.documentElement.lang===language,expected)
      await page.locator('.brand-version').waitFor()
      assert.equal(await page.evaluate(()=>window.diskCollie.initialLanguage),expected)
      assert.equal((await page.evaluate(()=>window.diskCollie.getAppSettings())).language,expected)
      if(expected==='ja-JP') {
        assert.match(await page.locator('.sidebar').innerText(),/概要/)
        await page.evaluate(()=>window.diskCollie.updateAppSettings({language:'en-US',theme:'graphite'}))
        // Block the renderer bundle so the assertions observe preload's boot screen,
        // before React or the asynchronous settings request can correct it.
        await page.route('**/assets/*.js',route=>route.abort())
        await page.reload({waitUntil:'domcontentloaded'})
        assert.equal(await page.evaluate(()=>window.diskCollie.initialLanguage),'en-US')
        assert.equal(await page.locator('html').getAttribute('lang'),'en-US')
        assert.equal(await page.locator('html').getAttribute('data-theme'),'graphite')
        assert.equal(await page.locator('.boot-screen').getAttribute('aria-label'),'Starting DiskCollie')
        assert.equal(await page.locator('.boot-status span').innerText(),'Preparing your local workspace')
        await page.unroute('**/assets/*.js')
        await page.reload()
        await page.locator('.brand-version').waitFor()
        assert.match(await page.locator('.sidebar').innerText(),/Overview/)
        await app.close();app=null
        const reopened=await launch(profile,'zh-CN')
        await reopened.locator('.brand-version').waitFor()
        assert.equal(await reopened.evaluate(()=>window.diskCollie.initialLanguage),'en-US')
        assert.equal(await reopened.locator('html').getAttribute('lang'),'en-US')
      }
      await app.close();app=null
    }
    console.log('First-launch language passed: Japanese, English, unsupported-language fallback, reload boot screen and persisted choice override.')
  } finally {await app?.close().catch(()=>undefined);rmSync(root,{recursive:true,force:true})}
}
