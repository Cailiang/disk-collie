import {acknowledgeMessage} from './message-smoke.mjs'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'

// Exercise the production Renderer, IPC, encrypted store and SDK against a
// loopback provider. Only synthetic credentials are used by this test.
export async function verifyProviderKeyEditing(page) {
  const requests = []
  let releaseDelayedModels
  let markDelayedRequested
  let markDelayedServed
  const delayedModels = new Promise((resolve) => { releaseDelayedModels = resolve })
  const delayedRequested = new Promise((resolve) => { markDelayedRequested = resolve })
  const delayedServed = new Promise((resolve) => { markDelayedServed = resolve })
  const server = createServer(async (request, response) => {
    const chunks = []
    for await (const chunk of request) chunks.push(chunk)
    const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : null
    requests.push({ path: request.url, authorization: request.headers.authorization, body })
    response.setHeader('content-type', 'application/json')
    if (request.url === '/v1/models') {
      const delayed = request.headers.authorization === 'Bearer smoke-delayed-5555'
      if (delayed) {
        markDelayedRequested()
        await delayedModels
      }
      response.end(JSON.stringify({ data: [{ id: delayed ? 'stale-model' : 'smoke-model' }] }), () => {
        if (delayed) markDelayedServed()
      })
      return
    }
    if (request.headers.authorization === 'Bearer smoke-invalid-3333') {
      response.writeHead(401)
      response.end(JSON.stringify({ error: { message: 'Synthetic invalid credential' } }))
      return
    }
    if (request.url === '/v1/responses') {
      if (body.store !== false || body.previous_response_id || body.input.some((item) => item.type === 'item_reference' || item.id != null)) {
        response.writeHead(502)
        response.end(JSON.stringify({error:{message:'Upstream request failed'}}))
        return
      }
      const probe = !body.input.some((item) => item.type === 'function_call_output')
      response.end(JSON.stringify({id: probe ? 'resp_probe' : 'resp_followup', output: probe ? [
        {type:'reasoning',id:'rs_probe',summary:[],encrypted_content:'opaque-smoke-reasoning'},
        {type:'message',id:'msg_probe',role:'assistant',phase:'commentary',content:[{type:'output_text',text:'Checking the connection.',annotations:[]}]},
        {type:'function_call',id:'fc_probe',call_id:'call_probe',name:'connection_probe',arguments:'{"acknowledgement":"ready"}'}
      ] : [{type:'message',id:'msg_followup',role:'assistant',content:[{type:'output_text',text:'OK',annotations:[]}]}],usage:{input_tokens:1,output_tokens:1}}))
      return
    }
    const probe = body?.tools?.some((item) => item.function?.name === 'connection_probe') &&
      !body.messages.some((item) => item.role === 'tool')
    response.end(JSON.stringify({
      id: 'smoke-response', object: 'chat.completion', created: 1, model: 'smoke-model',
      choices: [{ index: 0, finish_reason: probe ? 'tool_calls' : 'stop', message: probe
        ? { role: 'assistant', content: null, tool_calls: [{ id: 'smoke-call', type: 'function',
            function: { name: 'connection_probe', arguments: '{"acknowledgement":"ready"}' } }] }
        : { role: 'assistant', content: 'OK' } }],
      usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 }
    }))
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  try {
    const input = {
      name: 'Key editing regression',
      type: 'openai-compatible', baseUrl: `http://127.0.0.1:${server.address().port}/v1`,
      model: 'smoke-model', apiKey: 'smoke-original-1111'
    }
    await page.locator('.nav-button[title="设置"]').click()
    await page.getByRole('button', { name: '添加供应商', exact: true }).click()
    assert.equal(await page.locator('#provider-preset').inputValue(), 'custom')
    assert.equal(await page.locator('#provider-preset option[value="antigravity"]').count(), 0,
      'A third-party gateway must not appear as an official preset')
    for (const id of ['provider-name', 'provider-url', 'provider-key', 'provider-model']) {
      assert.equal(await page.locator(`#${id}`).inputValue(), '', 'New custom providers must start blank')
    }
    await page.locator('#provider-preset').selectOption('openai')
    assert.equal(await page.locator('#provider-url').inputValue(), 'https://api.openai.com/v1')
    assert.equal(await page.locator('#provider-url').getAttribute('readonly'), '')
    await page.locator('#provider-preset').selectOption('custom')
    assert.equal(await page.locator('#provider-url').getAttribute('readonly'), null)
    await page.locator('#provider-name').fill(input.name)
    await page.locator('#provider-url').fill(input.baseUrl)
    const key = page.locator('#provider-key')
    const fetchModels = page.getByRole('button', { name: '获取模型列表', exact: true })
    const save = page.getByRole('button', { name: '保存配置', exact: true })
    const discoverAndSelect = async () => {
      await fetchModels.click()
      await page.locator('#provider-model option[value="smoke-model"]').waitFor({ state: 'attached' })
      await page.locator('#provider-model').selectOption('smoke-model')
    }
    await key.fill(input.apiKey)
    // This interval exceeds the former automatic discovery debounce.
    await page.waitForTimeout(900)
    assert.equal(requests.length, 0, 'Typing provider details must not make automatic network requests')
    assert(await save.isDisabled(), 'A new provider needs an explicitly selected model')
    await fetchModels.click()
    await page.locator('#provider-model option[value="smoke-model"]').waitFor({ state: 'attached' })
    assert.equal(await page.locator('#provider-model').inputValue(), '', 'Fetching must let the user select a model')
    await page.locator('#provider-model').selectOption('smoke-model')
    await save.click()
    await page.waitForFunction(() => document.querySelector('#provider-key')?.placeholder === '••••1111')
    await acknowledgeMessage(page, /已加密保存/)
    const created = await page.evaluate(async (name) =>
      (await window.diskCollie.listAgentProviders()).find((item) => item.name === name), input.name)
    assert(created, 'The new custom provider must be saved through the Renderer')

    await key.fill('smoke-delayed-5555')
    await fetchModels.click()
    await delayedRequested
    await key.fill('smoke-replacement-2222')
    await discoverAndSelect()
    releaseDelayedModels()
    await delayedServed
    // Discovery runs in Electron's main process; allow its response IPC to settle.
    await page.waitForTimeout(250)
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    assert.equal(await page.locator('#provider-model option[value="stale-model"]').count(), 0,
      'A stale discovery result must not overwrite a newer connection')
    assert.equal(await page.locator('#provider-model').inputValue(), 'smoke-model')
    await page.locator('#provider-name').fill('Edited local copy')
    await page.getByRole('button', { name: '测试连接', exact: true }).click()
    await page.locator('.provider-editor-header .risk-label').filter({ hasText: '已连接' }).waitFor()
    await acknowledgeMessage(page,/工具调用|tool/i)
    assert.equal(await key.inputValue(), 'smoke-replacement-2222', 'Testing must retain the unsaved replacement key')
    assert.equal(await page.locator('#provider-name').inputValue(), 'Edited local copy')
    assert(requests.some((request) => request.path === '/v1/chat/completions' &&
      request.authorization === 'Bearer smoke-replacement-2222'), 'Connection test must use the replacement key')

    await save.click()
    await page.waitForFunction(() => {
      const key = document.querySelector('#provider-key')
      return key?.value === '' && key.placeholder === '••••2222'
    })
    await acknowledgeMessage(page, /已加密保存/)
    await page.reload()
    await page.locator('.nav-button[title="首页"]').waitFor({ timeout: 60_000 })
    await page.locator('.nav-button[title="设置"]').click()
    await page.locator('.provider-item').filter({ hasText: 'Edited local copy' }).click()
    await page.waitForFunction(() => document.querySelector('#provider-key')?.placeholder === '••••2222')
    const offset = requests.length
    await page.getByRole('button', { name: '测试连接', exact: true }).click()
    await acknowledgeMessage(page,/工具调用|tool/i)
    await page.locator('.provider-editor-header .risk-label').filter({ hasText: '已连接' }).waitFor()
    const savedRequests = requests.slice(offset).filter((request) => request.path === '/v1/chat/completions')
    assert.equal(savedRequests.length, 2)
    assert(savedRequests.every((request) => request.authorization === 'Bearer smoke-replacement-2222'),
      'Requests after reload must use the encrypted saved replacement key')

    await page.locator('#provider-url').fill(`${input.baseUrl}/other`)
    assert.equal(await page.locator('#provider-model').inputValue(), '')
    assert.equal(await key.getAttribute('placeholder'), 'sk-...')
    assert(await fetchModels.isDisabled(), 'An edited endpoint must not reuse the saved key')
    assert(await save.isDisabled(), 'An edited endpoint must not reuse the saved model')
    assert.equal(await page.locator('.provider-editor-header .risk-label').innerText(), '未测试')
    await page.locator('#provider-url').fill(input.baseUrl)
    await key.fill('smoke-invalid-3333')
    await discoverAndSelect()
    await page.getByRole('button', { name: '测试连接', exact: true }).click()
    await page.locator('.provider-error-panel').filter({ hasText: '连接测试失败' }).waitFor()
    const failedMessage = await page.locator('.provider-error-panel').innerText()
    assert.match(failedMessage, /HTTP 401/)
    assert.match(failedMessage, /请求密钥和模型权限/)
    assert(!failedMessage.includes('Error invoking remote method'), 'Provider errors must omit Electron IPC wrappers')
    await acknowledgeMessage(page,/invalid|401|失败/i)
    assert.equal(await key.inputValue(), 'smoke-invalid-3333', 'Failed tests must retain edits too')
    const saved = await page.evaluate(async (id) => (await window.diskCollie.listAgentProviders()).find((item) => item.id === id), created.id)
    assert.equal(saved.keyHint, '••••2222', 'Testing must not save a draft key')
    assert(!('apiKey' in saved), 'Saved plaintext keys must not cross IPC')

    await key.fill('smoke-direct-save-4444')
    await discoverAndSelect()
    await save.click()
    await page.waitForFunction(() => document.querySelector('#provider-key')?.placeholder === '••••4444')
    await acknowledgeMessage(page,/已加密保存/)
    await page.locator('#provider-name').fill('Renamed without changing the key')
    await page.getByRole('button', { name: '保存配置', exact: true }).click()
    await page.waitForFunction(() => document.querySelector('.provider-item.is-active strong')?.textContent === 'Renamed without changing the key')
    assert.equal(await key.getAttribute('placeholder'), '••••4444', 'Blank key must preserve the saved credential')
    await acknowledgeMessage(page,/已加密保存/)
    const finalOffset = requests.length
    await page.getByRole('button', { name: '测试连接', exact: true }).click()
    await acknowledgeMessage(page,/工具调用|tool/i)
    await page.locator('.provider-editor-header .risk-label').filter({ hasText: '已连接' }).waitFor()
    const finalRequests = requests.slice(finalOffset).filter((request) => request.path === '/v1/chat/completions')
    assert.equal(finalRequests.length, 2)
    assert(finalRequests.every((request) => request.authorization === 'Bearer smoke-direct-save-4444'))
    const imported = {
      id: 'cc-switch-smoke-antigravity', name: 'Imported legacy provider', type: 'antigravity',
      baseUrl: `http://127.0.0.1:${server.address().port}/v1beta`, model: 'gemini-imported',
      apiKey: 'smoke-imported-6666'
    }
    await page.evaluate((provider) => window.diskCollie.saveAgentProvider(provider), imported)
    await page.reload()
    await page.locator('.nav-button[title="首页"]').waitFor({ timeout: 60_000 })
    await page.locator('.nav-button[title="设置"]').click()
    await page.locator('.provider-item').filter({ hasText: imported.name }).click()
    await page.waitForFunction(() => document.querySelector('#provider-key')?.placeholder === '••••6666')
    assert.equal(await page.locator('#provider-preset').inputValue(), 'custom')
    assert.equal(await page.locator('#provider-url').getAttribute('readonly'), null)
    assert.equal(await page.locator('#provider-url').inputValue(), imported.baseUrl)
    assert.equal(await page.locator('#provider-model').inputValue(), imported.model)
    await page.locator('#provider-name').fill('Renamed imported provider')
    await save.click()
    await acknowledgeMessage(page, /已加密保存/)
    const preserved = await page.evaluate(async (id) =>
      (await window.diskCollie.listAgentProviders()).find((item) => item.id === id), imported.id)
    assert.equal(preserved.type, imported.type, 'Editing an imported provider must preserve its protocol')
    assert.equal(preserved.keyHint, '••••6666')
    assert.equal(preserved.model, imported.model)
    const responsesProvider = await page.evaluate((input) => window.diskCollie.saveAgentProvider(input), {
      name:'Imported Responses gateway',type:'openai',baseUrl:input.baseUrl,model:'gpt-6.1-sol',apiKey:'smoke-responses-8888'
    })
    await page.reload();await page.locator('.nav-button[title="首页"]').waitFor({timeout:60_000})
    await page.locator('.nav-button[title="设置"]').click()
    await page.locator('.provider-item').filter({hasText:responsesProvider.name}).click()
    const responsesOffset = requests.length
    await page.getByRole('button',{name:'测试连接',exact:true}).click()
    await page.locator('.provider-editor-header .risk-label').filter({hasText:'已连接'}).waitFor()
    await acknowledgeMessage(page,/工具调用|tool/i)
    const responsesRequests = requests.slice(responsesOffset).filter((request) => request.path === '/v1/responses')
    assert.equal(responsesRequests.length,2,'Responses connection test must complete the tool result round trip')
    assert(responsesRequests.every((request)=>request.body.store===false&&request.authorization==='Bearer smoke-responses-8888'))
    assert(responsesRequests[1].body.input.some((item)=>item.type==='function_call'&&item.name==='connection_probe'))
    assert(responsesRequests[1].body.input.some((item)=>item.type==='function_call_output'&&item.call_id==='call_probe'))
    assert(responsesRequests[1].body.input.some((item)=>item.type==='reasoning'&&item.encrypted_content==='opaque-smoke-reasoning'))
    assert(!responsesRequests[1].body.input.some((item)=>item.type==='item_reference'))
    assert(responsesRequests[1].body.input.every((item)=>item.id==null),'Stateless Responses must not resend server item IDs')
    assert(responsesRequests[1].body.input.some((item)=>item.role==='assistant'&&item.content?.some((part)=>part.text==='Checking the connection.')))
    console.log('Responses gateway passed: encrypted saved key, complete tool history and reasoning, no server-side references')
    // Reproduce the stale Renderer/main scan split that used to reject app explanations.
    const explanationProvider=await page.evaluate(input=>window.diskCollie.saveAgentProvider(input),{name:'Owned item explanation',type:'openai-compatible',baseUrl:`http://127.0.0.1:${server.address().port}/v1`,model:'smoke-model',apiKey:'smoke-explanation-7777'})
    await page.evaluate(id=>window.diskCollie.setDefaultAgentProvider(id),explanationProvider.id)
    await page.reload();await page.locator('.nav-button[title="首页"]').waitFor({timeout:60000})
    const originalSettings=await page.evaluate(()=>window.diskCollie.getAppSettings())
    assert(originalSettings.scanExcludedDirectories.length,'Owned exclusion fixture must exist')
    try{
      await page.evaluate(()=>window.diskCollie.updateAppSettings({scanExcludedDirectories:[]}))
      const offset=requests.length
      await page.locator('.nav-button[title="应用管理"]').click();await page.locator('.space-app-row').first().waitFor()
      const names=await page.locator('.space-app-row .manager-app-name strong').allTextContents()
      const appName=names.find(name=>name==='The Unarchiver')||names[0]
      assert(appName,'Application inventory must supply the selected app metadata')
      await page.getByRole('button',{name:'询问 AI '+appName,exact:true}).first().click()
      const task=page.locator('.ai-task-row').filter({has:page.getByText(appName,{exact:true})})
      await task.locator('.ai-task-copy small').filter({hasText:'分析完成'}).waitFor({timeout:30000})
      assert.equal(await page.locator('.ai-task-row.phase-failed').count(),0)
      const explanationRequests=requests.slice(offset).filter(request=>request.path==='/v1/chat/completions')
      assert.equal(explanationRequests.length,1)
      assert.equal(explanationRequests[0].body.tools?.length||0,0,'Scoped explanations must have no maintenance tools')
      assert(JSON.stringify(explanationRequests[0].body.messages).includes(appName))
      const runs=await page.evaluate(()=>window.diskCollie.listAgentRuns())
      const run=runs.find(run=>run.prompt.includes(appName));assert.equal(run.status,'completed');assert.deepEqual(run.plan,[])
      console.log('Application AI passed: selected real app, no health scan result, direct SDK explanation, no maintenance tools or plan')
    }finally{await page.evaluate(directories=>window.diskCollie.updateAppSettings({scanExcludedDirectories:directories}),originalSettings.scanExcludedDirectories)}
    console.log('Provider regression passed: explicit custom setup, model selection, discovery race, endpoint isolation, encrypted key editing, reload, failure and blank-key preservation')
  } finally {
    releaseDelayedModels()
    await new Promise((resolve) => server.close(resolve))
  }
}
