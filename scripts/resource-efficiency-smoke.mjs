import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { createServer } from 'node:http'
import path from 'node:path'

export async function verifyResourceEfficiency(application, page, profile) {
  const modules = () => application.evaluate(({ app }) => Object.keys(process.getBuiltinModule('module').createRequire(app.getAppPath() + '/package.json').cache))
  assert(!(await modules()).some(name => /local-agent-runtime-|provider-factory-/.test(name)), 'AI runtime and providers must be absent at launch')
  assert.equal(await page.locator('.space-processes,.space-startup,.space-large,.space-disk,.space-privacy,.space-apps').count(), 0, 'Unused workspaces must not mount at launch')
  await page.locator('.nav-button[title="设置"]').click()
  await page.locator('.app-storage-settings').waitFor()
  await page.evaluate(() => {
    const originalSet = window.setInterval, originalClear = window.clearInterval
    const timers = new Set()
    window.__sampleProbe = { timers, ticks: 0, restore() { window.setInterval = originalSet; window.clearInterval = originalClear } }
    window.setInterval = (callback, delay, ...args) => {
      const id = originalSet(delay === 2500 ? () => { window.__sampleProbe.ticks++; callback(...args) } : callback, delay, ...args)
      if (delay === 2500) timers.add(id)
      return id
    }
    window.clearInterval = id => { timers.delete(id); originalClear(id) }
  })
  try {
    await page.locator('.nav-button[title="首页"]').click()
    await page.waitForFunction(() => window.__sampleProbe.timers.size === 1)
    await page.waitForFunction(() => window.__sampleProbe.ticks > 0)
    for (const action of ['hide', 'minimize']) {
      console.log(`Resource efficiency: ${action} must stop sampling`)
      await application.evaluate(({ BrowserWindow }, action) => BrowserWindow.getAllWindows()[0][action](), action)
      // A truly hidden window may stop requestAnimationFrame entirely.
      await page.waitForFunction(() => window.__sampleProbe.timers.size === 0, undefined, { polling: 100 })
      assert.equal(await page.evaluate(() => window.diskCollie.getWindowVisibility()), false)
      const ticks = await page.evaluate(() => window.__sampleProbe.ticks)
      await page.waitForTimeout(2800)
      assert.equal(await page.evaluate(() => window.__sampleProbe.ticks), ticks, 'Hidden and minimized windows must not sample')
      await application.evaluate(({ BrowserWindow }, action) => {
        const window = BrowserWindow.getAllWindows()[0]
        if (action === 'minimize') window.restore()
        window.show(); window.focus()
      }, action)
      await page.waitForFunction(() => window.__sampleProbe.timers.size === 1)
      assert.equal(await page.evaluate(() => window.diskCollie.getWindowVisibility()), true)
      assert.equal(await page.locator('.space-skip,a[href="#main-content"]').count(), 0, 'Window restore must not expose a floating skip-content link')
      await page.waitForFunction(previous => window.__sampleProbe.ticks > previous, ticks)
    }
    await page.locator('.nav-button[title="进程管理"]').click()
    await page.locator('.space-process-row').first().waitFor()
    const live = await page.evaluate(() => window.diskCollie.getProcessMetrics())
    assert(live.processes.length > 0 && live.memory.totalBytes > 0 && Number.isFinite(live.cpu.usagePercent))
    await page.waitForTimeout(1000)
    await page.evaluate(() => {
      window.__sampleProbe.homeChanges = 0
      window.__sampleProbe.homeObserver = new MutationObserver(records => { window.__sampleProbe.homeChanges += records.length })
      window.__sampleProbe.homeObserver.observe(document.querySelector('.space-overview'), { subtree: true, childList: true, attributes: true, characterData: true })
    })
    const processTicks = await page.evaluate(() => window.__sampleProbe.ticks)
    await page.waitForFunction(previous => window.__sampleProbe.ticks >= previous + 2, processTicks)
    assert.equal(await page.evaluate(() => window.__sampleProbe.homeChanges), 0, 'Live process refresh must not update the hidden home charts')
    await page.evaluate(() => window.__sampleProbe.homeObserver.disconnect())
    await page.getByRole('button', { name: '暂停刷新', exact: true }).click()
    await page.waitForFunction(() => window.__sampleProbe.timers.size === 0)
    await page.getByRole('button', { name: '继续刷新', exact: true }).click()
    await page.waitForFunction(() => window.__sampleProbe.timers.size === 1)
    await page.locator('.nav-button[title="首页"]').click()
    const chart = await page.locator('.overview-cpu-chart').evaluate(node => node.outerHTML)
    await page.waitForFunction(previous => document.querySelector('.overview-cpu-chart').outerHTML !== previous, chart)
    await page.locator('.nav-button[title="设置"]').click()
    await page.waitForFunction(() => window.__sampleProbe.timers.size === 0)
  } finally { await page.evaluate(() => { window.__sampleProbe.restore(); delete window.__sampleProbe }) }

  const settings = await page.evaluate(() => window.diskCollie.getAppSettings())
  const history = await page.evaluate(() => window.diskCollie.storageState().then(state => state.history))
  const providers = await page.evaluate(() => window.diskCollie.listAgentProviders())
  const keyPath=path.join(profile,'agent-master.key')
  const key=existsSync(keyPath)?readFileSync(keyPath):null
  const fixture = path.join(profile, 'Code Cache', 'owned-smoke', 'cache.bin')
  mkdirSync(path.dirname(fixture), { recursive: true }); writeFileSync(fixture, Buffer.alloc(8192, 11))
  assert((await page.evaluate(() => window.diskCollie.getAppStorageUsage())).cacheBytes >= 8192)
  await page.evaluate(() => window.diskCollie.clearAppCache())
  assert(!existsSync(fixture))
  assert.deepEqual(await page.evaluate(() => window.diskCollie.getAppSettings()), settings)
  assert.deepEqual(await page.evaluate(() => window.diskCollie.storageState().then(state => state.history)), history)
  assert.deepEqual(await page.evaluate(() => window.diskCollie.listAgentProviders()), providers)
  assert.deepEqual(existsSync(keyPath)?readFileSync(keyPath):null,key)
  assert(existsSync(path.join(profile, 'disk-collie.sqlite')))
  await page.evaluate(() => window.diskCollie.updateAppSettings({ aiHistoryRetentionDays: 90 }))
  assert.equal((await page.evaluate(() => window.diskCollie.getAppSettings())).aiHistoryRetentionDays, 90)
  await page.evaluate(days => window.diskCollie.updateAppSettings({ aiHistoryRetentionDays: days }), settings.aiHistoryRetentionDays)

  // Invalid input loads the lazy runtime without sending any model request.
  const rejected = await page.evaluate(() => window.diskCollie.startAgentRun({ prompt: ' ', readOnlyExplanation: true }).then(() => false, () => true))
  assert(rejected)
  assert((await modules()).some(name => /local-agent-runtime-/.test(name)))
  let requests = 0
  const server = createServer((request, response) => {
    request.resume()
    request.on('end', () => {
      requests++
      response.setHeader('content-type', 'application/json')
      response.end(JSON.stringify({ id: 'owned-probe', object: 'chat.completion', created: 1, model: 'owned-model', choices: [{ index: 0, finish_reason: requests === 1 ? 'tool_calls' : 'stop', message: requests === 1 ? { role: 'assistant', content: null, tool_calls: [{ id: 'probe-1', type: 'function', function: { name: 'connection_probe', arguments: '{"acknowledgement":"OK"}' } }] } : { role: 'assistant', content: 'OK' } }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }))
    })
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  try {
    const result = await page.evaluate(baseUrl => window.diskCollie.testAgentProvider({ name: 'Owned bundled SDK test', type: 'openai-compatible', baseUrl, model: 'owned-model', apiKey: 'owned-fixture-secret' }), `http://127.0.0.1:${server.address().port}/v1`)
    assert(result.ok && result.toolCalling); assert.equal(requests, 2)
  } finally { await new Promise(resolve => server.close(resolve)) }
  await page.locator('.nav-button[title="首页"]').click()
}
