import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

export async function verifyReviewUi(browser,baseUrl,viewport,directory){
  const page=await browser.newPage({viewport}),errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  const overflow=async(label)=>{
    const result=await page.evaluate(()=>({document:document.documentElement.scrollWidth-document.documentElement.clientWidth,content:document.querySelector('.page-stack').scrollWidth-document.querySelector('.page-stack').clientWidth}))
    assert(result.document<=1&&result.content<=1,`${label}: ${JSON.stringify(result)}`)
  }
  try{
    await page.goto(baseUrl);await page.locator('.device-health').waitFor()
    await page.locator('.nav-button[title="重复文件"]').click()
    await page.getByRole('combobox',{name:'最小文件大小'}).selectOption('8192')
    await page.getByRole('button',{name:'开始扫描',exact:true}).click();await page.locator('.space-duplicate-group').first().waitFor()
    await page.getByRole('combobox',{name:'选择副本时保留'}).selectOption('newest')
    await page.getByRole('button',{name:'选择所有多余副本',exact:true}).click()
    assert.equal(await page.locator('.space-duplicate-row input:not(:checked)').count(),await page.locator('.space-duplicate-group').count())
    await page.getByRole('button',{name:'清空选择',exact:true}).click()
    await page.locator('.nav-button[title="大文件"]').click();await page.locator('.space-file-row').first().waitFor()
    await page.locator('.space-file-row input').first().check()
    await page.getByRole('button',{name:'加入待处理清单',exact:true}).click()
    await page.getByRole('alertdialog').getByRole('button',{name:'知道了',exact:true}).click()
    await page.locator('.nav-button[title="审阅中心"]').click()
    await page.locator('.review-row').first().waitFor()
    assert.equal(await page.locator('.review-row').count(),1)
    await page.locator('.review-row input').check();await page.getByRole('button',{name:'审阅所选项目',exact:true}).click()
    await page.getByRole('dialog').getByRole('button',{name:'取消',exact:true}).click()
    assert.equal(await page.locator('.review-row input:checked').count(),1,'Cancel preserves pending selection')
    await overflow('pending');await page.screenshot({path:`${directory}/${viewport.width}-review-pending.png`})
    for(const language of ['zh-CN','ja-JP','en-US']){
      const t=JSON.parse(readFileSync(new URL(`../src/shared/locales/${language}.json`,import.meta.url),'utf8'))
      if(language!=='zh-CN'){
        await page.locator('.settings-entry').click();await page.getByTestId('language-selector').selectOption(language)
        await page.waitForFunction(language=>document.documentElement.lang===language,language)
        await page.locator(`.nav-button[title="${t['nav.review']}"]`).click()
      }
      const panel=page.getByRole('tabpanel')
      for(const tab of ['developer','local','photos','recent']){
        await page.getByRole('tab',{name:t[`review.${tab}`],exact:true}).click()
        if(tab==='developer'){
          const scan=panel.getByRole('button',{name:t['common.scan'],exact:true});if(await scan.count())await scan.click()
          await panel.locator('.review-developer-item').first().waitFor()
          assert.equal(await panel.locator('input:checked').count(),0,'Developer review must not auto-select sources')
          await panel.getByRole('button',{name:t['review.preview'],exact:true}).first().click();await page.locator('.review-preview-files').waitFor()
          await overflow(`${language} preview`);await page.keyboard.press('Escape')
        }else if(tab==='local'){
          const scan=panel.getByRole('button',{name:t['common.scan'],exact:true});if(await scan.count())await scan.click()
          await panel.locator('.review-row').first().waitFor();assert.equal(await panel.locator('input[type=checkbox]').count(),0,'Local app data is read-only')
        }else if(tab==='photos'){
          const scan=panel.getByRole('button',{name:t['common.scan'],exact:true});if(await scan.count())await scan.click()
          await panel.locator('.review-photo img').first().waitFor()
          assert.equal(await panel.locator('input[type=checkbox]').count(),0,'Similar photos must never auto-select copies')
          await panel.getByRole('button',{name:t['review.comparePhotos'],exact:true}).click()
          const dialog=page.locator('.review-photo-dialog .space-dialog');await dialog.waitFor();assert.equal(await dialog.locator('img').count(),2)
          const box=await dialog.boundingBox();assert(box.x>=0&&box.x+box.width<=viewport.width+1)
          await page.screenshot({path:`${directory}/${viewport.width}-review-photos-${language}.png`});await page.keyboard.press('Escape')
        }else assert(await panel.getByRole('button',{name:t['review.openTrash'],exact:true}).isVisible())
        await overflow(`${language}/${tab}`)
        assert(!/\b(?:review|storage|deep)\.[a-zA-Z]/.test(await panel.innerText()),'UI must not expose untranslated keys')
      }
      await page.screenshot({path:`${directory}/${viewport.width}-review-${language}.png`})
    }
    assert.deepEqual(errors,[])
  }finally{await page.close()}
}
