import assert from 'node:assert/strict'

async function navigate(page,name){
  await page.locator('.nav-button').filter({hasText:name}).filter({visible:true}).click()
  await page.getByRole('status').filter({hasText:'読み込み中…'}).waitFor({state:'hidden'})
}
async function verifyLayout(page,label){
  const overflow=await page.evaluate(()=>({document:document.documentElement.scrollWidth-document.documentElement.clientWidth,content:document.querySelector('.page-stack').scrollWidth-document.querySelector('.page-stack').clientWidth}))
  assert(overflow.document<=1&&overflow.content<=1,`${label}: Japanese content overflows ${JSON.stringify(overflow)}`)
  const text=await page.locator('.page-stack').innerText()
  assert(!/(?:legacy|runtime)\.[a-z_]+|尚未扫描|没有可优化|重新扫描|设置与历史记录|No optimizable|Try again|No usage record|Last checked|optimizations available/.test(text),`${label}: untranslated content`)
}
export async function verifyJapaneseUi(browser,baseUrl,viewport,directory){
  const page=await browser.newPage({viewport}),errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  try{
    await page.goto(baseUrl+'?demoScanMs=3000')
    await navigate(page,'设置')
    await page.getByTestId('language-selector').selectOption('ja-JP')
    await page.waitForFunction(()=>document.documentElement.lang==='ja-JP')
    const fonts=await page.evaluate(()=>getComputedStyle(document.body).fontFamily)
    assert(fonts.includes('Hiragino Sans')&&!/PingFang SC|Microsoft YaHei/.test(fonts),'Japanese UI must use Japanese font fallbacks')
    assert.equal(await page.getByTestId('language-selector').getAttribute('aria-label'),'言語')
    await page.getByRole('combobox',{name:'AI の会話の保存期間',exact:true}).waitFor()
    await page.getByRole('radio',{name:'ポーセリンレッド',exact:true}).waitFor()
    assert.match(await page.locator('#provider-preset').innerText(),/カスタム OpenAI 互換 API/)
    await verifyLayout(page,'Japanese settings')
    await page.screenshot({path:`${directory}/${viewport.width}-settings-ja.png`})
    await navigate(page,'ターミナル')
    const terminal=page.locator('.terminal-cleanup')
    await terminal.locator('.terminal-scan-area').waitFor()
    assert.equal(await terminal.locator('.cleanup-workspace').count(),0,'Language changes must not skip the first scan')
    await terminal.locator('.cleanup-workspace').waitFor({timeout:15000})
    assert.equal(await terminal.locator('.cleanup-scan-button').innerText(),'再スキャン')
    assert.match(await terminal.innerText(),/シェル起動時に NVM/)
    assert.match(await terminal.locator('.page-command-summary').innerText(),/最終確認：.*最適化可能な項目 2 件/)
    await verifyLayout(page,'Japanese terminal')
    await page.screenshot({path:`${directory}/${viewport.width}-terminal-ja.png`})
    for(const [nav,heading]of [['概要','コンピュータの概要'],['大きなファイル','大きなファイル'],['重複ファイル','重複ファイル'],['ストレージ分析','ストレージ分析'],['プライバシー','プライバシークリーンアップ'],['アプリ','アプリ管理'],['プロセス','プロセス'],['起動項目','起動項目の最適化'],['クリーンアップ相談','クリーンアップ相談']]){
      await navigate(page,nav)
      await page.getByRole('heading',{name:heading,exact:true}).filter({visible:true}).waitFor()
      await verifyLayout(page,`Japanese ${nav}`)
    }
    await navigate(page,'大きなファイル')
    await page.locator('.space-file-row').first().locator('input').check()
    await page.getByRole('region',{name:'一括操作'}).getByRole('button',{name:'選択項目を削除',exact:true}).click()
    const dialog=page.getByRole('dialog')
    await dialog.waitFor()
    assert.match(await dialog.innerText(),/ファイルをシステムのゴミ箱に移動します/)
    const box=await dialog.boundingBox()
    assert(box.x>=0&&box.x+box.width<=viewport.width+1,'Japanese confirmation must fit')
    await page.screenshot({path:`${directory}/${viewport.width}-confirmation-ja.png`})
    await dialog.getByRole('button',{name:'キャンセル',exact:true}).click()
    assert.equal(await page.locator('.space-file-row input:checked').count(),1,'Cancelling must retain the selection')
    await navigate(page,'設定')
    await page.getByTestId('language-selector').selectOption('en-US')
    await page.waitForFunction(()=>document.documentElement.lang==='en-US')
    await page.getByRole('combobox',{name:'AI conversation retention',exact:true}).waitFor()
    assert.deepEqual(errors,[])
  }finally{await page.close()}
}
