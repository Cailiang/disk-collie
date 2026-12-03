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
      for(const tab of ['developer','local','photos']){
        await page.getByRole('tab',{name:t[`review.${tab}`],exact:true}).click()
        if(tab==='developer'){
          const scan=panel.getByRole('button',{name:t['common.scan'],exact:true});if(await scan.count())await scan.click()
          await panel.locator('.review-developer-item').first().waitFor()
          assert.equal(await panel.locator('input:checked').count(),0,'Developer review must not auto-select sources')
          await panel.getByRole('button',{name:t['review.preview'],exact:true}).first().click();await page.locator('.review-preview-files').waitFor()
          await overflow(`${language} preview`);await page.keyboard.press('Escape')
        }else if(tab==='local'){
          const scan=panel.getByRole('button',{name:t['common.scan'],exact:true});if(await scan.count())await scan.click()
          await panel.locator('.review-row').first().waitFor();await panel.getByRole('button',{name:t['review.viewFiles'],exact:true}).first().click()
          const files=page.locator('.review-files-dialog');await files.locator('.review-row').first().waitFor()
          const fileDialogBounds=await files.boundingBox(),footerBounds=await files.locator('footer').boundingBox();assert(footerBounds.y>=0&&footerBounds.y+footerBounds.height<=viewport.height+1,'File actions remain visible without scrolling the dialog');assert(fileDialogBounds.x>=0)
          assert.equal(await files.locator('.review-row input:checked').count(),language==='zh-CN'?0:1,'Cancelled local selection survives language changes')
          await page.screenshot({path:`${directory}/${viewport.width}-review-local-${language}.png`})
          if(language==='zh-CN'){
            await files.getByRole('checkbox',{name:t['review.selectGroup'].replace('{name}',t['review.group.images']).replace('{count}','120'),exact:true}).check()
            assert.equal(await files.locator('.review-row input:checked').count(),100)
            assert.match(await files.locator('footer').innerText(),/120/)
            await files.getByRole('button',{name:t['common.more'],exact:true}).click()
            assert.equal(await files.locator('.review-row input:checked').count(),120,'Type selection includes files beyond the first page')
            await files.getByRole('button',{name:t['review.clearSelection'],exact:true}).click()
          }
          const reveal=files.locator('.review-row .icon-button').first();await reveal.hover();await page.getByRole('tooltip').filter({hasText:t['common.reveal']}).waitFor();await page.mouse.move(0,0)
          const paths=await files.locator('.review-row code').allTextContents();assert(paths.every(path=>/Media|Database|Caches|Preferences/.test(path)))
          await files.locator('.review-row input').first().check();await files.getByRole('button',{name:t['common.trash'],exact:true}).click()
          const confirm=page.getByRole('dialog');assert(await confirm.getByRole('button',{name:t['review.execute'],exact:true}).isDisabled())
          await confirm.getByRole('checkbox').check();assert(await confirm.getByRole('button',{name:t['review.execute'],exact:true}).isEnabled())
          await overflow(`${language} local confirmation`);await confirm.getByRole('button',{name:t['common.cancel'],exact:true}).click()
        }else if(tab==='photos'){
          const scan=panel.getByRole('button',{name:t['common.scan'],exact:true});if(await scan.count())await scan.click()
          await panel.locator('.review-photo img').first().waitFor()
          assert.equal(await panel.locator('input:checked').count(),0,'Similar photos must not auto-select copies');assert.equal(await panel.locator('input[type=checkbox]').count(),2)
          for(const [index,key] of ['common.reveal','file.ignore','common.trash'].entries()){
            const action=panel.locator('.review-photo').first().locator('.review-photo-actions button').nth(index);await action.hover();await page.getByRole('tooltip').filter({hasText:t[key]}).waitFor();await page.mouse.move(0,0)
          }
          await panel.getByRole('button',{name:t['review.comparePhotos'],exact:true}).click()
          const dialog=page.locator('.review-photo-dialog .space-dialog');await dialog.waitFor();assert.equal(await dialog.locator('img').count(),2)
          const pairTrash=dialog.locator('.review-photo-actions button').last();await pairTrash.focus();await page.getByRole('tooltip').filter({hasText:t['common.trash']}).waitFor();await pairTrash.blur()
          const box=await dialog.boundingBox();assert(box.x>=0&&box.x+box.width<=viewport.width+1)
          await page.screenshot({path:`${directory}/${viewport.width}-review-photos-${language}.png`});await page.keyboard.press('Escape')
          await panel.getByRole('button',{name:t['review.selectOtherPhotos'],exact:true}).click()
          assert.equal(await panel.locator('input:checked').count(),1);assert.equal(await panel.locator('input:disabled').count(),1)
          await panel.getByRole('button',{name:t['common.trash'],exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:t['common.cancel'],exact:true}).click()
          assert.equal(await panel.locator('input:checked').count(),1)
          await panel.getByRole('button',{name:t['review.clearSelection'],exact:true}).click()
        }
        await overflow(`${language}/${tab}`)
        assert(!/\b(?:review|storage|deep)\.[a-zA-Z]/.test(await panel.innerText()),'UI must not expose untranslated keys')
      }
      await page.screenshot({path:`${directory}/${viewport.width}-review-${language}.png`})
    }
    assert.equal(await page.getByRole('tab',{name:/最近操作|Recent operations/}).count(),0)
    await page.goto(baseUrl+'?demoReviewMs=3000');await page.locator('.settings-entry').click();await page.getByTestId('language-selector').selectOption('zh-CN');await page.locator('.nav-button[title="审阅中心"]').click()
    await page.getByRole('tab',{name:'本地应用空间',exact:true}).click();await page.getByRole('tabpanel').getByRole('button',{name:'开始扫描',exact:true}).click()
    await page.getByRole('tab',{name:'相似照片',exact:true}).click()
    const start=page.getByRole('tabpanel').getByRole('button',{name:'开始扫描',exact:true});assert(await start.isEnabled());await start.click()
    assert.equal(await page.locator('.review-tabs[role=tablist] .spinner').count(),2,'Local inventory and photo scanning must run independently')
    await page.locator('.review-photo').first().waitFor()
    await page.getByRole('tab',{name:'本地应用空间',exact:true}).click();await page.locator('.review-row').first().waitFor()
    assert.deepEqual(errors,[])
  }finally{await page.close()}
}
