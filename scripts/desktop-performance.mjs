import { _electron as electron } from 'playwright-core'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { performance } from 'node:perf_hooks'

const executable = process.env.DISKCOLLIE_SMOKE_EXECUTABLE
if (!executable) throw new Error('Set DISKCOLLIE_SMOKE_EXECUTABLE to the packaged application')
const output = process.argv[2]
if (!output) throw new Error('Usage: node scripts/desktop-performance.mjs <output.json>')
const samples = []
for (let index = 0; index < 3; index++) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'diskcollie-performance-'))
  let application
  try {
    const fixture = path.join(root, 'files'), startup = path.join(root, 'startup')
    await mkdir(fixture); await mkdir(startup)
    await mkdir(path.join(root, 'profile'))
    await writeFile(path.join(root, 'profile', 'app-settings.json'), JSON.stringify({language:'zh-CN'}))
    const started = performance.now()
    application = await electron.launch({ executablePath: executable, args: [`--user-data-dir=${path.join(root, 'profile')}`], env: { ...process.env, DISKCOLLIE_TEST_RUN: '1', DISKCOLLIE_TEST_STORAGE_ROOT: fixture, DISKCOLLIE_TEST_STARTUP_ROOT: startup } })
    const page = await application.firstWindow()
    await page.locator('.nav-button[title="首页"]').waitFor()
    const windowReadyMs = performance.now() - started
    await page.locator('.device-health').waitFor()
    const homeReadyMs = performance.now() - started
    await page.waitForTimeout(5000)
    const metrics = () => application.evaluate(({ app }) => {
      const values = app.getAppMetrics()
      return { cpuSeconds: values.reduce((sum, value) => sum + value.cpu.cumulativeCPUUsage, 0), rssKiB: values.reduce((sum, value) => sum + value.memory.workingSetSize, 0), peakRssKiB: values.reduce((sum, value) => sum + value.memory.peakWorkingSetSize, 0) }
    })
    const visibleStart = await metrics(); const visibleAt = performance.now()
    await page.waitForTimeout(8000)
    const visible = await metrics(), visibleMs = performance.now() - visibleAt
    await application.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].hide())
    await page.waitForTimeout(1000)
    const hiddenStart = await metrics(); const hiddenAt = performance.now()
    await page.waitForTimeout(8000)
    const hidden = await metrics(), hiddenMs = performance.now() - hiddenAt
    const version = await application.evaluate(({ app }) => app.getVersion())
    const sample = { version, windowReadyMs, homeReadyMs, visibleCpuPercent: (visible.cpuSeconds - visibleStart.cpuSeconds) / (visibleMs / 1000) * 100, hiddenCpuPercent: (hidden.cpuSeconds - hiddenStart.cpuSeconds) / (hiddenMs / 1000) * 100, visibleRssMiB: visible.rssKiB / 1024, hiddenRssMiB: hidden.rssKiB / 1024, peakRssMiB: hidden.peakRssKiB / 1024 }
    samples.push(sample)
    console.log(`Desktop sample ${index + 1}: ${JSON.stringify(sample)}`)
  } finally {
    if (application) await application.close()
    await rm(root, { recursive: true, force: true })
  }
}
const median = key => samples.map(sample => sample[key]).sort((a, b) => a - b)[1]
const summary = Object.fromEntries(Object.keys(samples[0]).filter(key => key !== 'version').map(key => [key, median(key)]))
await writeFile(output, JSON.stringify({ version: samples[0].version, platform: process.platform, architecture: process.arch, os: os.release(), note: 'Three fresh-profile launches with warm OS caches, 5 s settling, then 8 s visible and hidden samples. CPU and memory cover Electron processes; CPU percent uses one CPU core as 100%. Not a cold-disk benchmark.', samples, median: summary }, null, 2) + '\n')
console.log(`Saved desktop performance results to ${output}`)
