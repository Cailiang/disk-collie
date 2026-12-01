import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import path from 'node:path'

// Bundled libraries are devDependencies for packaging, but still ship to users.
// Audit their locked transitive dependencies as well as external runtime modules.
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const lock = JSON.parse(readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8'))
const reachable = new Set()
function visit(name, from = '') {
  let parent = from
  for (;;) {
    const key = path.posix.join(parent, 'node_modules', name)
    if (lock.packages[key]) {
      if (reachable.has(key)) return
      reachable.add(key)
      const entry = lock.packages[key]
      for (const dependency of new Set([...Object.keys(entry.dependencies || {}), ...Object.keys(entry.optionalDependencies || {}), ...Object.keys(entry.peerDependencies || {})])) visit(dependency, key)
      return
    }
    if (!parent) return
    parent = path.posix.dirname(parent)
    if (parent === '.') parent = ''
  }
}
for (const name of ['electron', ...Object.keys(pkg.dependencies || {}), ...pkg.bundledRuntimeDependencies]) {
  if (!lock.packages[`node_modules/${name}`]) throw new Error(`Missing runtime dependency in lock: ${name}`)
  visit(name)
}
const result = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['audit', '--json', '--registry=https://registry.npmjs.org'], { encoding: 'utf8', maxBuffer: 16 * 1024 ** 2 })
if (result.error || ![0, 1].includes(result.status)) throw result.error || new Error(result.stderr || 'npm audit failed')
const report = JSON.parse(result.stdout)
if (report.error || !report.vulnerabilities) throw new Error(JSON.stringify(report.error || report))
const findings = Object.values(report.vulnerabilities).filter(item => item.nodes.some(node => reachable.has(node)))
console.log(`Audited ${reachable.size} Electron and external/bundled runtime packages: ${findings.length} vulnerable packages.`)
if (findings.length) { console.error(JSON.stringify(findings, null, 2)); process.exitCode = 1 }
const excluded = Object.keys(report.vulnerabilities).length - findings.length
if (excluded) console.log(`${excluded} additional package findings in build/test tooling; use npm run audit for the full report. The shipped Electron engine is included in this check.`)
