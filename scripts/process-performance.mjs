import { _electron as electron } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { performance } from 'node:perf_hooks'

const executable = process.env.DISKCOLLIE_SMOKE_EXECUTABLE
const output = process.argv[2]
if (!executable || !output) throw new Error('Set DISKCOLLIE_SMOKE_EXECUTABLE and pass <output.json>')
const repeats = Number(process.env.DISKCOLLIE_PERF_REPEATS || 3)
const duration = Number(process.env.DISKCOLLIE_PERF_DURATION || 10000)
const samples = []
let liveHoverVerified = false
for (let index = 0; index < repeats; index++) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'diskcollie-process-perf-'))
  const fixture = await mkdtemp(path.join(os.homedir(), 'diskcollie-process-perf-'))
  let application, releaseResponse, requestSeen
  const requested = new Promise(resolve => { requestSeen = resolve })
  const responseReady = new Promise(resolve => { releaseResponse = resolve })
  let requests = 0
  const server = createServer(async (request, response) => {
    request.resume()
    await new Promise(resolve => request.on('end', resolve))
    requests++; requestSeen()
    await responseReady
    response.setHeader('content-type', 'application/json')
    response.end(JSON.stringify({ id: 'owned-perf', object: 'chat.completion', created: 1, model: 'owned-model', choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: 'Synthetic process explanation. No cleanup or termination requested.' } }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }))
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  try {
    const startup = path.join(root, 'startup')
    await mkdir(startup)
    await mkdir(path.join(root, 'profile'))
    await writeFile(path.join(root, 'profile', 'app-settings.json'), JSON.stringify({language:'zh-CN'}))
    const largeFile = path.join(fixture, 'owned-perf.bin')
    await writeFile(largeFile, Buffer.alloc(12 * 1024 ** 2, 17))
    application = await electron.launch({ executablePath: executable, args: [...(process.env.DISKCOLLIE_PERF_UNPACKAGED ? ['.'] : []), `--user-data-dir=${path.join(root, 'profile')}`], env: { ...process.env, DISKCOLLIE_TEST_RUN: '1', DISKCOLLIE_TEST_STORAGE_ROOT: fixture, DISKCOLLIE_TEST_STARTUP_ROOT: startup } })
    const page = await application.firstWindow()
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.locator('.device-health').waitFor()
    await page.evaluate(async baseUrl => {
      const provider = await window.diskCollie.saveAgentProvider({ name: 'Owned performance fixture', type: 'openai-compatible', baseUrl, model: 'owned-model', apiKey: 'owned-synthetic-secret' })
      await window.diskCollie.setDefaultAgentProvider(provider.id)
      // Fresh profiles can import existing machine providers at startup.
      // Keep this isolated fixture restricted to its loopback provider.
      for (const existing of await window.diskCollie.listAgentProviders()) {
        if (existing.id !== provider.id) await window.diskCollie.deleteAgentProvider(existing.id)
      }
    }, `http://127.0.0.1:${server.address().port}/v1`)
    await page.reload()
    await page.locator('.device-health').waitFor()
    const providers = await page.evaluate(() => window.diskCollie.listAgentProviders())
    assert.equal(providers.length, 1)
    assert(providers[0].isDefault && providers[0].baseUrl === `http://127.0.0.1:${server.address().port}/v1`)
    await page.locator('.nav-button[title="进程管理"]').click()
    await page.locator('.space-process-row').first().waitFor()
    const session = await page.context().newCDPSession(page)
    await session.send('Performance.enable')
    const metrics = () => application.evaluate(({ app }) => app.getAppMetrics().map(value => ({ pid: value.pid, type: value.type, cpu: value.cpu.cumulativeCPUUsage, rss: value.memory.workingSetSize })))
    const measure = async phase => {
      await page.mouse.move(0, 0)
      await page.evaluate(() => document.activeElement?.blur())
      await page.waitForTimeout(3000)
      const start = await metrics(), started = performance.now()
      const before = (await session.send('Performance.getMetrics')).metrics
      if (process.env.DISKCOLLIE_PERF_PROFILE) { await session.send('Profiler.enable'); await session.send('Profiler.start') }
      await page.waitForTimeout(duration)
      const end = await metrics(), elapsed = performance.now() - started
      const after = (await session.send('Performance.getMetrics')).metrics
      if (process.env.DISKCOLLIE_PERF_PROFILE) {
        const { profile } = await session.send('Profiler.stop')
        await writeFile(`${output}.${index}.${phase}.cpuprofile`, JSON.stringify(profile))
      }
      const processes = end.map(value => ({ type: value.type, cpuPercent: (value.cpu - (start.find(previous => previous.pid === value.pid)?.cpu ?? value.cpu)) / (elapsed / 1000) * 100, rssMiB: value.rss / 1024 }))
      const renderer = Object.fromEntries(['TaskDuration', 'ScriptDuration', 'LayoutDuration', 'RecalcStyleDuration', 'LayoutCount', 'RecalcStyleCount'].map(name => [name, after.find(item => item.name === name).value - before.find(item => item.name === name).value]))
      const animations = await page.evaluate(() => document.getAnimations().filter(item => item.playState === 'running').map(item => ({ name: item.animationName, target: item.effect?.target?.className?.baseVal ?? item.effect?.target?.className })))
      const sample = { iteration: index + 1, version: await application.evaluate(({ app }) => app.getVersion()), phase, cpuPercent: processes.reduce((sum, item) => sum + item.cpuPercent, 0), rssMiB: processes.reduce((sum, item) => sum + item.rssMiB, 0), processes, renderer, animations }
      samples.push(sample); console.log(JSON.stringify(sample))
    }
    await measure('processes')
    await page.getByRole('searchbox').fill('DiskCollie')
    await measure('filtered')
    await page.locator('.nav-button[title="大文件"]').click()
    await page.getByRole('button', { name: '开始扫描', exact: true }).click()
    await page.getByRole('combobox', { name: '最小文件大小' }).selectOption(String(10 * 1024 ** 2))
    await page.locator('.space-file-row .ai-action').first().click()
    await page.getByRole('button', { name: '收起任务面板', exact: true }).click()
    await page.locator('.nav-button[title="进程管理"]').click()
    await Promise.race([requested, new Promise((_, reject) => { const timer = setTimeout(() => reject(new Error('AI request not received')), 60000); timer.unref() })])
    await measure('ai-running')
    releaseResponse()
    await page.locator('.ai-task-unread').waitFor({ timeout: 60000 })
    await measure('ai-unread')
    await page.getByRole('button', { name: '暂停刷新', exact: true }).click()
    await measure('paused')
    await application.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].hide())
    await measure('hidden')
    assert.equal(requests, 1, 'Completed AI must not keep requesting the provider')
    assert.deepEqual(errors, [])
    if (await page.evaluate(() => Boolean(window.diskCollie.getProcessMetrics))) {
      // After all measurements, exercise strict sorting of live values while hovering
      // with deterministic IPC samples. This fixture application closes below.
      await application.evaluate(({ BrowserWindow }) => { const window = BrowserWindow.getAllWindows()[0]; window.show(); window.focus() })
      const live = await page.evaluate(() => window.diskCollie.getProcessMetrics())
      const first = { pid: 800001, name: 'Owned first', command: '/owned/first', cpuPercent: 58.7, memoryPercent: 1, memoryBytes: 1024 ** 2, isSystem: false }
      const second = { ...first, pid: 800002, name: 'Owned second', command: '/owned/second', cpuPercent: 2 }
      await application.evaluate(({ ipcMain }, metrics) => {
        globalThis.__ownedProcessMetrics = metrics
        ipcMain.removeHandler('diskcollie:processes:get')
        ipcMain.handle('diskcollie:processes:get', () => globalThis.__ownedProcessMetrics)
      }, { ...live, processes: [first, second] })
      await page.getByRole('searchbox').fill('Owned')
      await page.getByRole('button', { name: '继续刷新', exact: true }).click()
      const row = page.locator('.space-process-row').first()
      await page.waitForFunction(() => document.querySelector('.space-process-row [data-cpu]')?.dataset.cpu === '58.7')
      await row.hover()
      await row.locator('.ai-action').focus()
      await application.evaluate((_, metrics) => { globalThis.__ownedProcessMetrics = metrics }, { ...live, processes: [{ ...first, cpuPercent: 0.4, memoryBytes: 8 * 1024 ** 2 }, { ...second, cpuPercent: 70 }] })
      await page.waitForFunction(() => document.querySelector('.space-process-row [data-cpu]')?.dataset.cpu === '70')
      assert.match(await row.innerText(), /Owned second/)
      assert.match(await page.locator('.space-process-row').filter({hasText:'Owned first'}).innerText(), /8 MB/)
      await page.mouse.move(0, 0)
      assert.match(await row.innerText(), /Owned second/, 'CPU order must stay strict while a row has keyboard focus')
      await page.evaluate(() => document.activeElement.blur())
      await page.waitForFunction(() => document.querySelector('.space-process-row [data-cpu]')?.dataset.cpu === '70')
      liveHoverVerified = true
    }
  } catch (error) {
    if (application) {
      const page = await application.firstWindow()
      const launcher = page.locator('.ai-task-launcher')
      if (await launcher.count() && await launcher.getAttribute('aria-expanded') === 'false') await launcher.click()
      console.error('Task diagnostic:', await page.locator('.ai-task-hub').allTextContents())
    }
    throw error
  } finally {
    releaseResponse()
    if (application) await application.close()
    await new Promise(resolve => server.close(resolve))
    await rm(root, { recursive: true, force: true })
    await rm(fixture, { recursive: true, force: true })
  }
}
const phases = [...new Set(samples.map(sample => sample.phase))]
const median = Object.fromEntries(phases.map(phase => {
  const values = samples.filter(sample => sample.phase === phase)
  const middle = key => values.map(value => value[key]).sort((a, b) => a - b)[Math.floor(values.length / 2)]
  return [phase, { cpuPercent: middle('cpuPercent'), rssMiB: middle('rssMiB') }]
}))
await writeFile(output, JSON.stringify({ platform: process.platform, architecture: process.arch, os: os.release(), liveHoverVerified, durationMs: duration, note: 'Fresh profiles, live host processes, local mock AI (one HTTP response; no model computation). Each phase settles 3s then measures durationMs. Hidden phase follows paused refresh. CPU sums Electron processes (one core = 100%); native and command subprocesses excluded. Renderer profiling only when DISKCOLLIE_PERF_PROFILE is set. No performance thresholds; compare on same host without concurrent builds.', samples, median }, null, 2) + '\n')
