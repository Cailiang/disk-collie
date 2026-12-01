import { localizeText, translate } from '../shared/localization'
import {fetchHttps} from './https-fetch'
import { execFile } from 'node:child_process'
import { promises as fs } from 'node:fs'
import { existsSync } from 'node:fs'
import type { Dirent, Stats } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { randomUUID } from 'node:crypto'
import type {
  ActionKind,
  ApplicationScope,
  CandidateOperation,
  InstalledApplication,
  ScanCandidate,
  ScanProgress,
  ScanResult,
  ScanSection,
  ServiceAnomalyKind,
  ServiceRuntimeMetrics,
  SystemSnapshot,
  TerminalConfigFile,
  TerminalFinding
} from '../shared/types'
import type { AppLanguage } from '../shared/app-settings'
import { lookupAppStoreUpdates } from './app-store-updates'
import { inferFindingTrust } from '../shared/finding-trust'
import {
  parseDiskFree,
  parseDuKilobytes,
  parseLaunchctlEntries,
  parseMetadataValue
} from './parsers'
import {
  buildBundleDataCandidates,
  findContainingAppBundle,
  findServiceLocation,
  findOwnedServiceDataRoot,
  findUserServiceDirectory,
  isAllowedServiceCleanupTarget,
  isAllowedUserSelectedServiceDirectory
} from './service-cleanup'
import {
  terminalContentHash,
  type RegisteredTerminalFix
} from './terminal-fixes'
import { brewCleanupVersionTargets } from './brew-cleanup'
import {
  commandSearchRoots,
  discoverHiddenHomeArtifacts,
  installedApplicationIdentityTokens,
  installedCommandIdentityTokens,
  type HiddenHomeArtifactSource
} from './home-hidden-cleanup'
import {
  cleanupCategoryForTarget,
  dynamicCleanupTargetKind,
  resolveCleanupRules,
  type ResolvedCleanupRule
} from './cleanup-rules'
import {
  discoverProjectArtifacts,
  projectArtifactAgeDays,
  type ProjectArtifact
} from './project-artifacts'

const execFileAsync = promisify(execFile)
const HOME = os.homedir()
const DAY_MS = 86_400_000
const APPLICATION_ACTIVITY_EPOCH_FLOOR_MS = 978_307_200_000
const APPLICATION_ACTIVITY_FUTURE_GRACE_MS = DAY_MS
export const APPLICATION_UNUSED_DAYS = 90
const LONG_RUNNING_SERVICE_SECONDS = 30 * 24 * 60 * 60
const HIGH_SERVICE_CPU_PERCENT = 20
const HIGH_SERVICE_MEMORY_BYTES = 1024 * 1024 * 1024

export type RegisteredAction =
  | {
      kind: Exclude<ActionKind, 'trash-launch-agent-config' | 'trash-service-software' | 'trash-service-directory' | 'trash-project-artifact' | 'brew-cleanup' | 'delete-storage-group' | 'trash-home-artifact' | 'trash-disk-usage' | 'terminate-process' | 'terminate-process-force'>
      target: string
      storageRuleId?: string
    }
  | {
      kind: 'terminate-process' | 'terminate-process-force'
      pid: number
      processName: string
    }
  | {
      kind: 'delete-storage-group'
      target: string
      targets: string[]
    }
  | {
      kind: 'trash-home-artifact'
      target: string
      expectedModifiedAtMs: number
      expectedKind: 'directory'
    }
  | {
      kind: 'trash-project-artifact'
      target: string
      projectRoot: string
      expectedModifiedAtMs: number
      expectedKind: 'directory'
    }
  | {
      kind: 'trash-disk-usage'
      target: string
      root: string
      nodeId: string
    }
  | {
      kind: 'brew-cleanup'
      target: string
      formulaRoot: string
      removableVersions: string[]
    }
  | {
      kind: 'trash-launch-agent-config' | 'trash-service-software'
      target: string
      targets: string[]
      serviceTargets: string[]
      requiresAdmin: boolean
    }
  | {
      kind: 'trash-service-directory'
      target: string
      directoryTarget: string
      targets: string[]
      serviceTargets: string[]
      requiresAdmin: boolean
    }

interface RegisteredOperation {
  id?: string
  action: Omit<CandidateOperation, 'id'>
  registeredAction: RegisteredAction
}

export interface ScanBundle {
  result: ScanResult
  actions: Map<string, RegisteredAction>
  revealTargets: Map<string, string>
  terminalFixes: Map<string, RegisteredTerminalFix>
}

interface CommandResult {
  stdout: string
  stderr: string
}

async function run(
  command: string,
  args: string[],
  timeout = 12_000
): Promise<CommandResult> {
  const result = await execFileAsync(command, args, {
    timeout,
    maxBuffer: 4 * 1024 * 1024,
    env: { ...process.env, LC_ALL: 'C', HOMEBREW_NO_AUTO_UPDATE: '1' }
  })
  return { stdout: result.stdout, stderr: result.stderr }
}

function parseElapsedSeconds(value: string): number | undefined {
  const match = value.trim().match(/^(?:(\d+)-)?(?:(\d+):)?(\d+):(\d+)$/)
  if (!match) return undefined
  const [, days = '0', hours = '0', minutes, seconds] = match
  return Number(days) * 86_400 + Number(hours) * 3_600 + Number(minutes) * 60 + Number(seconds)
}

async function inspectServiceProcess(pid?: number | null): Promise<ServiceRuntimeMetrics | undefined> {
  if (!pid || pid <= 0) return undefined
  try {
    const { stdout } = await run('/bin/ps', ['-p', String(pid), '-o', 'etime=,%cpu=,rss='])
    const match = stdout.trim().match(/^(\S+)\s+([\d.]+)\s+(\d+)$/)
    if (!match) return { pid }
    return {
      pid,
      runningSeconds: parseElapsedSeconds(match[1]),
      cpuPercent: Number.parseFloat(match[2]),
      memoryBytes: Number.parseInt(match[3], 10) * 1024
    }
  } catch {
    return { pid }
  }
}

export function classifyServiceAnomalies(input: {
  loaded: boolean
  programMissing?: boolean
  ageDays?: number
  failed?: boolean
  metrics?: ServiceRuntimeMetrics
}): ServiceAnomalyKind[] {
  const anomalies: ServiceAnomalyKind[] = []
  if (input.programMissing) anomalies.push('orphaned')
  if (input.failed) anomalies.push('failed')
  if ((input.metrics?.cpuPercent ?? 0) >= HIGH_SERVICE_CPU_PERCENT) anomalies.push('high-cpu')
  if ((input.metrics?.memoryBytes ?? 0) >= HIGH_SERVICE_MEMORY_BYTES) anomalies.push('high-memory')
  if ((input.metrics?.runningSeconds ?? 0) >= LONG_RUNNING_SERVICE_SECONDS) anomalies.push('long-running')
  if (!input.loaded && (input.ageDays ?? 0) >= 180) anomalies.push('stale')
  return anomalies
}

async function pathExists(target: string): Promise<boolean> {
  try {
    await fs.access(target)
    return true
  } catch {
    return false
  }
}

async function pathIsDirectory(target: string): Promise<boolean> {
  try {
    return (await fs.stat(target)).isDirectory()
  } catch {
    return false
  }
}

async function pathIsRealDirectory(target: string): Promise<boolean> {
  try {
    return (await fs.lstat(target)).isDirectory()
  } catch {
    return false
  }
}

function ageInDays(date: Date): number {
  return Math.max(0, Math.floor((Date.now() - date.getTime()) / DAY_MS))
}

export function isApplicationUnused(lastUsedAt: Date | null, now = Date.now()): boolean {
  if (!lastUsedAt) return false
  return Math.max(0, Math.floor((now - lastUsedAt.getTime()) / DAY_MS)) >= APPLICATION_UNUSED_DAYS
}

function validApplicationActivityDate(value: Date | null, now = Date.now()): Date | null {
  if (!value) return null
  const timestamp = value.getTime()
  if (!Number.isFinite(timestamp)) return null
  if (timestamp < APPLICATION_ACTIVITY_EPOCH_FLOOR_MS) return null
  if (timestamp > now + APPLICATION_ACTIVITY_FUTURE_GRACE_MS) return null
  return value
}

export function parseApplicationLastUsedDate(
  metadataValue: string | null,
  fallback: Date | null = null,
  now = Date.now()
): Date | null {
  const metadataDate = metadataValue ? validApplicationActivityDate(new Date(metadataValue), now) : null
  return metadataDate ?? validApplicationActivityDate(fallback, now)
}

async function applicationBundleModifiedAt(target: string): Promise<Date | null> {
  try {
    return (await fs.stat(target)).mtime
  } catch {
    return null
  }
}

function displayPath(target: string): string {
  return target.startsWith(HOME) ? `~${target.slice(HOME.length)}` : target
}

async function getPathSize(target: string): Promise<number> {
  const stats = await fs.stat(target)
  if (stats.isFile()) return stats.size
  try {
    const { stdout } = await run('/usr/bin/du', ['-sk', target], 25_000)
    return parseDuKilobytes(stdout)
  } catch {
    return 0
  }
}

async function mapLimit<T, R>(
  items: T[],
  limit: number,
  mapper: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length)
  let cursor = 0

  async function worker(): Promise<void> {
    while (cursor < items.length) {
      const index = cursor
      cursor += 1
      results[index] = await mapper(items[index], index)
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()))
  return results
}

function registerCandidate(
  actions: Map<string, RegisteredAction>,
  candidate: Omit<ScanCandidate, 'id' | 'confidence' | 'reasonCodes' | 'estimateQuality'> &
    Partial<Pick<ScanCandidate, 'confidence' | 'reasonCodes' | 'estimateQuality'>>,
  registeredAction?: RegisteredAction,
  registeredOperations: RegisteredOperation[] = [],
  revealTargets?: Map<string, string>,
  revealTarget?: string
): ScanCandidate {
  const id = randomUUID()
  if (registeredAction) actions.set(id, registeredAction)
  if (revealTargets && revealTarget) revealTargets.set(id, revealTarget)
  const operations = registeredOperations.map(({ id, action, registeredAction: operation }) => {
    const operationId = id ?? randomUUID()
    actions.set(operationId, operation)
    return { ...action, id: operationId }
  })
  const trust = inferFindingTrust({ ...candidate, operations })
  return {
    ...candidate,
    confidence: candidate.confidence ?? trust.confidence,
    reasonCodes: candidate.reasonCodes ?? trust.reasonCodes,
    estimateQuality: candidate.estimateQuality ?? trust.estimateQuality,
    id,
    operations: operations.length ? operations : candidate.operations
  }
}

async function scanSystem(): Promise<SystemSnapshot> {
  let diskTotalBytes = 0
  let diskFreeBytes = 0

  try {
    const { stdout } = await run('/bin/df', ['-k', '/'])
    const disk = parseDiskFree(stdout)
    diskTotalBytes = disk.totalBytes
    diskFreeBytes = disk.freeBytes
  } catch {
    // A partial snapshot is still useful when disk metadata is unavailable.
  }

  let osVersion = os.release()
  try {
    const { stdout } = await run('/usr/bin/sw_vers', ['-productVersion'])
    osVersion = stdout.trim()
  } catch {
    // Fall back to the Darwin release above.
  }

  return {
    hostname: os.hostname().replace(/\.local$/, ''),
    osVersion,
    diskTotalBytes,
    diskFreeBytes,
    memoryTotalBytes: os.totalmem(),
    memoryUsedBytes: os.totalmem() - os.freemem(),
    uptimeSeconds: os.uptime()
  }
}

async function scanBrewServices(
  actions: Map<string, RegisteredAction>,
  language: AppLanguage
): Promise<ScanCandidate[]> {
  const brew = ['/opt/homebrew/bin/brew', '/usr/local/bin/brew'].find((item) =>
    require('node:fs').existsSync(item)
  )
  if (!brew) return []

  try {
    const { stdout } = await run(brew, ['services', 'list', '--json'], 15_000)
    const services = JSON.parse(stdout) as Array<{
      name: string
      status?: string
      user?: string
      file?: string
      pid?: number | null
    }>

    return mapLimit(
      services.filter((service) => service.status === 'started' || service.status === 'error' || Boolean(service.pid)),
      5,
      async (service) => {
        const running = service.status === 'started' || Boolean(service.pid)
        const metrics = await inspectServiceProcess(service.pid)
        const serviceAnomalies = classifyServiceAnomalies({
          loaded: running,
          failed: service.status === 'error',
          metrics
        })
        const runtimeEvidence = metrics?.runningSeconds
          ? translate(language, "runtime.running_continuously_for_days.0ccceb", { p0: Math.floor(metrics.runningSeconds / 86_400) })
          : null
        const resourceEvidence = metrics?.cpuPercent !== undefined && metrics.memoryBytes !== undefined
          ? translate(language, "runtime.cpu_memory.fba045", { p0: metrics.cpuPercent.toFixed(1), p1: formatBytesForEvidence(metrics.memoryBytes) })
          : null
        return registerCandidate(
          actions,
          {
            section: 'services',
            name: service.name,
            subtitle: translate(language, "runtime.homebrew_background_service.6ad675"),
            description: translate(language, "runtime.runs_continuously_after_login_stopping_it_does_n.a82f33"),
            risk: 'review',
            status: service.status === 'error'
              ? translate(language, "runtime.startup_failed.1f4277")
              : service.pid ? translate(language, "runtime.running_pid.694a77", { p0: service.pid }) : translate(language, "privacy.browserRunning"),
            evidence: [
              service.user ? translate(language, "runtime.user.ce4b76", { p0: service.user }) : translate(language, "runtime.started_by_the_current_user.83c819"),
              service.file ? translate(language, "runtime.configuration.54864f", { p0: displayPath(service.file) }) : translate(language, "runtime.managed_by_homebrew.dd0cd4"),
              ...(runtimeEvidence ? [runtimeEvidence] : []),
              ...(resourceEvidence ? [resourceEvidence] : [])
            ],
            serviceAnomalies,
            serviceMetrics: metrics,
            action: running ? {
              kind: 'stop-brew-service',
              label: translate(language, "runtime.stop_service.4b9075"),
              consequence: translate(language, "runtime.the_service_will_stop_immediately_and_no_longer_.df36cd"),
              reversible: true
            } : undefined
          },
          running ? { kind: 'stop-brew-service', target: service.name } : undefined
        )
      }
    )
  } catch {
    return []
  }
}

interface LaunchAgentExecutable {
  program: string | null
  appPath: string | null
  workingDirectory: string | null
  dataRoot: string | null
  serviceDirectory: string | null
  serviceLocation: string | null
  relatedPaths: string[]
}

function launchAgentPath(value: unknown): string | null {
  if (typeof value !== 'string' || !value) return null
  const expanded = value.startsWith('~/') ? path.join(HOME, value.slice(2)) : value
  return path.isAbsolute(expanded) ? path.resolve(expanded) : null
}

async function inspectLaunchAgentExecutable(target: string): Promise<LaunchAgentExecutable> {
  try {
    const { stdout } = await run('/usr/bin/plutil', ['-convert', 'json', '-o', '-', target])
    const plist = JSON.parse(stdout) as Record<string, unknown>
    const argumentValues = Array.isArray(plist.ProgramArguments)
      ? plist.ProgramArguments.filter((item): item is string => typeof item === 'string')
      : []
    const values = [plist.Program, ...argumentValues]
      .map(launchAgentPath)
      .filter((item): item is string => item !== null)
    const program = values[0] ?? null
    const appPath =
      values
        .map((item) => findContainingAppBundle(item))
        .find((item): item is string => item !== null) ?? null
    const workingDirectory = launchAgentPath(plist.WorkingDirectory)
    const dataRoot = findOwnedServiceDataRoot(HOME, program, workingDirectory)
    const serviceDirectory = findUserServiceDirectory(HOME, program, workingDirectory)
    const serviceLocation = findServiceLocation(HOME, program, workingDirectory, appPath)
    const relatedPaths = [plist.StandardOutPath, plist.StandardErrorPath]
      .map(launchAgentPath)
      .filter((item): item is string => item !== null)
      .filter((item) => isAllowedServiceCleanupTarget(item, HOME))
    return {
      program,
      appPath,
      workingDirectory,
      dataRoot,
      serviceDirectory,
      serviceLocation,
      relatedPaths: [...new Set(relatedPaths)]
    }
  } catch {
    return {
      program: null,
      appPath: null,
      workingDirectory: null,
      dataRoot: null,
      serviceDirectory: null,
      serviceLocation: null,
      relatedPaths: []
    }
  }
}

async function scanLaunchAgents(
  actions: Map<string, RegisteredAction>,
  revealTargets: Map<string, string>,
  language: AppLanguage
): Promise<ScanCandidate[]> {
  const roots = [path.join(HOME, 'Library/LaunchAgents'), '/Library/LaunchAgents']
  let loadedEntries = new Map<string, number | null>()

  try {
    const { stdout } = await run('/bin/launchctl', ['list'])
    loadedEntries = parseLaunchctlEntries(stdout)
  } catch {
    return []
  }

  const entries: Array<{ target: string; label: string; stats: Awaited<ReturnType<typeof fs.stat>> }> = []
  for (const root of roots) {
    try {
      const files = await fs.readdir(root)
      for (const file of files.filter((name) => name.endsWith('.plist'))) {
        const target = path.join(root, file)
        const stats = await fs.stat(target)
        let label = path.basename(file, '.plist')
        try {
          const { stdout } = await run('/usr/bin/plutil', [
            '-extract',
            'Label',
            'raw',
            '-o',
            '-',
            target
          ])
          label = stdout.trim() || label
        } catch {
          // Most launch agents use their label as the plist filename.
        }
        entries.push({ target, label, stats })
      }
    } catch {
      // Missing launch-agent folders are normal.
    }
  }

  const inspectedEntries = await mapLimit(
    entries.filter(({ label }) => !label.startsWith('com.apple.')),
    5,
    async (entry) => ({ ...entry, ...(await inspectLaunchAgentExecutable(entry.target)) })
  )
  const sharedCleanupOperationIds = new Map<string, string>()
  const sharedCleanupOperationId = (key: string): string => {
    const existing = sharedCleanupOperationIds.get(key)
    if (existing) return existing
    const id = randomUUID()
    sharedCleanupOperationIds.set(key, id)
    return id
  }

  return mapLimit(inspectedEntries, 5, async ({
    target,
    label,
    stats,
    program,
    appPath: foundApp,
    workingDirectory,
    dataRoot,
    serviceDirectory,
    serviceLocation: inspectedServiceLocation
  }) => {
    const isLoaded = loadedEntries.has(label)
    const metrics = await inspectServiceProcess(loadedEntries.get(label))
    const ageDays = ageInDays(stats.mtime)
    const evidence = [
      translate(language, "runtime.configuration.54864f", { p0: displayPath(target) }),
      ageDays > 180 ? translate(language, "runtime.configuration_unchanged_for_days.45e63f", { p0: ageDays }) : translate(language, "runtime.configuration_changed_recently.9922c3")
    ]
    let appPath = foundApp
    let appName: string | null = null
    let bundleId: string | null = null
    let serviceLocation = inspectedServiceLocation

    if (serviceLocation && !(await pathIsDirectory(serviceLocation))) serviceLocation = null

    let programMissing = false
    if (program) {
      evidence.push(translate(language, "runtime.program.787848", { p0: displayPath(program) }))
      if (!(await pathExists(program))) {
        programMissing = true
        evidence.push(
          translate(language, "runtime.the_program_location_in_the_configuration_no_lon.1f833c", { p0: displayPath(program) })
        )
      }
    }
    const serviceAnomalies = classifyServiceAnomalies({
      loaded: isLoaded,
      programMissing,
      ageDays,
      metrics
    })
    if (metrics?.runningSeconds) evidence.push(translate(language, "runtime.running_continuously_for_days.0ccceb", { p0: Math.floor(metrics.runningSeconds / 86_400) }))
    if (metrics?.cpuPercent !== undefined && metrics.memoryBytes !== undefined) evidence.push(translate(language, "runtime.cpu_memory.fba045", { p0: metrics.cpuPercent.toFixed(1), p1: formatBytesForEvidence(metrics.memoryBytes) }))
    if (dataRoot) evidence.push(translate(language, "runtime.associated_data.983c4b", { p0: displayPath(dataRoot) }))
    if (appPath && !(await pathExists(appPath))) appPath = null
    if (!serviceLocation) {
      serviceLocation = findServiceLocation(HOME, program, workingDirectory, appPath)
      if (serviceLocation && !(await pathIsDirectory(serviceLocation))) serviceLocation = null
    }
    if (serviceLocation) evidence.push(translate(language, "runtime.service_directory.b756a2", { p0: serviceLocation }))
    if (foundApp && !appPath) evidence.push(translate(language, "runtime.target_application_is_missing.bbb484", { p0: displayPath(foundApp) }))

    if (appPath) {
      appName = path.basename(appPath, '.app')
      try {
        const { stdout } = await run('/usr/bin/plutil', [
          '-convert',
          'json',
          '-o',
          '-',
          path.join(appPath, 'Contents', 'Info.plist')
        ])
        const appInfo = JSON.parse(stdout) as Record<string, unknown>
        bundleId =
          typeof appInfo.CFBundleIdentifier === 'string' ? appInfo.CFBundleIdentifier : null
        const displayName =
          typeof appInfo.CFBundleDisplayName === 'string'
            ? appInfo.CFBundleDisplayName
            : typeof appInfo.CFBundleName === 'string'
              ? appInfo.CFBundleName
              : null
        if (displayName) appName = displayName
      } catch {
        // The .app path is still exact evidence even if Info.plist is malformed.
      }

      evidence.push(translate(language, "runtime.associated_application.b16f2c", { p0: displayPath(appPath) }))
      if (bundleId) evidence.push(`Bundle ID：${bundleId}`)

      try {
        const { stderr } = await run('/usr/bin/codesign', ['-dv', '--verbose=2', appPath])
        const teamId = stderr.match(/^TeamIdentifier=(.+)$/m)?.[1]?.trim()
        if (teamId && teamId !== 'not set') evidence.push(translate(language, "runtime.signing_team_id.2aff69", { p0: teamId }))
      } catch {
        evidence.push(translate(language, "runtime.application_signature_could_not_be_verified.31be23"))
      }
    }

    const registeredOperations: RegisteredOperation[] = []
    if (isLoaded) {
      registeredOperations.push({
        action: {
          kind: 'stop-launch-agent',
          label: translate(language, "runtime.stop_service_only.170842"),
          consequence: translate(language, "runtime.the_process_will_stop_while_the_application_conf.76e12e"),
          reversible: true
        },
        registeredAction: { kind: 'stop-launch-agent', target }
      })
    }

    const configRemovalRequiresAdmin = target.startsWith('/Library/LaunchAgents/')
    registeredOperations.push({
      action: {
        kind: 'trash-launch-agent-config',
        label: translate(language, "runtime.remove_startup_item.a528a3"),
        consequence: isLoaded
          ? translate(language, "runtime.stop_this_service_and_move_its_launch_configurat.665c6e")
          : translate(language, "runtime.move_this_stopped_service_s_launch_configuration.f639b2"),
        reversible: true,
        requiresAdmin: configRemovalRequiresAdmin
      },
      registeredAction: {
        kind: 'trash-launch-agent-config',
        target,
        targets: [target],
        serviceTargets: isLoaded ? [target] : [],
        requiresAdmin: configRemovalRequiresAdmin
      }
    })

    if (appPath && isAllowedServiceCleanupTarget(appPath, HOME)) {
      const associatedConfigTargets = inspectedEntries
        .filter((entry) => entry.appPath === appPath)
        .map((entry) => entry.target)
        .filter((candidate) => isAllowedServiceCleanupTarget(candidate, HOME))
        .sort()
      const serviceTargets = inspectedEntries
        .filter((entry) => entry.appPath === appPath && loadedEntries.has(entry.label))
        .map((entry) => entry.target)
        .filter((candidate) => isAllowedServiceCleanupTarget(candidate, HOME))
        .sort()
      if (associatedConfigTargets.length > 0) {
        const dataCandidates = bundleId ? buildBundleDataCandidates(HOME, bundleId) : []
        const existingData = (
          await Promise.all(
            dataCandidates.map(async (candidate) =>
              (await pathExists(candidate)) ? candidate : null
            )
          )
        ).filter((candidate): candidate is string => candidate !== null)
        const cleanupTargets = [
          ...new Set([...associatedConfigTargets, appPath, ...existingData])
        ].filter((candidate) => isAllowedServiceCleanupTarget(candidate, HOME))

        if (
          associatedConfigTargets.every((configTarget) => cleanupTargets.includes(configTarget)) &&
          cleanupTargets.includes(appPath)
        ) {
          if (existingData.length) {
            evidence.push(translate(language, "runtime.exactly_matched_user_data_items_detected.9a3f93", { p0: existingData.length }))
          }
          const requiresAdmin =
            appPath.startsWith('/Applications/') ||
            associatedConfigTargets.some((configTarget) =>
              configTarget.startsWith('/Library/LaunchAgents/')
            )
          registeredOperations.push({
            id: sharedCleanupOperationId(`app:${appPath}`),
            action: {
              kind: 'trash-service-software',
              label: translate(language, "runtime.uninstall_and_clean_detected_data.bc3735"),
              consequence: translate(language, "runtime.stop_loaded_services_for_the_same_application_th.d2062f", { p0: serviceTargets.length, p1: appName ?? path.basename(appPath, '.app'), p2: associatedConfigTargets.length, p3: existingData.length }),
              reversible: true,
              requiresAdmin
            },
            registeredAction: {
              kind: 'trash-service-software',
              target: associatedConfigTargets[0],
              targets: cleanupTargets,
              serviceTargets,
              requiresAdmin
            }
          })
        }
      }
    }

    if (!foundApp && dataRoot) {
      const dataEntries = inspectedEntries.filter((entry) => entry.dataRoot === dataRoot)
      const configTargets = dataEntries
        .map((entry) => entry.target)
        .filter((candidate) => isAllowedServiceCleanupTarget(candidate, HOME))
        .sort()
      const serviceTargets = dataEntries
        .filter((entry) => loadedEntries.has(entry.label))
        .map((entry) => entry.target)
        .filter((candidate) => isAllowedServiceCleanupTarget(candidate, HOME))
        .sort()
      const relatedCandidates = [
        ...new Set(dataEntries.flatMap((entry) => entry.relatedPaths))
      ].filter((candidate) => isAllowedServiceCleanupTarget(candidate, HOME))
      const existingRelatedPaths = (
        await Promise.all(
          relatedCandidates.map(async (candidate) => (await pathExists(candidate) ? candidate : null))
        )
      ).filter((candidate): candidate is string => candidate !== null)
      const cleanupTargets = [
        ...new Set([...configTargets, dataRoot, ...existingRelatedPaths])
      ].filter((candidate) => isAllowedServiceCleanupTarget(candidate, HOME))

      if (
        configTargets.length > 0 &&
        configTargets.every((configTarget) => cleanupTargets.includes(configTarget)) &&
        cleanupTargets.includes(dataRoot) &&
        await pathExists(dataRoot)
      ) {
        const requiresAdmin = configTargets.some((configTarget) =>
          configTarget.startsWith('/Library/LaunchAgents/')
        )
        registeredOperations.push({
          id: sharedCleanupOperationId(`data:${dataRoot}`),
          action: {
            kind: 'trash-service-software',
            label: translate(language, "runtime.uninstall_and_clean_service_data.f98e7e"),
            consequence: translate(language, "runtime.stop_running_services_in_the_same_group_then_mov.ee4bc8", { p0: serviceTargets.length, p1: configTargets.length, p2: displayPath(dataRoot), p3: existingRelatedPaths.length }),
            reversible: true,
            requiresAdmin
          },
          registeredAction: {
            kind: 'trash-service-software',
            target: configTargets[0],
            targets: cleanupTargets,
            serviceTargets,
            requiresAdmin
          }
        })
      }
    }

    const userSelectedDirectoryAvailable =
      !foundApp &&
      Boolean(serviceDirectory) &&
      isAllowedUserSelectedServiceDirectory(serviceDirectory ?? '', HOME) &&
      await pathIsRealDirectory(serviceDirectory ?? '')

    if (userSelectedDirectoryAvailable && serviceDirectory) {
      const directoryEntries = inspectedEntries.filter(
        (entry) => entry.serviceDirectory === serviceDirectory
      )
      const configTargets = directoryEntries
        .map((entry) => entry.target)
        .filter((candidate) => isAllowedServiceCleanupTarget(candidate, HOME))
        .sort()
      const serviceTargets = directoryEntries
        .filter((entry) => loadedEntries.has(entry.label))
        .map((entry) => entry.target)
        .filter((candidate) => isAllowedServiceCleanupTarget(candidate, HOME))
        .sort()
      const cleanupTargets = [...configTargets, serviceDirectory]
      if (configTargets.length > 0) {
        const requiresAdmin = configTargets.some((configTarget) =>
          configTarget.startsWith('/Library/LaunchAgents/')
        )
        registeredOperations.push({
          id: sharedCleanupOperationId(`directory:${serviceDirectory}`),
          action: {
            kind: 'trash-service-directory',
            label: translate(language, "runtime.remove_services_and_directory.471c4d"),
            consequence: translate(language, "runtime.stop_loaded_services_that_reference_the_same_dir.97d089", { p0: serviceTargets.length, p1: configTargets.length, p2: serviceDirectory }),
            reversible: true,
            requiresAdmin
          },
          registeredAction: {
            kind: 'trash-service-directory',
            target: configTargets[0],
            directoryTarget: serviceDirectory,
            targets: cleanupTargets,
            serviceTargets,
            requiresAdmin
          }
        })
      }
    }

    const softwareCleanupAvailable = registeredOperations.some(
      ({ action }) => action.kind === 'trash-service-software'
    )
    const dataCleanupAvailable = softwareCleanupAvailable && !appPath
    const directoryCleanupAvailable = registeredOperations.some(
      ({ action }) => action.kind === 'trash-service-directory'
    )
    const displayAppName = appName ?? (foundApp ? path.basename(foundApp, '.app') : null)
    return registerCandidate(
      actions,
      {
        section: 'services',
        name: label,
        subtitle: displayAppName
          ? `${displayAppName}${foundApp && !appPath ? translate(language, "runtime.missing.43e392") : ''} · ${target.startsWith(HOME) ? translate(language, "runtime.user_login_item.ec3b59") : translate(language, "runtime.system_login_item.27113c")}`
          : target.startsWith(HOME)
            ? translate(language, "runtime.user_login_item.ec3b59")
            : translate(language, "runtime.system_login_item.27113c"),
        description: directoryCleanupAvailable
          ? translate(language, "runtime.the_service_working_directory_was_confirmed_from.6aa8c9")
          : dataCleanupAvailable
          ? translate(language, "runtime.exact_paths_in_the_launch_configuration_identify.a362c7")
          : softwareCleanupAvailable
          ? translate(language, "runtime.the_associated_application_was_identified_from_t.65040a")
          : foundApp && !appPath
            ? translate(language, "runtime.the_application_referenced_by_this_launch_config.1a77cd")
            : appPath
            ? translate(language, "runtime.the_associated_application_was_identified_but_is.d45bb3")
            : isLoaded
              ? translate(language, "runtime.the_service_is_loaded_you_can_stop_it_only_or_re.515c38")
              : translate(language, "runtime.the_service_is_stopped_but_its_launch_configurat.1a8e3a"),
        ageDays,
        risk: 'review',
        status: isLoaded ? translate(language, "runtime.loaded.6f66cf") : translate(language, "runtime.stopped.2dbfa0"),
        serviceAnomalies,
        serviceMetrics: metrics,
        location: serviceLocation ?? undefined,
        evidence
      },
      undefined,
      registeredOperations,
      revealTargets,
      serviceLocation ?? undefined
    )
  })
}

async function scanServices(
  actions: Map<string, RegisteredAction>,
  revealTargets: Map<string, string>,
  language: AppLanguage
): Promise<ScanCandidate[]> {
  const [brewServices, launchAgents] = await Promise.all([
    scanBrewServices(actions, language),
    scanLaunchAgents(actions, revealTargets, language)
  ])
  return [...brewServices, ...launchAgents]
}

interface StorageDefinition extends ResolvedCleanupRule {
  target: string
  action: boolean
}

interface StorageGroupDefinition extends ResolvedCleanupRule {
  action: boolean
}

const resolvedCleanupRules = resolveCleanupRules(HOME)
const storageDefinitions: StorageDefinition[] = resolvedCleanupRules
  .filter((rule) => !rule.grouped && rule.targets.length === 1)
  .map((rule) => ({
    ...rule,
    target: rule.targets[0],
    action: rule.actionable !== false
  }))
const storageGroupDefinitions: StorageGroupDefinition[] = resolvedCleanupRules
  .filter((rule) => rule.grouped || rule.targets.length > 1)
  .map((rule) => ({ ...rule, action: rule.actionable !== false }))

async function scanDefinedStorage(
  actions: Map<string, RegisteredAction>,
  revealTargets: Map<string, string>,
  language: AppLanguage
): Promise<ScanCandidate[]> {
  const inspected = await mapLimit(storageDefinitions, 4, async (definition) => {
    if (!(await pathExists(definition.target))) return null
    const [stats, sizeBytes] = await Promise.all([
      fs.lstat(definition.target),
      getPathSize(definition.target)
    ])
    if (stats.isSymbolicLink() || !stats.isDirectory()) return null
    if (sizeBytes < (definition.minimumBytes ?? 10 * 1024 * 1024)) return null

    const action = definition.action
      ? {
          kind: 'delete-storage' as const,
          label: translate(language, "runtime.clean_permanently.fba2b0"),
          consequence: translate(language, "runtime.the_cache_will_be_permanently_deleted_to_release.938fe7"),
          reversible: false
        }
      : undefined

    return registerCandidate(
      actions,
      {
        section: 'storage',
        cleanupCategory: definition.category,
        name: localizeText(language, definition.name.zh, definition.name.en),
        subtitle: displayPath(definition.target),
        description: localizeText(language, definition.description.zh, definition.description.en),
        sizeBytes,
        ageDays: ageInDays(stats.mtime),
        risk: definition.risk,
        status: definition.risk === 'protected' ? translate(language, "runtime.analysis_only.30f43b") : translate(language, "runtime.reclaimable.320af8"),
        location: displayPath(definition.target),
        evidence: [
          translate(language, "runtime.size.a2073e", { p0: formatBytesForEvidence(sizeBytes) }),
          translate(language, "runtime.last_modified_days_ago.cd2975", { p0: ageInDays(stats.mtime) })
        ],
        action
      },
      action ? { kind: 'delete-storage', target: definition.target } : undefined,
      [],
      revealTargets,
      definition.target
    )
  })
  return inspected.filter((item): item is ScanCandidate => item !== null)
}

async function scanStorageGroups(
  actions: Map<string, RegisteredAction>,
  revealTargets: Map<string, string>,
  language: AppLanguage
): Promise<ScanCandidate[]> {
  const inspected = await mapLimit(storageGroupDefinitions, 2, async (definition) => {
    const existing = (await mapLimit(definition.targets, 4, async (target) => {
      try {
        const stats = await fs.lstat(target)
        if (stats.isSymbolicLink() || !stats.isDirectory()) return null
        return { target, stats, sizeBytes: await getPathSize(target) }
      } catch {
        return null
      }
    })).filter((item): item is { target: string; stats: Stats; sizeBytes: number } => item !== null)
    const sizeBytes = existing.reduce((sum, item) => sum + item.sizeBytes, 0)
    if (!existing.length || sizeBytes < (definition.minimumBytes ?? 5 * 1024 * 1024)) return null
    const targets = existing.map((item) => item.target)
    const latestModifiedAt = new Date(Math.max(...existing.map((item) => item.stats.mtimeMs)))
    const action = definition.action
      ? {
          kind: 'delete-storage-group' as const,
          label: translate(language, "runtime.clean_listed_caches.76f27c"),
          consequence: translate(language, "runtime.only_the_listed_rebuildable_cache_folders_are_pe.4d4dc4"),
          reversible: false,
          estimatedBytes: sizeBytes
        }
      : undefined
    return registerCandidate(
      actions,
      {
        section: 'storage',
        cleanupCategory: definition.category,
        name: localizeText(language, definition.name.zh, definition.name.en),
        subtitle: translate(language, "runtime.deterministic_rule_targets.95a5da", { p0: targets.length }),
        description: localizeText(language, definition.description.zh, definition.description.en),
        sizeBytes,
        ageDays: ageInDays(latestModifiedAt),
        risk: definition.risk,
        status: definition.risk === 'protected'
          ? translate(language, "runtime.analysis_only.30f43b")
          : definition.risk === 'safe'
            ? translate(language, "runtime.safely_rebuildable.981c5a")
            : translate(language, "runtime.review_first.9f736c"),
        location: displayPath(path.dirname(targets[0])),
        evidence: [
          translate(language, "runtime.total_size.2fef68", { p0: formatBytesForEvidence(sizeBytes) }),
          ...existing.slice(0, 5).map((item) => (
            `${displayPath(item.target)} · ${formatBytesForEvidence(item.sizeBytes)}`
          ))
        ],
        action
      },
      action ? { kind: 'delete-storage-group', target: targets[0], targets } : undefined,
      [],
      revealTargets,
      targets[0]
    )
  })
  return inspected.filter((item): item is ScanCandidate => item !== null)
}

function formatBytesForEvidence(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`
  return `${Math.max(1, Math.round(bytes / 1024 ** 2))} MB`
}

async function scanApplicationCaches(
  actions: Map<string, RegisteredAction>,
  revealTargets: Map<string, string>,
  excludedTargets: Set<string>,
  language: AppLanguage
): Promise<ScanCandidate[]> {
  const cacheRoot = path.join(HOME, 'Library/Caches')
  let names: string[]
  try {
    names = await fs.readdir(cacheRoot)
  } catch {
    return []
  }

  const targets = names
    .filter((name) => !name.startsWith('com.apple.') && name !== 'Homebrew' && name !== 'Yarn')
    .map((name) => path.join(cacheRoot, name))
    .filter((target) => !excludedTargets.has(target))

  const inspected = await mapLimit(targets, 8, async (target) => {
    try {
      const [stats, sizeBytes] = await Promise.all([fs.lstat(target), getPathSize(target)])
      if (stats.isSymbolicLink() || !stats.isDirectory()) return null
      if (sizeBytes < 50 * 1024 * 1024) return null
      const name = path.basename(target)
      return registerCandidate(
        actions,
        {
          section: 'storage',
          cleanupCategory: cleanupCategoryForTarget(target, HOME),
          name,
          subtitle: translate(language, "privacy.kind.app-cache"),
          description: translate(language, "runtime.cache_generated_by_an_application_the_applicatio.00c4ac"),
          sizeBytes,
          ageDays: ageInDays(stats.mtime),
          risk: 'safe',
          status: translate(language, "runtime.reclaimable.320af8"),
          location: displayPath(target),
          evidence: [
            translate(language, "runtime.location.66812f", { p0: displayPath(target) }),
            translate(language, "runtime.last_modified_days_ago.cd2975", { p0: ageInDays(stats.mtime) })
          ],
          action: {
            kind: 'delete-storage',
            label: translate(language, "runtime.clean_permanently.fba2b0"),
            consequence: translate(language, "runtime.the_cache_directory_will_be_permanently_deleted_.40abf7"),
            reversible: false
          }
        },
        { kind: 'delete-storage', target },
        [],
        revealTargets,
        target
      )
    } catch {
      return null
    }
  })

  return inspected
    .filter((item): item is ScanCandidate => item !== null)
    .sort((a, b) => (b.sizeBytes ?? 0) - (a.sizeBytes ?? 0))
    .slice(0, 36)
}

async function scanApplicationLogs(
  actions: Map<string, RegisteredAction>,
  revealTargets: Map<string, string>,
  language: AppLanguage
): Promise<ScanCandidate[]> {
  const logRoot = path.join(HOME, 'Library/Logs')
  let entries: Dirent[]
  try {
    entries = await fs.readdir(logRoot, { withFileTypes: true })
  } catch {
    return []
  }
  const inspected = await mapLimit(entries.slice(0, 120), 6, async (entry) => {
    if (!entry.isDirectory() || entry.isSymbolicLink() || entry.name.startsWith('com.apple.')) return null
    const target = path.join(logRoot, entry.name)
    try {
      const [stats, sizeBytes] = await Promise.all([fs.lstat(target), getPathSize(target)])
      if (stats.isSymbolicLink() || sizeBytes < 25 * 1024 * 1024) return null
      return registerCandidate(
        actions,
        {
          section: 'storage',
          cleanupCategory: 'logs',
          name: entry.name,
          subtitle: translate(language, "privacy.kind.app-logs"),
          description: translate(language, "runtime.diagnostic_and_runtime_logs_generated_by_applica.1f5b1b"),
          sizeBytes,
          ageDays: ageInDays(stats.mtime),
          risk: 'review',
          status: translate(language, "runtime.review_first.9f736c"),
          location: displayPath(target),
          evidence: [
            translate(language, "runtime.size.a2073e", { p0: formatBytesForEvidence(sizeBytes) }),
            translate(language, "runtime.last_modified_days_ago.cd2975", { p0: ageInDays(stats.mtime) })
          ],
          action: {
            kind: 'delete-storage',
            label: translate(language, "runtime.delete_logs_permanently.498c16"),
            consequence: translate(language, "runtime.old_logs_from_this_application_are_permanently_r.a27cb8"),
            reversible: false,
            estimatedBytes: sizeBytes
          }
        },
        { kind: 'delete-storage', target },
        [],
        revealTargets,
        target
      )
    } catch {
      return null
    }
  })
  return inspected
    .filter((item): item is ScanCandidate => item !== null)
    .sort((left, right) => (right.sizeBytes ?? 0) - (left.sizeBytes ?? 0))
    .slice(0, 12)
}

interface ContainerCacheTarget {
  target: string
  identity: string
  kind: 'sandbox-cache' | 'group-cache'
}

async function discoverContainerCacheTargets(excludedTargets: Set<string>): Promise<ContainerCacheTarget[]> {
  const roots = [
    {
      root: path.join(HOME, 'Library', 'Containers'),
      targets: (identity: string) => [
        path.join(HOME, 'Library', 'Containers', identity, 'Data', 'Library', 'Caches'),
        path.join(HOME, 'Library', 'Containers', identity, 'Data', 'tmp')
      ]
    },
    {
      root: path.join(HOME, 'Library', 'Group Containers'),
      targets: (identity: string) => [
        path.join(HOME, 'Library', 'Group Containers', identity, 'Library', 'Caches'),
        path.join(HOME, 'Library', 'Group Containers', identity, 'tmp')
      ]
    }
  ]

  const discovered: ContainerCacheTarget[] = []
  for (const definition of roots) {
    let entries: Dirent[]
    try {
      entries = await fs.readdir(definition.root, { withFileTypes: true })
    } catch {
      continue
    }
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.isSymbolicLink()) continue
      for (const target of definition.targets(entry.name)) {
        if (excludedTargets.has(target)) continue
        const kind = dynamicCleanupTargetKind(target, HOME)
        if (kind !== 'sandbox-cache' && kind !== 'group-cache') continue
        discovered.push({ target, identity: entry.name, kind })
      }
    }
  }
  return discovered
}

async function scanContainerCaches(
  actions: Map<string, RegisteredAction>,
  revealTargets: Map<string, string>,
  excludedTargets: Set<string>,
  language: AppLanguage
): Promise<ScanCandidate[]> {
  const targets = await discoverContainerCacheTargets(excludedTargets)
  const measured = await mapLimit(targets, 10, async (item) => {
    try {
      const [stats, sizeBytes] = await Promise.all([fs.lstat(item.target), getPathSize(item.target)])
      if (stats.isSymbolicLink() || !stats.isDirectory() || sizeBytes < 20 * 1024 * 1024) return null
      return { ...item, stats, sizeBytes }
    } catch {
      return null
    }
  })

  return measured
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((left, right) => right.sizeBytes - left.sizeBytes)
    .slice(0, 40)
    .map((item) => registerCandidate(
      actions,
      {
        section: 'storage',
        cleanupCategory: 'applications',
        name: item.identity,
        subtitle: item.kind === 'sandbox-cache'
          ? translate(language, "runtime.sandboxed_application_cache.d6198e")
          : translate(language, "runtime.shared_application_cache.760f8e"),
        description: item.kind === 'sandbox-cache'
          ? translate(language, "runtime.the_caches_or_tmp_folder_of_a_sandboxed_macos_ap.f090c5")
          : translate(language, "runtime.the_caches_or_tmp_folder_in_a_third_party_shared.d4654e"),
        sizeBytes: item.sizeBytes,
        ageDays: ageInDays(item.stats.mtime),
        risk: 'safe',
        status: translate(language, "runtime.structure_verified.29803b"),
        location: displayPath(item.target),
        evidence: [
          translate(language, "runtime.matched_only_the_cache_structure.f1dcba", { p0: path.basename(item.target) }),
          translate(language, "runtime.size.a2073e", { p0: formatBytesForEvidence(item.sizeBytes) })
        ],
        action: {
          kind: 'delete-storage',
          label: translate(language, "runtime.clean_permanently.fba2b0"),
          consequence: translate(language, "runtime.only_this_container_cache_folder_is_deleted_acco.f4ed23"),
          reversible: false,
          estimatedBytes: item.sizeBytes
        }
      },
      { kind: 'delete-storage', target: item.target },
      [],
      revealTargets,
      item.target
    ))
}

function hiddenArtifactSourceLabel(
  source: HiddenHomeArtifactSource,
  language: AppLanguage
): string {
  const labels: Record<HiddenHomeArtifactSource, [string, string]> = {
    home: ['Home 隐藏项目', 'Hidden Home item'],
    config: ['.config 隐藏配置', 'Hidden .config item'],
    cache: ['.cache 隐藏缓存', 'Hidden .cache item'],
    'local-share': ['.local/share 隐藏数据', 'Hidden .local/share data'],
    'application-support': ['Application Support 应用数据', 'Application Support data']
  }
  return localizeText(language, labels[source][0], labels[source][1])
}

async function scanHiddenHomeArtifacts(
  actions: Map<string, RegisteredAction>,
  revealTargets: Map<string, string>,
  applications: readonly InstalledApplication[],
  language: AppLanguage
): Promise<ScanCandidate[]> {
  const installedIdentities = installedApplicationIdentityTokens(applications)
  const commandIdentities = await installedCommandIdentityTokens(commandSearchRoots(HOME))
  for (const identity of commandIdentities) installedIdentities.add(identity)
  const discovered = await discoverHiddenHomeArtifacts(installedIdentities, HOME)
  const measured = await mapLimit(discovered.slice(0, 300), 6, async (artifact) => {
    try {
      return { artifact, sizeBytes: await getPathSize(artifact.target) }
    } catch {
      return null
    }
  })

  return measured
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((left, right) => right.sizeBytes - left.sizeBytes)
    .slice(0, 80)
    .map(({ artifact, sizeBytes }) => {
      return registerCandidate(
        actions,
        {
          section: 'storage',
          cleanupCategory: 'applications',
          name: artifact.name,
          subtitle: hiddenArtifactSourceLabel(artifact.source, language),
          description: translate(language, "runtime.no_installed_application_or_indexed_executable_c.2f7f94"),
          sizeBytes,
          ageDays: ageInDays(artifact.modifiedAt),
          risk: 'review',
          status: translate(language, "runtime.ownership_review.50b0dd"),
          location: displayPath(artifact.target),
          evidence: [
            translate(language, "runtime.application_data_location.62e698", { p0: displayPath(artifact.target) }),
            translate(language, "runtime.no_installed_macos_application_or_executable_com.d5c608"),
            translate(language, "runtime.last_modified_days_ago.cd2975", { p0: ageInDays(artifact.modifiedAt) })
          ],
          action: {
            kind: 'trash-home-artifact',
            label: translate(language, "legacy.move_to_trash.488326"),
            consequence: translate(language, "runtime.the_entire_item_including_its_configuration_and_.68dcfb"),
            reversible: true,
            estimatedBytes: sizeBytes
          }
        },
        {
          kind: 'trash-home-artifact',
          target: artifact.target,
          expectedModifiedAtMs: artifact.modifiedAtMs,
          expectedKind: artifact.kind
        },
        [],
        revealTargets,
        artifact.target
      )
    })
}

async function scanProjectArtifacts(
  actions: Map<string, RegisteredAction>,
  revealTargets: Map<string, string>,
  language: AppLanguage
): Promise<ScanCandidate[]> {
  const discovered = await discoverProjectArtifacts(HOME)
  const measured = await mapLimit(discovered.slice(0, 180), 6, async (artifact) => {
    try {
      const sizeBytes = await getPathSize(artifact.target)
      return sizeBytes >= 20 * 1024 * 1024 ? { artifact, sizeBytes } : null
    } catch {
      return null
    }
  })

  return measured
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((left, right) => right.sizeBytes - left.sizeBytes)
    .slice(0, 80)
    .map(({ artifact, sizeBytes }) => registerCandidate(
      actions,
      {
        section: 'storage',
        cleanupCategory: 'developer',
        name: artifact.artifactName,
        subtitle: `${artifact.projectName} · ${localizeText(language, artifact.label.zh, artifact.label.en)}`,
        description: translate(language, "runtime.a_rebuildable_dependency_build_or_test_artifact_.fc55de"),
        sizeBytes,
        ageDays: projectArtifactAgeDays(artifact),
        risk: 'review',
        status: translate(language, "runtime.developer_artifact.04525b"),
        location: displayPath(artifact.target),
        evidence: [
          translate(language, "runtime.project.d6bb75", { p0: displayPath(artifact.projectRoot) }),
          translate(language, "runtime.size.a2073e", { p0: formatBytesForEvidence(sizeBytes) }),
          translate(language, "runtime.last_modified_days_ago.cd2975", { p0: projectArtifactAgeDays(artifact) })
        ],
        action: {
          kind: 'trash-project-artifact',
          label: translate(language, "legacy.move_to_trash.488326"),
          consequence: translate(language, "runtime.the_project_artifact_directory_moves_to_the_tras.8a34f2"),
          reversible: true,
          estimatedBytes: sizeBytes
        }
      },
      undefined,
      [{
        action: {
          kind: 'trash-project-artifact',
          label: translate(language, "legacy.move_to_trash.488326"),
          consequence: translate(language, "runtime.move_to_trash_and_restore_it_from_finder_if_need.69dc8a"),
          reversible: true,
          estimatedBytes: sizeBytes
        },
        registeredAction: {
          kind: 'trash-project-artifact',
          target: artifact.target,
          projectRoot: artifact.projectRoot,
          expectedModifiedAtMs: artifact.modifiedAtMs,
          expectedKind: artifact.kind
        }
      }],
      revealTargets,
      artifact.target
    ))
}

async function scanBrewVersions(
  actions: Map<string, RegisteredAction>,
  revealTargets: Map<string, string>,
  language: AppLanguage
): Promise<ScanCandidate[]> {
  const brew = ['/opt/homebrew/bin/brew', '/usr/local/bin/brew'].find((item) =>
    require('node:fs').existsSync(item)
  )
  if (!brew) return []

  let cellar: string
  try {
    cellar = (await run(brew, ['--cellar'])).stdout.trim()
  } catch {
    return []
  }

  let formulas: string[]
  try {
    formulas = await fs.readdir(cellar)
  } catch {
    return []
  }

  const installedFormulae = (
    await mapLimit(formulas, 10, async (formula) => {
      const formulaRoot = path.join(cellar, formula)
      try {
        const versions = (await fs.readdir(formulaRoot, { withFileTypes: true }))
          .filter((entry) => entry.isDirectory())
          .map((entry) => entry.name)
          .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
        return versions.length > 1 ? { formula, formulaRoot, versions } : null
      } catch {
        return null
      }
    })
  ).filter((item): item is { formula: string; formulaRoot: string; versions: string[] } => item !== null)
  if (!installedFormulae.length) return []

  let cleanupPreview: CommandResult
  try {
    cleanupPreview = await run(
      brew,
      ['cleanup', '--dry-run', ...installedFormulae.map((item) => item.formula)],
      60_000
    )
  } catch {
    return []
  }
  const cleanupOutput = `${cleanupPreview.stdout}\n${cleanupPreview.stderr}`
  if (!cleanupOutput.includes(`Would remove: ${cellar}${path.sep}`)) return []

  const candidates = await mapLimit(installedFormulae, 5, async ({ formula, formulaRoot, versions }) => {
    try {
      const removableVersions = brewCleanupVersionTargets(
        cleanupOutput,
        formulaRoot,
        versions
      )
      if (!removableVersions.length) return null

      const retainedVersions = versions.filter((version) => !removableVersions.includes(version))
      const sizeParts = await mapLimit(removableVersions, 2, (version) =>
        getPathSize(path.join(formulaRoot, version))
      )
      const sizeBytes = sizeParts.reduce((sum, value) => sum + value, 0)
      if (sizeBytes < 5 * 1024 * 1024) return null

      return registerCandidate(
        actions,
        {
          section: 'storage',
          cleanupCategory: 'developer',
          name: formula,
          subtitle: translate(language, "runtime.homebrew_can_clean_old_versions.198dae", { p0: removableVersions.length }),
          description: translate(language, "runtime.only_old_kegs_that_homebrew_confirms_are_safe_to.0650c9"),
          sizeBytes,
          risk: 'safe',
          status: translate(language, "runtime.old_versions.1fbb7a"),
          location: displayPath(formulaRoot),
          evidence: [
            translate(language, "runtime.versions_kept.181645", { p0: retainedVersions.join(', ') }),
            translate(language, "runtime.versions_to_clean.739be9", { p0: removableVersions.join(', ') })
          ],
          action: {
            kind: 'brew-cleanup',
            label: translate(language, "runtime.clean_old_versions.aae9bd"),
            consequence: translate(language, "runtime.homebrew_will_clean_old_versions_the_current_ver.eb1ec7", { p0: formula }),
            reversible: false
          }
        },
        { kind: 'brew-cleanup', target: formula, formulaRoot, removableVersions },
        [],
        revealTargets,
        formulaRoot
      )
    } catch {
      return null
    }
  })

  return candidates.filter((item): item is ScanCandidate => item !== null)
}

async function scanStorage(
  actions: Map<string, RegisteredAction>,
  revealTargets: Map<string, string>,
  language: AppLanguage
): Promise<ScanCandidate[]> {
  const definedTargets = new Set([
    ...storageDefinitions.map((item) => item.target),
    ...storageGroupDefinitions.flatMap((item) => item.targets)
  ])
  const [defined, groups, caches, logs, containerCaches, brewVersions] = await Promise.all([
    scanDefinedStorage(actions, revealTargets, language),
    scanStorageGroups(actions, revealTargets, language),
    scanApplicationCaches(actions, revealTargets, definedTargets, language),
    scanApplicationLogs(actions, revealTargets, language),
    scanContainerCaches(actions, revealTargets, definedTargets, language),
    scanBrewVersions(actions, revealTargets, language)
  ])
  return [...defined, ...groups, ...caches, ...logs, ...containerCaches, ...brewVersions].sort(
    (a, b) => (b.sizeBytes ?? 0) - (a.sizeBytes ?? 0)
  )
}

export interface ApplicationMetadata {
  target: string
  name: string
  bundleId: string | null
  version: string
  sizeBytes: number
  lastUsedAt: Date | null
  backgroundOnly: boolean
  executable: string | null
  urlSchemes: string[]
  sparkleFeedUrl: string | null
  buildVersion: string | null
  appStoreReceipt: boolean
}

interface ApplicationScan {
  candidates: ScanCandidate[]
  applications: InstalledApplication[]
}

interface HomebrewCaskUpdate {
  token: string
  name: string
  latestVersion: string | null
}

export interface ApplicationUpdate {
  source: 'homebrew-cask' | 'mac-app-store' | 'sparkle'
  token: string
  latestVersion: string | null
  mode: 'direct' | 'external'
  downloadUrl?: string
}

export function selectApplicationUpdate(
  homebrewUpdate: ApplicationUpdate | null | undefined,
  macAppStoreUpdate: ApplicationUpdate | null | undefined,
  sparkleUpdate: ApplicationUpdate | null | undefined
): ApplicationUpdate | undefined {
  return homebrewUpdate ?? macAppStoreUpdate ?? sparkleUpdate ?? undefined
}

const APPLICATION_ROOTS = [
  '/Applications',
  path.join(HOME, 'Applications'),
  '/System/Applications'
]

function applicationUpdateTokens(application: Pick<ApplicationMetadata, 'name' | 'target' | 'bundleId'>): string[] {
  return [application.name, path.basename(application.target, '.app'), application.bundleId ?? '']
    .map((value) => value.toLocaleLowerCase().replace(/[^a-z0-9]+/g, ''))
    .filter(Boolean)
}

function caskUpdateTokens(update: HomebrewCaskUpdate): string[] {
  return [update.name, update.token]
    .map((value) => value.toLocaleLowerCase().replace(/[^a-z0-9]+/g, ''))
    .filter(Boolean)
}

function parseJsonLines<T>(value: string): T | null {
  try {
    return JSON.parse(value) as T
  } catch {
    const lines = value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
    for (let index = lines.length; index > 0; index -= 1) {
      try {
        return JSON.parse(lines.slice(0, index).join('\n')) as T
      } catch {
        // mas versions have emitted both a JSON array and one JSON object per line.
      }
    }
    return null
  }
}

function parseJsonObjects(value: string): Record<string, unknown>[] {
  const objects: Record<string, unknown>[] = []
  let depth = 0
  let start = -1
  let quoted = false
  let escaped = false
  for (let index = 0; index < value.length; index += 1) {
    const character = value[index]
    if (quoted) {
      if (escaped) escaped = false
      else if (character === '\\') escaped = true
      else if (character === '"') quoted = false
      continue
    }
    if (character === '"') {
      quoted = true
      continue
    }
    if (character === '{') {
      if (depth === 0) start = index
      depth += 1
    } else if (character === '}' && depth > 0) {
      depth -= 1
      if (depth === 0 && start >= 0) {
        try {
          const parsed = JSON.parse(value.slice(start, index + 1)) as unknown
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) objects.push(parsed as Record<string, unknown>)
        } catch {
          // Ignore malformed object fragments and continue with the remaining stream.
        }
        start = -1
      }
    }
  }
  return objects
}

function updateVersionParts(value: string): number[] {
  return value.replace(/^v/i, '').match(/\d+/g)?.map((part) => Number(part)) ?? []
}

function isVersionNewer(latest: string, current: string): boolean {
  const left = updateVersionParts(latest)
  const right = updateVersionParts(current)
  if (!left.length || !right.length) return false
  const length = Math.max(left.length, right.length)
  for (let index = 0; index < length; index += 1) {
    const a = left[index] ?? 0
    const b = right[index] ?? 0
    if (a !== b) return a > b
  }
  return false
}

function compareVersions(left: string, right: string): number {
  const leftParts = updateVersionParts(left)
  const rightParts = updateVersionParts(right)
  if (!leftParts.length || !rightParts.length) return 0
  for (let index = 0; index < Math.max(leftParts.length, rightParts.length); index += 1) {
    const difference = (leftParts[index] ?? 0) - (rightParts[index] ?? 0)
    if (difference) return difference
  }
  return 0
}

function masExecutable(): string | null {
  return ['/opt/homebrew/bin/mas', '/usr/local/bin/mas', '/usr/bin/mas']
    .find((candidate) => existsSync(candidate)) ?? null
}

async function discoverMacAppStoreUpdates(applications: readonly ApplicationMetadata[], language: AppLanguage): Promise<Map<string, ApplicationUpdate>> {
  const mas = masExecutable()
  const updates = new Map<string, ApplicationUpdate>()
  if (mas) {
    try {
      const { stdout } = await run(mas, ['outdated', '--json'], 15_000)
      const payload = parseJsonLines<unknown>(stdout)
      const items = Array.isArray(payload)
        ? payload
        : parseJsonObjects(stdout)
      items.forEach((value) => {
        if (!value || typeof value !== 'object' || Array.isArray(value)) return
        const item = value as Record<string, unknown>
        const token = [item.adamID, item.appID, item.appId, item.id].find((candidate) => (
          typeof candidate === 'string' || typeof candidate === 'number'
        ))
        const bundleId = [item.bundleID, item.bundleId, item.bundleIdentifier].find((candidate): candidate is string => typeof candidate === 'string')?.trim().toLowerCase() ?? ''
        const latestVersion = [item.newVersion, item.latestVersion, item.version].find((candidate): candidate is string => (
          typeof candidate === 'string' && candidate.trim().length > 0
        ))?.trim() ?? null
        if ((typeof token !== 'string' && typeof token !== 'number') || !bundleId) return
        updates.set(bundleId, { source: 'mac-app-store', token: String(token), latestVersion, mode: 'direct' })
      })
    } catch {
      // The Apple lookup below remains useful when mas cannot inspect the receipt.
    }
  }

  const macOSVersion = await run('/usr/bin/sw_vers', ['-productVersion'], 3_000).then((result) => result.stdout.trim()).catch(() => undefined)
  const lookup = await lookupAppStoreUpdates(
    applications,
    { country: language === 'zh-CN' ? 'cn' : language === 'ja-JP' ? 'jp' : 'us', canInstall: Boolean(mas), macOSVersion }
  )
  lookup.forEach((update, bundleId) => {
    const current = updates.get(bundleId)
    if (!current || (update.latestVersion && (!current.latestVersion || isVersionNewer(update.latestVersion, current.latestVersion)))) {
      updates.set(bundleId, update)
    }
  })
  return updates
}

function decodeXmlEntities(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
}

function sparkleAttribute(tag: string, name: string): string | null {
  const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = tag.match(new RegExp(`${escapedName}\\s*=\\s*["']([^"']+)["']`, 'i'))
  return match?.[1] ? decodeXmlEntities(match[1].trim()) : null
}

function sparkleElement(block: string, name: string): string | null {
  const match = block.match(new RegExp(`<${name}\\b[^>]*>([^<]+)<\\/${name}>`, 'i'))
  return match?.[1] ? decodeXmlEntities(match[1].trim()) : null
}

function supportedSparkleDownloadUrl(value: string | null): string | undefined {
  if (!value) return undefined
  try {
    const parsed = new URL(value)
    const extension = path.extname(parsed.pathname).toLowerCase()
    return parsed.protocol === 'https:' && ['.dmg', '.zip', '.tar', '.gz', '.tgz', '.xz'].includes(extension)
      ? value
      : undefined
  } catch {
    return undefined
  }
}

interface ParsedSparkleUpdateItem {
  version: string
  buildVersion: string | null
  downloadUrl: string | null
}

function parsedSparkleUpdateItemsFromFeed(xml: string): ParsedSparkleUpdateItem[] {
  return [...xml.matchAll(/<item\b[\s\S]*?<\/item>/gi)].flatMap((item) => {
    const block = item[0]
    const itemTag = block.match(/<item\b[^>]*>/i)?.[0] ?? ''
    const enclosure = block.match(/<enclosure\b[^>]*>/i)?.[0] ?? ''
    const buildVersion = sparkleAttribute(enclosure, 'sparkle:version') ??
      sparkleElement(block, 'sparkle:version') ??
      sparkleAttribute(itemTag, 'sparkle:version')
    const shortVersion = sparkleAttribute(enclosure, 'sparkle:shortVersionString') ??
      sparkleElement(block, 'sparkle:shortVersionString') ??
      sparkleAttribute(itemTag, 'sparkle:shortVersionString')
    const version = shortVersion ?? buildVersion
    if (!version) return []
    return [{ version, buildVersion, downloadUrl: sparkleAttribute(enclosure, 'url') }]
  })
}

export function sparkleUpdateItemsFromFeed(xml: string): Array<{ version: string; downloadUrl: string | null }> {
  return parsedSparkleUpdateItemsFromFeed(xml).map(({ version, downloadUrl }) => ({ version, downloadUrl }))
}

export function sparkleVersionFromFeed(xml: string): string | null {
  const versions = sparkleUpdateItemsFromFeed(xml).map((item) => item.version)
  return versions.sort((left, right) => {
    const leftParts = updateVersionParts(left)
    const rightParts = updateVersionParts(right)
    for (let index = 0; index < Math.max(leftParts.length, rightParts.length); index += 1) {
      const difference = (rightParts[index] ?? 0) - (leftParts[index] ?? 0)
      if (difference) return difference
    }
    return right.localeCompare(left)
  })[0] ?? null
}

const DUCKDUCKGO_RELEASES_ENDPOINT = 'https://api.github.com/repos/duckduckgo/apple-browsers/releases?per_page=100'

interface DuckDuckGoRelease {
  tag_name?: unknown
  draft?: unknown
}

export function duckDuckGoReleaseUpdateFromPayload(
  payload: unknown,
  currentVersion: string,
  currentBuildVersion: string | null,
  feedUrl: string
): ApplicationUpdate | null {
  if (!Array.isArray(payload)) return null
  const releases = payload.flatMap((value): Array<{ version: string; buildVersion: string | null }> => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return []
    const release = value as DuckDuckGoRelease
    if (release.draft === true || typeof release.tag_name !== 'string') return []
    const match = release.tag_name.trim().match(/^(\d+(?:\.\d+){2})(?:-(\d+))?\+macos$/i)
    if (!match) return []
    return [{ version: match[1], buildVersion: match[2] ?? null }]
  })
  releases.sort((left, right) => compareVersions(right.version, left.version) || compareVersions(right.buildVersion ?? '', left.buildVersion ?? ''))
  const latest = releases[0]
  if (!latest) return null
  const newerMarketing = compareVersions(latest.version, currentVersion)
  const newerBuild = latest.buildVersion && currentBuildVersion
    ? compareVersions(latest.buildVersion, currentBuildVersion) > 0
    : false
  if (newerMarketing <= 0 && !newerBuild) return null
  return {
    source: 'sparkle',
    token: feedUrl,
    latestVersion: latest.version,
    mode: 'external'
  }
}

function sparkleItemIsNewer(
  item: ParsedSparkleUpdateItem,
  currentVersion: string,
  currentBuildVersion: string | null
): boolean {
  const marketingComparison = compareVersions(item.version, currentVersion)
  if (marketingComparison > 0) return true
  if (marketingComparison < 0 || !item.buildVersion || !currentBuildVersion) return false
  return compareVersions(item.buildVersion, currentBuildVersion) > 0
}

function compareSparkleItems(left: ParsedSparkleUpdateItem, right: ParsedSparkleUpdateItem): number {
  return compareVersions(right.version, left.version) || compareVersions(right.buildVersion ?? '', left.buildVersion ?? '')
}

export async function discoverSparkleUpdate(
  application: Pick<ApplicationMetadata, 'sparkleFeedUrl' | 'version' | 'buildVersion' | 'bundleId'>,
  fetcher: typeof fetch = fetch
): Promise<ApplicationUpdate | null> {
  const feedUrl = application.sparkleFeedUrl
  if (!feedUrl || !/^https:\/\//i.test(feedUrl)) return null
  try {
    const response = await fetchHttps(feedUrl, { signal: AbortSignal.timeout(5_000), headers: { accept: 'application/rss+xml, application/xml, text/xml' } }, fetcher)
    if (response.ok) {
      const items = parsedSparkleUpdateItemsFromFeed(await response.text())
        .filter((item) => sparkleItemIsNewer(item, application.version, application.buildVersion))
        .sort(compareSparkleItems)
      const latest = items[0]
      if (latest) {
        const downloadUrl = supportedSparkleDownloadUrl(latest.downloadUrl)
        return {
          source: 'sparkle',
          token: feedUrl,
          latestVersion: latest.version,
          mode: downloadUrl ? 'direct' : 'external',
          downloadUrl
        }
      }
    }
  } catch {
    // DuckDuckGo's static CDN can be unavailable independently of GitHub.
  }
  if (application.bundleId?.toLowerCase() !== 'com.duckduckgo.mobile.ios') return null
  try {
    const response = await fetcher(DUCKDUCKGO_RELEASES_ENDPOINT, {
      signal: AbortSignal.timeout(8_000),
      headers: { accept: 'application/vnd.github+json', 'user-agent': 'DiskCollie application update checker' }
    })
    if (!response.ok) return null
    return duckDuckGoReleaseUpdateFromPayload(await response.json(), application.version, application.buildVersion, feedUrl)
  } catch {
    return null
  }
}

export function homebrewCaskUpdatesFromJson(payload: unknown): HomebrewCaskUpdate[] {
  if (!payload || typeof payload !== 'object' || !('casks' in payload) || !Array.isArray(payload.casks)) return []
  return payload.casks.flatMap((value) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return []
    const item = value as Record<string, unknown>
    // Current brew outdated JSON calls the cask token "name"; older versions provided "token".
    const token = [item.token, item.name].find((candidate): candidate is string => typeof candidate === 'string' && Boolean(candidate.trim()))?.trim() ?? ''
    if (!/^[a-z0-9][a-z0-9@._+-]*$/.test(token) || item.pinned === true) return []
    const name = typeof item.name === 'string' ? item.name : token
    const latestVersion = [item.current_version, item.latest_version, item.version]
      .find((candidate): candidate is string => typeof candidate === 'string' && candidate.trim().length > 0)?.trim() ?? null
    return [{ token, name, latestVersion }]
  })
}

async function discoverHomebrewCaskUpdates(): Promise<HomebrewCaskUpdate[]> {
  const brew = ['/opt/homebrew/bin/brew', '/usr/local/bin/brew', '/home/linuxbrew/.linuxbrew/bin/brew']
    .find((candidate) => existsSync(candidate))
  if (!brew) return []
  try {
    const { stdout } = await run(brew, ['outdated', '--cask', '--greedy', '--json=v2'], 15_000)
    return homebrewCaskUpdatesFromJson(JSON.parse(stdout))
  } catch {
    return []
  }
}

export function plistApplicationName(info: Record<string, unknown>): string | null {
  for (const key of ['CFBundleDisplayName', 'CFBundleName']) {
    const value = info[key]
    if (typeof value !== 'string') continue
    const name = value.trim()
    if (name && !name.includes('$(') && !/^(?:null|\(null\)|<null>|undefined)$/i.test(name)) return name
  }
  return null
}

export function applicationNamePlistPaths(target: string, language: AppLanguage): string[] {
  const resources = path.join(target, 'Contents', 'Resources')
  const directories = language === 'ja-JP' ? ['ja.lproj', 'ja_JP.lproj', 'Japanese.lproj']
    : language === 'zh-CN' ? ['zh-Hans.lproj', 'zh_CN.lproj', 'zh.lproj'] : []
  const localized = directories.map(directory => path.join(resources, directory, 'InfoPlist.strings'))
  const developmentLocalization = language === 'zh-CN'
    ? [path.join(resources, 'InfoPlist.strings')]
    : []
  return [...localized, ...developmentLocalization, path.join(target, 'Contents', 'Info.plist')]
}

async function readPlist(target: string): Promise<Record<string, unknown> | null> {
  if (!(await pathExists(target))) return null
  try {
    const { stdout } = await run('/usr/bin/plutil', ['-convert', 'json', '-o', '-', target])
    const value = JSON.parse(stdout) as unknown
    return value && typeof value === 'object' && !Array.isArray(value)
      ? value as Record<string, unknown>
      : null
  } catch {
    return null
  }
}

export function applicationPlistCapabilities(info: Record<string, unknown> | null): {
  backgroundOnly: boolean
  executable: string | null
  urlSchemes: string[]
  sparkleFeedUrl: string | null
} {
  const urlTypes = Array.isArray(info?.CFBundleURLTypes) ? info.CFBundleURLTypes : []
  const urlSchemes = urlTypes.flatMap((value) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return []
    const schemes = (value as Record<string, unknown>).CFBundleURLSchemes
    return Array.isArray(schemes)
      ? schemes.filter((scheme): scheme is string => typeof scheme === 'string')
      : []
  }).map((scheme) => scheme.trim()).filter(Boolean)
  return {
    backgroundOnly: info?.LSBackgroundOnly === true,
    executable: typeof info?.CFBundleExecutable === 'string' ? info.CFBundleExecutable : null,
    urlSchemes: [...new Set(urlSchemes)].slice(0, 20),
    sparkleFeedUrl: typeof info?.SUFeedURL === 'string' ? info.SUFeedURL.trim() || null : null
  }
}

export async function resolveApplicationName(
  target: string,
  language: AppLanguage
): Promise<string> {
  for (const plistPath of applicationNamePlistPaths(target, language)) {
    const info = await readPlist(plistPath)
    const name = info ? plistApplicationName(info) : null
    if (name) return name
  }
  return path.basename(target, '.app')
}

export function applicationScope(target: string): ApplicationScope {
  if (target === path.join(HOME, 'Applications') || target.startsWith(`${path.join(HOME, 'Applications')}${path.sep}`)) {
    return 'user'
  }
  if (target === '/System' || target.startsWith(`/System${path.sep}`)) return 'system'
  return 'shared'
}

export async function findApplications(root: string, depth = 2, strict = false): Promise<string[]> {
  if (depth < 0) return []
  let entries: Awaited<ReturnType<typeof fs.readdir>>
  try {
    entries = await fs.readdir(root, { withFileTypes: true }) as never
  } catch (error) {
    if(strict&&(error as NodeJS.ErrnoException).code!=='ENOENT')throw error
    return []
  }

  const found: string[] = []
  for (const entry of entries as unknown as import('node:fs').Dirent[]) {
    if (!entry.isDirectory()) continue
    const target = path.join(root, entry.name)
    if (entry.name.endsWith('.app')) {
      found.push(target)
    } else if (!entry.name.startsWith('.') && depth > 0) {
      found.push(...(await findApplications(target, depth - 1)))
    }
  }
  return found
}

export async function inspectApplication(target: string, language: AppLanguage, activityFallback = true, measureFallback = true): Promise<ApplicationMetadata | null> {
  const namePromise = resolveApplicationName(target, language)
  const infoPromise = readPlist(path.join(target, 'Contents', 'Info.plist'))
  const bundleModifiedAtPromise = applicationBundleModifiedAt(target)
  try {
    const { stdout } = await run('/usr/bin/mdls', [
      '-name',
      'kMDItemCFBundleIdentifier',
      '-name',
      'kMDItemVersion',
      '-name',
      'kMDItemLastUsedDate',
      '-name',
      'kMDItemFSSize',
      '-name',
      'kMDItemLogicalSize',
      target
    ], measureFallback ? 12_000 : 3_000)
    const sizeValue = parseMetadataValue(stdout, 'kMDItemLogicalSize') ??
      parseMetadataValue(stdout, 'kMDItemFSSize')
    const dateValue = parseMetadataValue(stdout, 'kMDItemLastUsedDate')
    const info = await infoPromise
    const bundleModifiedAt = await bundleModifiedAtPromise
    const capabilities = applicationPlistCapabilities(info)
    return {
      target,
      name: await namePromise,
      bundleId: parseMetadataValue(stdout, 'kMDItemCFBundleIdentifier') ??
        (typeof info?.CFBundleIdentifier === 'string' ? info.CFBundleIdentifier : null),
      version: parseMetadataValue(stdout, 'kMDItemVersion') ??
        (typeof info?.CFBundleShortVersionString === 'string' ? info.CFBundleShortVersionString : translate(language, "runtime.unknown_version.bc89d9")),
      sizeBytes: Number.parseInt(sizeValue ?? '0', 10) || 0,
      lastUsedAt: parseApplicationLastUsedDate(dateValue, activityFallback ? bundleModifiedAt : null),
      ...capabilities,
      buildVersion: typeof info?.CFBundleVersion === 'string' ? info.CFBundleVersion : null,
      appStoreReceipt: await pathExists(path.join(target, 'Contents', '_MASReceipt', 'receipt'))
    }
  } catch {
    const info = await infoPromise
    const bundleModifiedAt = await bundleModifiedAtPromise
    if (info) {
      const capabilities = applicationPlistCapabilities(info)
      return {
        target,
        name: await namePromise,
        bundleId: typeof info.CFBundleIdentifier === 'string' ? info.CFBundleIdentifier : null,
        version: typeof info.CFBundleShortVersionString === 'string'
          ? info.CFBundleShortVersionString
          : translate(language, "runtime.unknown_version.bc89d9"),
        sizeBytes: measureFallback ? await getPathSize(target) : 0,
        lastUsedAt: parseApplicationLastUsedDate(null, activityFallback ? bundleModifiedAt : null),
        ...capabilities,
        buildVersion: typeof info.CFBundleVersion === 'string' ? info.CFBundleVersion : null,
        appStoreReceipt: await pathExists(path.join(target, 'Contents', '_MASReceipt', 'receipt'))
      }
    }
    return {
      target,
      name: await namePromise,
      bundleId: null,
      version: translate(language, "runtime.unknown_version.bc89d9"),
      sizeBytes: 0,
      lastUsedAt: parseApplicationLastUsedDate(null, activityFallback ? bundleModifiedAt : null),
      ...applicationPlistCapabilities(null),
      buildVersion: null,
      appStoreReceipt: false
    }
  }
}

export async function discoverApplicationUpdates(applications: readonly ApplicationMetadata[], language: AppLanguage): Promise<Map<string,ApplicationUpdate>> {
  const [homebrewUpdates, macAppStoreUpdates, sparkleUpdates] = await Promise.all([
    discoverHomebrewCaskUpdates(),
    discoverMacAppStoreUpdates(applications, language),
    mapLimit([...applications], 4, (application) => discoverSparkleUpdate(application))
  ])
  const sparkleByPath = new Map(applications.map((application, index) => [application.target, sparkleUpdates[index]]))
  const updates = new Map<string,ApplicationUpdate>()
  for (const application of applications) {
    const brewUpdate = !application.appStoreReceipt && homebrewUpdates.find((candidate) => {
      const applicationTokens = applicationUpdateTokens(application)
      const updateTokens = caskUpdateTokens(candidate)
      return applicationTokens.some((token) => updateTokens.includes(token)) &&
        (!candidate.latestVersion || isVersionNewer(candidate.latestVersion, application.version))
    })
    const masUpdate = application.appStoreReceipt && application.bundleId
      ? macAppStoreUpdates.get(application.bundleId.toLocaleLowerCase())
      : undefined
    const update = selectApplicationUpdate(
      brewUpdate
        ? { source: 'homebrew-cask' as const, token: brewUpdate.token, latestVersion: brewUpdate.latestVersion, mode: 'direct' as const }
        : undefined,
      masUpdate,
      sparkleByPath.get(application.target)
    )
    if(update) updates.set(application.target,update)
  }
  return updates
}

async function scanApplications(
  actions: Map<string, RegisteredAction>,
  revealTargets: Map<string, string>,
  language: AppLanguage
): Promise<ApplicationScan> {
  const discovered = await Promise.all(APPLICATION_ROOTS.map((root) => findApplications(root)))
  const appPaths = discovered.flat()
  const inspected = await mapLimit([...new Set(appPaths)], 8, (target) => inspectApplication(target, language))
  const applications = inspected.filter((item): item is ApplicationMetadata => item !== null)
  const updates = await discoverApplicationUpdates(applications, language)
  const inventoryApplications = applications.filter(
    (application) => application.bundleId !== 'com.fcl.diskcollie'
  )
  const manageableApplications = inventoryApplications.filter(
    (application) => applicationScope(application.target) !== 'system'
  )
  const candidatePaths = new Set<string>()
  const candidates: ScanCandidate[] = []

  const inventory = inventoryApplications.map((application): InstalledApplication => {
    const id = randomUUID()
    const scope = applicationScope(application.target)
    const action: CandidateOperation | undefined = scope === 'system'
      ? undefined
      : {
          id: randomUUID(),
          kind: 'trash',
          label: translate(language, "runtime.uninstall.3eb038"),
          consequence: translate(language, "runtime.the_app_bundle_will_move_to_the_trash_its_docume.ddd53f"),
          reversible: true
        }
    if (action) actions.set(action.id, { kind: 'trash', target: application.target })
    revealTargets.set(id, application.target)
    const update = updates.get(application.target)
    return {
      id,
      name: application.name,
      version: application.version,
      bundleId: application.bundleId,
      location: displayPath(application.target),
      sizeBytes: application.sizeBytes,
      lastUsedAt: application.lastUsedAt && !Number.isNaN(application.lastUsedAt.getTime())
        ? application.lastUsedAt.toISOString()
        : null,
      scope,
      backgroundOnly: application.backgroundOnly,
      executable: application.executable,
      urlSchemes: application.urlSchemes,
      unused: isApplicationUnused(application.lastUsedAt),
      updateAvailable: Boolean(update),
      latestVersion: update?.latestVersion ?? null,
      updateSource: update?.source,
      updateMode: update?.mode,
      updateToken: update?.token,
      updateUrl: update?.downloadUrl,
      protectedReason: scope === 'system'
        ? translate(language, "runtime.macos_system_application.48e436")
        : undefined,
      action
    }
  })
  const inventoryByPath = new Map(
    inventory.map((application) => [application.location, application])
  )

  const byBundle = new Map<string, ApplicationMetadata[]>()
  for (const application of manageableApplications) {
    if (!application.bundleId) continue
    const group = byBundle.get(application.bundleId) ?? []
    group.push(application)
    byBundle.set(application.bundleId, group)
  }

  for (const group of byBundle.values()) {
    if (group.length < 2) continue
    const sorted = [...group].sort((a, b) =>
      a.version.localeCompare(b.version, undefined, { numeric: true })
    )
    const newest = sorted.at(-1)!
    for (const application of sorted.slice(0, -1)) {
      const inventoryApplication = inventoryByPath.get(displayPath(application.target))
      candidatePaths.add(application.target)
      candidates.push(
        registerCandidate(
          actions,
          {
            section: 'applications',
            name: application.name,
            subtitle: translate(language, "runtime.is_also_installed.585fae", { p0: application.version, p1: newest.version }),
            description: translate(language, "runtime.multiple_application_copies_share_the_same_bundl.c4291c"),
            sizeBytes: application.sizeBytes,
            ageDays: application.lastUsedAt ? ageInDays(application.lastUsedAt) : undefined,
            risk: 'review',
            confidence: 'strong',
            reasonCodes: ['duplicate-bundle-id', 'registered-local-operation'],
            estimateQuality: 'approximate',
            status: translate(language, "runtime.duplicate_version.c09657"),
            evidence: [
              translate(language, "runtime.older_copy.386df1", { p0: displayPath(application.target) }),
              translate(language, "runtime.suggested_copy_to_keep.f3c293", { p0: displayPath(newest.target) })
            ],
            action: inventoryApplication?.action
              ? { ...inventoryApplication.action, label: translate(language, "legacy.move_to_trash.488326") }
              : undefined
          },
          undefined,
          inventoryApplication?.action ? [{
            id: inventoryApplication.action.id,
            action: inventoryApplication.action,
            registeredAction: { kind: 'trash', target: application.target }
          }] : []
        )
      )
    }
  }

  for (const application of manageableApplications) {
    if (
      candidatePaths.has(application.target) ||
      !application.lastUsedAt ||
      !isApplicationUnused(application.lastUsedAt)
    ) {
      continue
    }
    const ageDays = ageInDays(application.lastUsedAt)
    const inventoryApplication = inventoryByPath.get(displayPath(application.target))
    candidates.push(
      registerCandidate(
        actions,
        {
          section: 'applications',
          name: application.name,
          subtitle: translate(language, "runtime.version.a9bf24", { p0: application.version }),
          description: translate(language, "runtime.spotlight_indicates_that_this_application_has_no.a452e7"),
          sizeBytes: application.sizeBytes,
          ageDays,
          risk: 'review',
          confidence: 'strong',
          reasonCodes: ['stale-last-used-date', 'registered-local-operation'],
          estimateQuality: 'approximate',
          status: translate(language, "runtime.not_used_for_3_months.a1c4e1"),
          evidence: [
            translate(language, "runtime.not_used_for_days.5c456a", { p0: ageDays }),
            translate(language, "runtime.location.66812f", { p0: displayPath(application.target) })
          ],
          action: inventoryApplication?.action
            ? { ...inventoryApplication.action, label: translate(language, "legacy.move_to_trash.488326") }
            : undefined
        },
        undefined,
        inventoryApplication?.action ? [{
          id: inventoryApplication.action.id,
          action: inventoryApplication.action,
          registeredAction: { kind: 'trash', target: application.target }
        }] : []
      )
    )
  }

  return {
    candidates: candidates.sort((a, b) => (b.sizeBytes ?? 0) - (a.sizeBytes ?? 0)),
    applications: inventory.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
  }
}

async function measureShell(shell: string, clean: boolean): Promise<number | null> {
  const args = shell.endsWith('zsh')
    ? clean
      ? ['-dfi', '-c', 'exit']
      : ['-i', '-c', 'exit']
    : clean
      ? ['--noprofile', '--norc', '-i', '-c', 'exit']
      : ['-i', '-c', 'exit']
  const samples: number[] = []

  for (let index = 0; index < 3; index += 1) {
    const started = performance.now()
    try {
      await run(shell, args, 10_000)
      samples.push(performance.now() - started)
    } catch {
      const duration = performance.now() - started
      if (duration < 9_900) samples.push(duration)
    }
  }

  if (!samples.length) return null
  samples.sort((a, b) => a - b)
  return Math.round(samples[Math.floor(samples.length / 2)])
}

async function readInteractivePath(shell: string): Promise<string[]> {
  try {
    const args = ['-i', '-c', 'printf "__DISKCOLLIE_PATH__%s\\n" "$PATH"']
    const { stdout } = await run(shell, args, 10_000)
    const value = stdout
      .split('\n')
      .find((line) => line.startsWith('__DISKCOLLIE_PATH__'))
      ?.slice('__DISKCOLLIE_PATH__'.length)
    if (value !== undefined) return value.split(':').filter(Boolean)
  } catch {
    // Fall back to the environment inherited by the app.
  }
  return (process.env.PATH ?? '').split(':').filter(Boolean)
}

interface ShellRule {
  code: TerminalFinding['code']
  pattern: RegExp
  title: { zh: string; en: string }
  detail: { zh: string; en: string }
  recommendation: { zh: string; en: string }
}

const shellRules: ShellRule[] = [
  {
    code: 'nvm_eager_load',
    pattern: /\b(nvm\.sh|nvm use|NVM_DIR)\b/,
    title: { zh: 'NVM 在启动阶段加载', en: 'NVM loads during shell startup' },
    detail: { zh: 'NVM 的 shell 脚本会同步读取文件系统，常见于启动延迟。', en: 'The NVM shell script reads the file system synchronously and commonly adds startup delay.' },
    recommendation: { zh: '改为首次调用 node、npm 或 nvm 时再延迟加载。', en: 'Load NVM lazily when node, npm, or nvm is first used.' }
  },
  {
    code: 'pyenv_eager_init',
    pattern: /\bpyenv init\b/,
    title: { zh: 'pyenv 每次启动初始化', en: 'pyenv initializes on every startup' },
    detail: { zh: 'pyenv init 会创建补全和 shim 配置，可能增加交互 shell 的启动时间。', en: 'pyenv init configures completions and shims and may increase interactive shell startup time.' },
    recommendation: { zh: '只在交互 shell 中初始化，并检查是否重复调用。', en: 'Initialize it only in interactive shells and check for duplicate calls.' }
  },
  {
    code: 'conda_eager_init',
    pattern: /\b(conda initialize|conda\.sh)\b/,
    title: { zh: 'Conda 自动初始化', en: 'Conda initializes automatically' },
    detail: { zh: 'Conda 注入的启动片段通常较长，也可能执行外部命令。', en: 'The startup block injected by Conda is usually long and may run external commands.' },
    recommendation: { zh: '关闭 base 自动激活，或改为需要时手动初始化。', en: 'Disable automatic base activation or initialize Conda only when needed.' }
  },
  {
    code: 'ruby_manager_eager_init',
    pattern: /\b(rbenv init|rvm\/scripts\/rvm)\b/,
    title: { zh: 'Ruby 版本管理器初始化', en: 'Ruby version manager initializes at startup' },
    detail: { zh: 'Ruby 环境管理器会在每个新终端中执行初始化脚本。', en: 'The Ruby environment manager runs its initialization script in every new terminal.' },
    recommendation: { zh: '检查是否可以延迟加载，或删除不再使用的版本管理器。', en: 'Consider lazy loading or remove a version manager that is no longer used.' }
  },
  {
    code: 'compinit_detected',
    pattern: /\bcompinit\b/,
    title: { zh: 'Zsh 补全系统初始化', en: 'Zsh completion system initializes at startup' },
    detail: { zh: '未缓存或重复执行的 compinit 会明显拖慢终端启动。', en: 'Uncached or repeated compinit calls can noticeably slow terminal startup.' },
    recommendation: { zh: '复用 .zcompdump，并确保配置中只调用一次 compinit。', en: 'Reuse .zcompdump and ensure compinit is called only once.' }
  },
  {
    code: 'network_call_during_startup',
    pattern: /\b(curl|wget)\b[^\n]*https?:\/\//,
    title: { zh: '启动时访问网络', en: 'Network access during shell startup' },
    detail: { zh: '终端配置包含同步网络请求，网络波动会直接阻塞窗口打开。', en: 'The shell configuration contains a synchronous network request that can block terminal startup.' },
    recommendation: { zh: '把网络检查移到后台任务，避免在 shell 启动路径执行。', en: 'Move network checks to a background task outside the shell startup path.' }
  }
]

function shellFixCopy(
  code: TerminalFinding['code'],
  lineCount: number,
  language: AppLanguage
): { label: string; consequence: string } {
  if (code === 'compinit_detected') {
    return {
      label: translate(language, "runtime.remove_duplicate_initialization.a29c9a"),
      consequence: translate(language, "runtime.keep_the_first_compinit_call_and_comment_out_dup.b9bec8", { p0: lineCount })
    }
  }
  if (code === 'network_call_during_startup') {
    return {
      label: translate(language, "runtime.disable_startup_network_requests.81e5a8"),
      consequence: translate(language, "runtime.comment_out_synchronous_network_request_s_during.0bd854", { p0: lineCount })
    }
  }
  return {
    label: translate(language, "runtime.disable_automatic_initialization.604e26"),
    consequence: translate(language, "runtime.comment_out_automatic_initialization_line_s_the_.871fac", { p0: lineCount })
  }
}

export interface LiteralHomeExport {
  variable: string
  value: string
}

export function parseLiteralHomeExport(line: string): LiteralHomeExport | null {
  const match = line.match(
    /^\s*export\s+([A-Za-z_][A-Za-z0-9_]*_HOME)=(?:"([^"$`\\]*)"|'([^'\\]*)'|([^\s#"'$`\\]+))\s*(?:#.*)?$/
  )
  if (!match) return null
  const value = match[2] ?? match[3] ?? match[4] ?? ''
  if (!path.isAbsolute(value) || path.normalize(value) !== value) return null
  return { variable: match[1], value }
}

async function inspectShellFiles(
  language: AppLanguage,
  terminalFixes: Map<string, RegisteredTerminalFix>,
  shell: string
): Promise<{
  findings: TerminalFinding[]
  configFiles: TerminalConfigFile[]
}> {
  const files = ['.zshenv', '.zprofile', '.zshrc', '.zlogin']
  const findings: TerminalFinding[] = []
  const configFiles: TerminalConfigFile[] = []
  const fileHashes = new Map<string, string>()
  const fileContents = new Map<string, string>()

  for (const filename of files) {
    const target = path.join(HOME, filename)
    let content: string
    try {
      content = await fs.readFile(target, 'utf8')
    } catch {
      configFiles.push({
        logicalPath: `~/${filename}` as TerminalConfigFile['logicalPath'],
        exists: false
      })
      continue
    }

    const lines = content.split('\n')
    const sizeBytes = Buffer.byteLength(content)
    const contentHash = terminalContentHash(content)
    fileHashes.set(target, contentHash)
    fileContents.set(target, content)
    configFiles.push({
      logicalPath: `~/${filename}` as TerminalConfigFile['logicalPath'],
      exists: true,
      lineCount: lines.length,
      sizeBytes
    })
    if (lines.length > 350 || Buffer.byteLength(content) > 40 * 1024) {
      findings.push({
        id: randomUUID(),
        code: 'shell_file_large',
        title: translate(language, "runtime.is_a_large_configuration_file.b439e9", { p0: filename }),
        detail: translate(language, "runtime.it_contains_lines_large_startup_files_are_more_l.1787e9", { p0: lines.length }),
        severity: 'notice',
        source: displayPath(target),
        recommendation: translate(language, "runtime.split_the_configuration_by_purpose_and_remove_in.17005b"),
        attributes: { lineCount: lines.length, sizeBytes }
      })
    }

    for (let index = 0; index < lines.length; index += 1) {
      const exported = parseLiteralHomeExport(lines[index])
      if (!exported || await pathExists(exported.value)) continue
      const id = randomUUID()
      terminalFixes.set(id, {
        kind: 'comment-lines',
        target,
        expectedHash: contentHash,
        lineNumbers: [index]
      })
      const productName = exported.variable.replace(/_HOME$/, '').replace(/_/g, ' ')
      findings.push({
        id,
        code: 'stale_environment_path',
        title: translate(language, "runtime.points_to_a_missing_directory.065393", { p0: exported.variable }),
        detail: translate(language, "runtime.no_longer_exists_and_may_be_an_environment_varia.569eaf", { p0: exported.value, p1: productName }),
        severity: 'notice',
        source: `${displayPath(target)}:${index + 1}`,
        recommendation: translate(language, "runtime.disable_this_export_so_tools_no_longer_reference.20a63b", { p0: exported.variable }),
        attributes: {
          variable: exported.variable,
          path: exported.value,
          product: productName.toLocaleLowerCase()
        },
        fix: {
          id,
          label: translate(language, "runtime.clean_up_stale.956eaf", { p0: exported.variable }),
          consequence: translate(language, "runtime.comment_out_the_stale_environment_variable_in_th.f02502", { p0: displayPath(target), p1: exported.value })
        }
      })
    }

    for (const rule of shellRules) {
      const lineIndexes = lines.flatMap((line, index) => {
        const trimmed = line.trim()
        return trimmed && !trimmed.startsWith('#') && rule.pattern.test(trimmed) ? [index] : []
      })
      if (!lineIndexes.length) continue
      if (rule.code === 'compinit_detected' && lineIndexes.length < 2) continue
      const lineIndexesToFix = rule.code === 'compinit_detected'
        ? lineIndexes.slice(1)
        : lineIndexes
      const id = randomUUID()
      const fixCopy = lineIndexesToFix.length
        ? shellFixCopy(rule.code, lineIndexesToFix.length, language)
        : null
      if (fixCopy) {
        terminalFixes.set(id, {
          kind: 'comment-lines',
          target,
          expectedHash: contentHash,
          lineNumbers: lineIndexesToFix
        })
      }
      findings.push({
        id,
        code: rule.code,
        title: localizeText(language, rule.title.zh, rule.title.en),
        detail: localizeText(language, rule.detail.zh, rule.detail.en),
        severity: 'notice',
        source: `${displayPath(target)}:${lineIndexes[0] + 1}`,
        recommendation: localizeText(language, rule.recommendation.zh, rule.recommendation.en),
        attributes: { line: lineIndexes[0] + 1, matchCount: lineIndexes.length },
        fix: fixCopy ? { id, ...fixCopy } : undefined
      })
    }
  }

  const pathEntries = await readInteractivePath(shell)
  const missing = (
    await Promise.all(
      pathEntries.map(async (entry) => ({ entry, exists: await pathExists(entry) }))
    )
  ).filter(({ exists }) => !exists)
  const duplicateCount = pathEntries.length - new Set(pathEntries).size
  if (missing.length) {
    const id = randomUUID()
    const zshrcTarget = path.join(HOME, '.zshrc')
    const zshrcHash = fileHashes.get(zshrcTarget)
    const zshrcContent = fileContents.get(zshrcTarget)
    const fix = shell.endsWith('zsh') && zshrcHash && zshrcContent &&
      !zshrcContent.includes('# DiskCollie removes PATH entries that no longer exist.') && !zshrcContent.includes('# Memento removes PATH entries that no longer exist.')
      ? {
          id,
          label: translate(language, "runtime.remove_missing_path_entries.1551d0"),
          consequence: translate(language, "runtime.add_a_local_check_to_zshrc_that_ignores_missing_.f6307b", { p0: missing.length })
        }
      : undefined
    if (fix && zshrcHash) {
      terminalFixes.set(id, {
        kind: 'prune-path',
        target: zshrcTarget,
        expectedHash: zshrcHash
      })
    }
    findings.push({
      id,
      code: 'path_missing_entries',
      title: translate(language, "runtime.path_contains_missing_directories.31a651"),
      detail: translate(language, "runtime.directories_do_not_exist.155209", { p0: missing.length }),
      severity: 'notice',
      source: translate(language, "runtime.current_shell_environment.f43610"),
      recommendation: translate(language, "runtime.clean_up_path_construction_and_remove_directorie.c581f8"),
      attributes: { missingCount: missing.length },
      fix
    })
  }
  if (duplicateCount) {
    const id = randomUUID()
    const zshrcTarget = path.join(HOME, '.zshrc')
    const zshrcHash = fileHashes.get(zshrcTarget)
    const zshrcContent = fileContents.get(zshrcTarget)
    const fix = shell.endsWith('zsh') && zshrcHash && zshrcContent &&
      !zshrcContent.split('\n').some((line) => line.trim() === 'typeset -U path PATH')
      ? {
          id,
          label: translate(language, "runtime.deduplicate_path_automatically.ed9b46"),
          consequence: translate(language, "runtime.add_zsh_s_native_path_deduplication_setting_to_z.e085f2")
        }
      : undefined
    if (fix && zshrcHash) {
      terminalFixes.set(id, {
        kind: 'dedupe-path',
        target: zshrcTarget,
        expectedHash: zshrcHash
      })
    }
    findings.push({
      id,
      code: 'path_duplicate_entries',
      title: translate(language, "runtime.path_contains_duplicate_directories.e6da8e"),
      detail: translate(language, "runtime.directories_were_added_more_than_once.f0d3d7", { p0: duplicateCount }),
      severity: 'notice',
      source: translate(language, "runtime.current_shell_environment.f43610"),
      recommendation: translate(language, "runtime.review_path_construction_so_multiple_plug_ins_do.cbb3fc"),
      attributes: { duplicateCount },
      fix
    })
  }

  return { findings, configFiles }
}

async function scanTerminal(
  language: AppLanguage,
  terminalFixes: Map<string, RegisteredTerminalFix>
): Promise<ScanResult['terminal']> {
  const shell = process.env.SHELL || '/bin/zsh'
  const [baselineMs, startupMs, fileInspection] = await Promise.all([
    measureShell(shell, true),
    measureShell(shell, false),
    inspectShellFiles(language, terminalFixes, shell)
  ])
  const findings: TerminalFinding[] = []

  if (startupMs !== null) {
    const severity = startupMs > 700 ? 'slow' : startupMs > 300 ? 'notice' : 'good'
    findings.push({
      id: randomUUID(),
      code: severity === 'good' ? 'shell_startup_normal' : 'shell_startup_slow',
      title:
        severity === 'slow'
          ? translate(language, "runtime.interactive_shell_startup_is_slow.84bbce")
          : severity === 'notice'
            ? translate(language, "runtime.interactive_shell_startup_can_be_improved.86a06a")
            : translate(language, "runtime.interactive_shell_startup_is_normal.dcf144"),
      detail: translate(language, "runtime.the_median_of_three_measurements_is_ms_with_the_.ecd7d7", { p0: startupMs }),
      severity,
      durationMs: startupMs,
      source: shell,
      recommendation:
        severity === 'good' ? undefined : translate(language, "runtime.review_the_synchronous_initialization_findings_b.7d834b")
    })
  } else {
    findings.push({
      id: randomUUID(),
      code: 'shell_measurement_timeout',
      title: translate(language, "runtime.shell_timing_did_not_complete.0a6196"),
      detail: translate(language, "runtime.the_shell_did_not_exit_before_the_timeout_its_co.5958e6"),
      severity: 'slow',
      source: shell,
      recommendation: translate(language, "runtime.trace_an_interactive_shell_startup_and_inspect_t.aea3d8")
    })
  }

  if (baselineMs !== null && startupMs !== null) {
    const configCost = Math.max(0, startupMs - baselineMs)
    findings.push({
      id: randomUUID(),
      code: configCost > 150 ? 'shell_config_cost_high' : 'shell_config_cost_normal',
      title: translate(language, "runtime.additional_configuration_cost.f33707"),
      detail: translate(language, "runtime.the_clean_baseline_is_ms_user_configuration_adds.6cbdb0", { p0: baselineMs, p1: configCost }),
      severity: configCost > 400 ? 'slow' : configCost > 150 ? 'notice' : 'good',
      durationMs: configCost,
      source: translate(language, "runtime.startup_baseline_comparison.50f04e")
    })
  }

  return {
    shell,
    baselineMs,
    startupMs,
    sampleCount: 3,
    findings: [...findings, ...fileInspection.findings],
    configFiles: fileInspection.configFiles
  }
}

export async function runFullScan(
  onProgress: (progress: ScanProgress) => void,
  language: AppLanguage = 'zh-CN'
): Promise<ScanBundle> {
  const startedAt = new Date().toISOString()
  const scanStarted = performance.now()
  const actions = new Map<string, RegisteredAction>()
  const revealTargets = new Map<string, string>()
  const terminalFixes = new Map<string, RegisteredTerminalFix>()
  const warnings: string[] = []
  const diagnostics: ScanResult['diagnostics'] = []
  const timings: ScanResult['timings'] = []

  const addFailure = (
    section: ScanSection | 'system',
    code: ScanResult['diagnostics'][number]['code'],
    message: string
  ): void => {
    warnings.push(message)
    diagnostics.push({ section, code, severity: 'warning', message })
  }

  onProgress({ section: 'system', progress: 4, message: translate(language, "runtime.reading_system_status.334d1c") })
  const systemStarted = performance.now()
  const system = await scanSystem()
  timings.push({ section: 'system', durationMs: Math.round(performance.now() - systemStarted) })

  if (process.platform !== 'darwin') {
    const warning = translate(language, "runtime.maintenance_scanning_currently_supports_macos_on.a08409")
    diagnostics.push({
      section: 'system',
      code: 'scan.platform.unsupported',
      severity: 'warning',
      message: warning
    })
    timings.push({ section: 'total', durationMs: Math.round(performance.now() - scanStarted) })
    onProgress({ section: 'system', progress: 100, message: warning })
    return {
      actions,
      revealTargets,
      terminalFixes,
      result: {
        scanId: randomUUID(),
        startedAt,
        completedAt: new Date().toISOString(),
        system,
        candidates: [],
        applications: [],
        ignoredApplications: [],
        terminal: {
          shell: process.env.ComSpec || process.env.SHELL || 'unsupported',
          baselineMs: null,
          startupMs: null,
          sampleCount: 0,
          findings: [],
          configFiles: []
        },
        timings,
        diagnostics,
        warnings: [warning]
      }
    }
  }

  const scanSections: ScanSection[] = ['services', 'storage', 'applications', 'terminal']
  const completedSections: ScanSection[] = []
  onProgress({
    section: 'system',
    progress: 10,
    message: translate(language, "runtime.system_status_loaded_checking_four_modules_in_pa.2249ea"),
    activeSections: scanSections,
    completedSections
  })

  const reportSectionComplete = (section: ScanSection): void => {
    completedSections.push(section)
    const remaining = scanSections.filter((item) => !completedSections.includes(item))
    const labels: Record<ScanSection, [string, string]> = {
      services: ['后台服务', 'Background services'],
      storage: ['存储空间', 'Storage'],
      applications: ['应用清理', 'App cleanup'],
      terminal: ['终端诊断', 'Terminal diagnostics']
    }
    onProgress({
      section,
      progress: 10 + completedSections.length * 20,
      message: remaining.length
        ? translate(language, 'scan.sectionComplete', { section: localizeText(language, labels[section][0], labels[section][1]) })
        : translate(language, "runtime.all_four_modules_checked_preparing_the_results.6a8da5"),
      activeSections: remaining,
      completedSections: [...completedSections]
    })
  }

  const servicesStarted = performance.now()
  const servicesPromise = scanServices(actions, revealTargets, language)
    .catch((error: Error) => {
      addFailure('services', 'scan.services.failed', translate(language, "runtime.service_scan_did_not_complete.03c551", { p0: error.message }))
      return []
    })
    .finally(() => {
      timings.push({ section: 'services', durationMs: Math.round(performance.now() - servicesStarted) })
      reportSectionComplete('services')
    })

  const storageStarted = performance.now()
  const storageBasePromise = scanStorage(actions, revealTargets, language)
    .catch((error: Error) => {
      addFailure('storage', 'scan.storage.failed', translate(language, "runtime.storage_scan_did_not_complete.164471", { p0: error.message }))
      return []
    })

  const projectArtifactsPromise = scanProjectArtifacts(actions, revealTargets, language)
    .catch((error: Error) => {
      addFailure('storage', 'scan.storage.failed', translate(language, "runtime.project_artifact_scan_did_not_complete.55c55a", { p0: error.message }))
      return []
    })

  const applicationsStarted = performance.now()
  const applicationsPromise = scanApplications(actions, revealTargets, language)
    .catch((error: Error) => {
      addFailure('applications', 'scan.applications.failed', translate(language, "runtime.application_scan_did_not_complete.d21274", { p0: error.message }))
      return { candidates: [], applications: [] }
    })
    .finally(() => {
      timings.push({ section: 'applications', durationMs: Math.round(performance.now() - applicationsStarted) })
      reportSectionComplete('applications')
    })

  const storagePromise = Promise.all([storageBasePromise, applicationsPromise, projectArtifactsPromise])
    .then(async ([storage, applicationScan, projectArtifacts]) => {
      try {
        const hiddenHome = await scanHiddenHomeArtifacts(
          actions,
          revealTargets,
          applicationScan.applications,
          language
        )
        return [...storage, ...projectArtifacts, ...hiddenHome].sort(
          (left, right) => (right.sizeBytes ?? 0) - (left.sizeBytes ?? 0)
        )
      } catch (error) {
        addFailure('storage', 'scan.hidden-home.failed', translate(language, "runtime.hidden_home_item_scan_did_not_complete.246e25", { p0: (error as Error).message }))
        return storage
      }
    })
    .finally(() => {
      timings.push({ section: 'storage', durationMs: Math.round(performance.now() - storageStarted) })
      reportSectionComplete('storage')
    })

  const terminalStarted = performance.now()
  const terminalPromise = scanTerminal(language, terminalFixes)
    .catch((error: Error) => {
      addFailure('terminal', 'scan.terminal.failed', translate(language, "runtime.terminal_diagnostics_did_not_complete.293a2e", { p0: error.message }))
      return {
        shell: process.env.SHELL || '/bin/zsh',
        baselineMs: null,
        startupMs: null,
        sampleCount: 0,
        findings: [],
        configFiles: []
      }
    })
    .finally(() => {
      timings.push({ section: 'terminal', durationMs: Math.round(performance.now() - terminalStarted) })
      reportSectionComplete('terminal')
    })

  const [services, storage, applicationScan, terminal] = await Promise.all([
    servicesPromise,
    storagePromise,
    applicationsPromise,
    terminalPromise
  ])
  onProgress({
    section: 'system',
    progress: 96,
    message: translate(language, "runtime.preparing_recommendations_and_the_action_allowli.c45d06"),
    activeSections: [],
    completedSections: scanSections
  })

  const result: ScanResult = {
    scanId: randomUUID(),
    startedAt,
    completedAt: new Date().toISOString(),
    system,
    candidates: [...services, ...storage, ...applicationScan.candidates],
    applications: applicationScan.applications,
    ignoredApplications: [],
    terminal,
    timings: [
      ...timings.sort((left, right) => {
        const order = ['system', 'services', 'storage', 'applications', 'terminal']
        return order.indexOf(left.section) - order.indexOf(right.section)
      }),
      { section: 'total', durationMs: Math.round(performance.now() - scanStarted) }
    ],
    diagnostics,
    warnings
  }
  onProgress({
    section: 'system',
    progress: 100,
    message: translate(language, "runtime.scan_complete.cbb32d"),
    activeSections: [],
    completedSections: scanSections
  })
  return { result, actions, revealTargets, terminalFixes }
}
