import { preferredLocale } from '../shared/localization'
import {ActionExecution} from './action-execution'
import {protectIpc,protectSession,protectWindow,trustedRendererUrl} from './window-security'
import {registerBootstrapSettings} from './bootstrap-settings'
import {StartupService} from './startup-service'
import {normalizeScanExcludedDirectories,isScanPathExcluded} from '../shared/scan-exclusions'
import {migrateLegacyProfile} from './profile-migration'
import {readApplicationIcon,clearApplicationIconCache} from './application-icon'
import { applicationProcessBundle, terminateUserProcess } from './process-control'
import { translate, translate as processText } from '../shared/localization'
import { collectPortableOverview, terminatePortableProcess, stopPortableOverview } from './portable-overview'
import { StorageService } from './storage-service'
import { runPortableScan } from './portable-scan'
import {
  app,
  autoUpdater as nativeAppUpdater,
  BrowserWindow,
  clipboard,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  shell,
  session,
  safeStorage,
  Tray,
  type MenuItemConstructorOptions
} from 'electron'
import { autoUpdater, type ProgressInfo, type UpdateInfo } from 'electron-updater'
import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, lstatSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rename, rmdir, realpath, lstat } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import type {
  ActionResult,
  AppUpdateState,
  ApplicationUpdateResult,
  DiskUsageProgress,
  DiskUsageNode,
  ScanProgress,
  ScanResult,
  TerminalFixRunResult
} from '../shared/types'
import type {
  AddAgentPlanItemsInput,
  CcSwitchImportResult,
  DiscoverAgentModelsInput,
  ExecuteAgentPlanInput,
  LocalAiImportResult,
  SaveAgentProviderInput,
  StartAgentRunInput,
  AgentProcessContext
} from '../shared/agent-types'
import type {
  CreateMaintenanceOperationInput,
  MaintenanceOperationSource
} from '../shared/maintenance-types'
import {
  DEFAULT_APP_SETTINGS,
  type AppLanguage,
  type AppSettings,
  type AppTheme,
  type UpdateAppSettingsInput
} from '../shared/app-settings'
import { AgentStore } from './agent/agent-store'
import { findCcSwitchDatabase, readCcSwitchProviders } from './agent/cc-switch-import'
import { discoverUsableLocalAiProviders } from './agent/local-ai-config-import'
import { validateImportedProviderCandidates } from './agent/provider-import'
import type { LocalAgentRuntime } from './agent/local-agent-runtime'
import { selectExecutablePlanItems } from './agent/plan-validation'
import { discoverProviderModels } from './agent/provider-config'
import {
  applicationTrashDestination,
  isAllowedApplicationTrashTarget,
  isPermissionError,
  trashDestination
} from './application-trash'
import { runFullScan, type RegisteredAction } from './scanner'
import { appStoreUpdateUrl } from './app-store-updates'
import { installSparkleUpdate, runSparkleUpdater, sparkleUpdaterCommand } from './application-updater'
import { isSystemProcess, OverviewMonitor } from './overview-monitor'
import { inferFindingTrust } from '../shared/finding-trust'
import { applyScanWhitelist } from './scan-whitelist'
import { buildPrivilegedMoves, privilegedMoveArguments } from './privileged-cleanup'
import {
  isAllowedServiceCleanupTarget,
  isAllowedUserSelectedServiceDirectory
} from './service-cleanup'
import {
  deleteStorageTarget,
  deleteStorageTargets,
  isAllowedStorageCleanupTarget
} from './storage-cleanup'
import { validateHiddenHomeArtifactCleanupTarget } from './home-hidden-cleanup'
import { validateProjectArtifactCleanupTarget } from './project-artifacts'
import { brewCleanupVersionTargets, isSafeBrewVersion } from './brew-cleanup'
import { reconcileScanCapabilities } from './scan-capability-reconciliation'
import {
  diskUsageScanRoot,
  DiskUsageScanner,
  withoutDiskUsageTargets
} from './disk-usage-scanner'
import {
  createUpdateState,
  BackgroundUpdateCheck,
  AppUpdateReadyGate,
  checkAndDownloadAppUpdate,
  isMissingUpdateManifestError,
  reduceUpdateState
} from './update-checker'
import {
  applyTerminalFixGroup,
  restoreTerminalBackup,
  type RegisteredTerminalFix,
  type TerminalFixBackup
} from './terminal-fixes'
import { AppStorage } from './app-storage'
import { APP_CACHE_LIMIT_BYTES } from '../shared/app-storage'
import { observeWindowVisibility, shouldKeepWindowInTray } from './window-lifecycle'

const execFileAsync = promisify(execFile)
app.setName('DiskCollie')
app.setAppUserModelId('com.fcl.diskcollie')
const customProfile=app.commandLine.hasSwitch('user-data-dir')
if(!customProfile)app.setPath('userData',path.join(app.getPath('appData'),'DiskCollie'))
const primaryInstance=app.requestSingleInstanceLock()
if(!primaryInstance)app.quit()
app.commandLine.appendSwitch('disk-cache-size', String(APP_CACHE_LIMIT_BYTES))
const appStorage = new AppStorage(app.getPath('userData'), customProfile ? path.join(app.getPath('userData'), 'logs') : app.getPath('logs'))
let registeredActions = new Map<string, RegisteredAction>()
let storageService: StorageService
let registeredRevealTargets = new Map<string, string>()
let registeredTerminalFixes = new Map<string, RegisteredTerminalFix>()
let registeredApplicationIconTargets = new Map<string, string>()
let lastTerminalFixBackups = new Map<string, TerminalFixBackup>()
let scanInProgress = false
let currentScanResult: ScanResult | null = null
let diskUsageScanner: DiskUsageScanner | null = null
const overviewMonitor = new OverviewMonitor()
let registeredDiskUsageTargets = new Map<string, string>()
let registeredDiskUsageNodes = new Map<string, DiskUsageNode>()
let agentStore: AgentStore | null = null
let agentRuntime: LocalAgentRuntime | null = null
let agentRuntimePromise: Promise<LocalAgentRuntime> | null = null
function getAgentRuntime(): Promise<LocalAgentRuntime> {
  return agentRuntimePromise ??= import('./agent/local-agent-runtime').then(({ LocalAgentRuntime }) => {
    agentRuntime = new LocalAgentRuntime(agentStore!)
    return agentRuntime
  }).catch(error => { agentRuntimePromise = null; throw error })
}
let appSettings: AppSettings = { ...DEFAULT_APP_SETTINGS }
let mainWindow: BrowserWindow | null = null
const rendererEntry=path.join(__dirname,'../renderer/index.html')
const trustedRenderer=(url:string):boolean=>trustedRendererUrl(url,rendererEntry,app.isPackaged?undefined:process.env.ELECTRON_RENDERER_URL)
const maintenanceExecution=new ActionExecution()
protectIpc(ipcMain,()=>mainWindow,trustedRenderer)
registerBootstrapSettings(ipcMain,()=>mainWindow,trustedRenderer,()=>appSettings)
app.on('second-instance',()=>{if(mainWindow)showMainWindow()})
let tray: Tray | null = null
let isQuitting = false
let updateTimer: NodeJS.Timeout | null = null
let updateState: AppUpdateState | null = null
const updateReadyGate=new AppUpdateReadyGate(process.platform)
const backgroundUpdateCheck=new BackgroundUpdateCheck({
  state:()=>updateState??emptyUpdateState(),publish:nextUpdateState,error:updaterErrorMessage,
  download:()=>checkAndDownloadAppUpdate({currentVersion:app.getVersion(),updater:autoUpdater,onCurrent:version=>nextUpdateState({type:'not-available',version})})
})

function homebrewExecutable(): string | null {
  return ['/opt/homebrew/bin/brew', '/usr/local/bin/brew', '/home/linuxbrew/.linuxbrew/bin/brew']
    .find((candidate) => existsSync(candidate)) ?? null
}

function masExecutable(): string | null {
  return ['/opt/homebrew/bin/mas', '/usr/local/bin/mas', '/usr/bin/mas']
    .find((candidate) => existsSync(candidate)) ?? null
}

function applicationBundleFromProcessCommand(command: string): string | null {
  if (typeof command !== 'string' || command.length > 2_000) return null
  const match = command.match(/((?:\/|~\/)[^\n]*?\.app)(?:\/|$)/i)
  const ownBundle = path.resolve(app.getAppPath(), '../..')
  const candidate = match
    ? (match[1].startsWith('~/')
    ? path.join(os.homedir(), match[1].slice(2))
    : path.normalize(match[1]))
    : /^diskcollie(?: helper)?$/i.test(path.basename(command.trim()))
      ? ownBundle
      : null
  if (!candidate) return null
  if (!existsSync(candidate) || path.extname(candidate).toLowerCase() !== '.app') return null
  const allowedRoots = [
    '/Applications',
    path.join(os.homedir(), 'Applications'),
    '/System/Applications',
    '/System/Library/CoreServices'
  ]
  if (![...allowedRoots, ownBundle].some((root) => candidate === root || candidate.startsWith(`${root}${path.sep}`))) return null
  try {
    if (!lstatSync(candidate).isDirectory()) return null
  } catch {
    return null
  }
  return candidate
}

async function openActivityMonitorNetwork(): Promise<boolean> {
  await execFileAsync('/usr/bin/open', ['-a', 'Activity Monitor'], { timeout: 8_000 })
  const script = `
tell application "System Events"
  tell process "Activity Monitor"
    set selectedNetwork to false
    repeat 12 times
      try
        repeat with toolbarButton in (every button of toolbar 1 of window 1)
          set buttonDescription to description of toolbarButton
          if buttonDescription is "Network" or buttonDescription is "网络" or buttonDescription is "ネットワーク" then
            click toolbarButton
            set selectedNetwork to true
            exit repeat
          end if
        end repeat
      end try
      if selectedNetwork then exit repeat
      delay 0.25
    end repeat
  end tell
  if not selectedNetwork then error number -1712
end tell`
  try {
    await execFileAsync('/usr/bin/osascript', ['-e', script], { timeout: 5_000 })
    return true
  } catch {
    // Activity Monitor still opened; Accessibility permission can prevent tab selection.
    return false
  }
}

function appleScriptString(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
}

async function openSparkleUpdater(target: string): Promise<boolean> {
  const openError = await shell.openPath(target)
  if (openError) throw new Error(translate(appSettings.language, "runtime.could_not_open_the_application.76caa9", { p0: openError }))
  const processName = appleScriptString(path.basename(target, '.app'))
  const script = `
tell application "System Events"
  tell process "${processName}"
    set selectedUpdater to false
    repeat 16 times
      try
        repeat with menuBarItem in (every menu bar item of menu bar 1)
          repeat with menuItem in (every menu item of menu 1 of menuBarItem)
            set itemName to name of menuItem
            if itemName is "Check for Updates…" or itemName is "Check for Updates..." or itemName is "检查更新…" or itemName is "检查更新..." or itemName is "アップデートを確認…" or itemName is "アップデートを確認..." then
              click menuItem
              set selectedUpdater to true
              exit repeat
            end if
          end repeat
          if selectedUpdater then exit repeat
        end repeat
      end try
      if selectedUpdater then exit repeat
      delay 0.25
  end repeat
  end tell
  if not selectedUpdater then error number -1712
end tell`
  try {
    await execFileAsync('/usr/bin/osascript', ['-e', script], { timeout: 6_000 })
    return true
  } catch {
    // Opening the app is still a valid fallback for updaters that check on launch.
    return false
  }
}

function terminalFindingConfigTarget(source: string | undefined): string {
  const sourcePath = source?.match(/^(~\/[^:]+|\/[^:]+)(?::\d+)?$/)?.[1]
  const target = sourcePath?.startsWith('~/')
    ? path.join(os.homedir(), sourcePath.slice(2))
    : sourcePath
  const allowed = new Set(['.zshenv', '.zprofile', '.zshrc', '.zlogin'])
  if (target && path.dirname(target) === os.homedir() && allowed.has(path.basename(target)) && existsSync(target)) return target
  const fallback = path.join(os.homedir(), '.zshrc')
  return existsSync(fallback) ? fallback : os.homedir()
}

function validateOverviewProcessName(name: unknown): string {
  if (typeof name !== 'string' || !name.trim() || name.length > 256) {
    throw new Error(translate(appSettings.language, "runtime.the_process_name_is_invalid.136a42"))
  }
  return name.trim()
}

function validateOverviewProcessPid(pid: unknown): number {
  if (typeof pid !== 'number' || !Number.isSafeInteger(pid) || pid < 1 || pid > 9_999_999) {
    throw new Error(translate(appSettings.language, "runtime.the_process_pid_is_invalid.dd05cf"))
  }
  return pid
}

async function inspectOverviewProcess(pid: number): Promise<{ user: string; command: string }> {
  try {
    const { stdout } = await execFileAsync('/bin/ps', ['-p', String(pid), '-o', 'user=,comm='], {
      timeout: 3_000,
      maxBuffer: 64 * 1024,
      env: { ...process.env, LC_ALL: 'C' }
    })
    const fields = String(stdout).trim().split(/\s+/)
    const user = fields.shift() ?? ''
    const command = fields.join(' ')
    if (!user || !command) throw new Error('missing process details')
    return { user, command }
  } catch {
    throw new Error(translate(appSettings.language, "runtime.the_process_has_already_exited_refresh_the_list.69acf6"))
  }
}

async function terminateOverviewProcess(pidInput: unknown, forceInput: unknown): Promise<void> {
  const pid = validateOverviewProcessPid(pidInput)
  if (pid <= 1 || pid === process.pid) {
    throw new Error(translate(appSettings.language, "runtime.diskcollie_cannot_terminate_itself.e9c5ca"))
  }
  if (process.platform !== 'darwin') return terminatePortableProcess(pid, forceInput === true)
  try {
    await terminateUserProcess(pid,forceInput===true,{uid:process.getuid!(),ownPid:process.pid,ownBundle:applicationProcessBundle(app.getPath('exe'))})
  } catch(error) {
    const message=error instanceof Error?error.message:String(error)
    throw new Error(message.startsWith('process.control.')?processText(appSettings.language,message):message)
  }
}

function isAgentProcessContext(input: unknown): input is AgentProcessContext {
  if (!input || typeof input !== 'object') return false
  const value = input as Record<string, unknown>
  return Number.isSafeInteger(value.pid) && typeof value.name === 'string' &&
    typeof value.command === 'string' && Number.isFinite(value.cpuPercent) &&
    Number.isFinite(value.memoryPercent) && Number.isFinite(value.memoryBytes) &&
    typeof value.isSystem === 'boolean'
}

async function prepareOverviewProcessAgentActions(input: unknown): Promise<AgentProcessContext> {
  if (!isAgentProcessContext(input)) {
    throw new Error(translate(appSettings.language, "runtime.the_process_information_is_invalid_refresh_the_l.20dbd1"))
  }
  const pid = validateOverviewProcessPid(input.pid)
  if (pid <= 1 || pid === process.pid) {
    throw new Error(translate(appSettings.language, "runtime.diskcollie_cannot_operate_on_itself.afd1b0"))
  }
  const processInfo = await inspectOverviewProcess(pid)
  const currentUser = (() => {
    try {
      return os.userInfo().username
    } catch {
      return ''
    }
  })()
  if (!currentUser || processInfo.user !== currentUser || isSystemProcess(processInfo.user, processInfo.command)) {
    throw new Error(translate(appSettings.language, "runtime.system_and_other_users_processes_cannot_be_opera.e46871"))
  }
  const processContext: AgentProcessContext = {
    ...input,
    pid,
    name: path.basename(processInfo.command) || input.name,
    command: processInfo.command,
    isSystem: false
  }
  registeredActions.set(`overview-process-${pid}-quit`, {
    kind: 'terminate-process',
    pid,
    processName: processContext.name
  })
  registeredActions.set(`overview-process-${pid}-force`, {
    kind: 'terminate-process-force',
    pid,
    processName: processContext.name
  })
  return processContext
}

interface MaintenanceExecutionOptions {
  source: MaintenanceOperationSource
  title: string
  agentRunId?: string
}

function defaultMaintenanceOptions(source: MaintenanceOperationSource): MaintenanceExecutionOptions {
  return {
    source,
    title: source === 'terminal'
      ? translate(appSettings.language, "runtime.terminal_optimization.3745a7")
      : source === 'undo'
        ? translate(appSettings.language, "runtime.restore_terminal_configuration.719730")
        : translate(appSettings.language, "runtime.direct_maintenance.613579")
  }
}

function registeredActionRecoveryMode(action: RegisteredAction | undefined): 'none' | 'trash' {
  return action && (
    action.kind === 'trash' ||
    action.kind === 'trash-home-artifact' ||
    action.kind === 'trash-project-artifact' ||
    action.kind === 'trash-disk-usage' ||
    action.kind === 'trash-launch-agent-config' ||
    action.kind === 'trash-service-software' ||
    action.kind === 'trash-service-directory'
  ) ? 'trash' : 'none'
}

function describeRegisteredOperation(
  id: string,
  action: RegisteredAction | undefined
): CreateMaintenanceOperationInput {
  if (action?.kind === 'terminate-process' || action?.kind === 'terminate-process-force') {
    const force = action.kind === 'terminate-process-force'
    return {
      operationId: id,
      kind: action.kind,
      title: `${action.processName} · ${force ? translate(appSettings.language, "runtime.force_quit_process.32c0a2") : translate(appSettings.language, "legacy.quit_process.3b2954")}`,
      reversible: false,
      estimatedBytes: null,
      recoveryMode: 'none'
    }
  }
  for (const candidate of currentScanResult?.candidates ?? []) {
    const operation = candidate.operations?.find((item) => item.id === id) ??
      (candidate.action && candidate.id === id ? { id, ...candidate.action } : null)
    if (operation) {
      return {
        operationId: id,
        kind: operation.kind,
        title: `${candidate.name} · ${operation.label}`,
        reversible: operation.reversible,
        estimatedBytes: operation.estimatedBytes ?? candidate.sizeBytes ?? null,
        recoveryMode: registeredActionRecoveryMode(action)
      }
    }
  }
  for (const application of currentScanResult?.applications ?? []) {
    if (application.action?.id !== id) continue
    return {
      operationId: id,
      kind: application.action.kind,
      title: `${application.name} · ${application.action.label}`,
      reversible: application.action.reversible,
      estimatedBytes: application.action.estimatedBytes ?? application.sizeBytes,
      recoveryMode: registeredActionRecoveryMode(action)
    }
  }
  return {
    operationId: id,
    kind: action?.kind ?? 'expired-operation',
    title: translate(appSettings.language, "runtime.expired_maintenance_operation.bcfd0a"),
    reversible: registeredActionRecoveryMode(action) === 'trash',
    estimatedBytes: null,
    recoveryMode: registeredActionRecoveryMode(action)
  }
}

function mainDisplayPath(target: string): string {
  const home = os.homedir()
  return target.startsWith(home) ? `~${target.slice(home.length)}` : target
}

function indexDiskUsageNodes(root: DiskUsageNode): Map<string, DiskUsageNode> {
  const nodes = new Map<string, DiskUsageNode>()
  const visit = (node: DiskUsageNode): void => {
    nodes.set(node.id, node)
    node.children.forEach(visit)
  }
  visit(root)
  return nodes
}

function discardDiskUsageTarget(target: string): void {
  registeredDiskUsageTargets = withoutDiskUsageTargets(registeredDiskUsageTargets, target)
  registeredDiskUsageNodes = new Map([...registeredDiskUsageNodes].filter(([id]) => (
    registeredDiskUsageTargets.has(id)
  )))
}

async function prepareDiskUsageAgentFocus(nodeId: string): Promise<string> {
  if (!currentScanResult || typeof nodeId !== 'string' || nodeId.length > 100) {
    throw new Error(translate(appSettings.language, "runtime.the_disk_item_is_invalid_scan_again.e925ca"))
  }
  const node = registeredDiskUsageNodes.get(nodeId)
  const target = registeredDiskUsageTargets.get(nodeId)
  if (!node || !target || node.kind !== 'directory' || !existsSync(target)) {
    throw new Error(translate(appSettings.language, "runtime.the_disk_directory_no_longer_exists_scan_again.0d8184"))
  }
  const stats = lstatSync(target)
  if (stats.isSymbolicLink() || !stats.isDirectory()) {
    throw new Error(translate(appSettings.language, "runtime.the_selected_item_is_not_an_analyzable_directory.df45cd"))
  }

  const candidateId = randomUUID()
  // Legacy exploration only supplies context; deletion requires the current storage review.
  const action = undefined

  const candidate: ScanResult['candidates'][number] = {
    id: candidateId,
    section: 'storage',
    name: node.name,
    subtitle: translate(appSettings.language, "runtime.directory_selected_in_disk_browser.fc54c2"),
    description: translate(appSettings.language, "runtime.this_directory_was_selected_in_disk_browser_ai_w.65e466"),
    sizeBytes: node.sizeBytes,
    ageDays: Math.max(0, Math.floor((Date.now() - stats.mtimeMs) / 86_400_000)),
    risk: action ? 'review' : 'protected',
    status: action
      ? translate(appSettings.language, "runtime.awaiting_ai_assessment.393184")
      : translate(appSettings.language, "runtime.protected_analysis_only.7e5752"),
    location: mainDisplayPath(target),
    evidence: [
      translate(appSettings.language, "runtime.scanned_location.c02d15", { p0: mainDisplayPath(target) }),
      translate(appSettings.language, "runtime.scanned_size_bytes.995278", { p0: node.sizeBytes.toLocaleString() }),
      translate(appSettings.language, "runtime.only_shallow_directory_entries_are_inspected_fil.0b7083")
    ],
    ...inferFindingTrust({
      section: 'storage',
      risk: action ? 'review' : 'protected',
      sizeBytes: node.sizeBytes,
      action
    }),
    action
  }
  registeredRevealTargets.set(candidateId, target)
  currentScanResult = {
    ...currentScanResult,
    candidates: [...currentScanResult.candidates, candidate]
  }
  return candidateId
}

async function importCcSwitchProviders(): Promise<CcSwitchImportResult> {
  const databasePath = findCcSwitchDatabase(app.getPath('home'), app.getPath('appData'))
  if (!databasePath) {
    return { databaseFound: false, detected: 0, imported: 0, rejected: 0, removed: 0 }
  }
  const candidates = readCcSwitchProviders(databasePath)
  const validated = await validateImportedProviderCandidates(candidates)
  const synchronized = agentStore!.syncCcSwitchImportedProviders(validated.candidates)
  return {
    databaseFound: true,
    detected: candidates.length,
    rejected: validated.rejected,
    ...synchronized
  }
}

async function offerCcSwitchImportOnce(): Promise<void> {
  if (process.env.DISKCOLLIE_TEST_RUN === '1') return
  if (agentStore!.hasCompletedCcSwitchImportPrompt()) return
  // Older builds already imported CC Switch rows without a prompt. Treat
  // those existing rows as an earlier consent so upgrading does not ask again.
  if (agentStore!.listProviders().some((provider) => provider.id.startsWith('cc-switch-'))) {
    agentStore!.markCcSwitchImportPromptCompleted()
    return
  }
  const databasePath = findCcSwitchDatabase(app.getPath('home'), app.getPath('appData'))
  if (!databasePath) return
  const candidates = readCcSwitchProviders(databasePath)
  if (!candidates.length) return

  // Mark the prompt before importing so a rejected or failed import is still
  // a one-time question. The Settings action remains available for an
  // explicit retry and is never used as a background synchronisation hook.
  agentStore!.markCcSwitchImportPromptCompleted()
  const language = agentStore!.getAppSettings().language
  const response = await dialog.showMessageBox({
    type: 'question',
    title: translate(appSettings.language, "runtime.cc_switch_configuration_found.c1415b"),
    message: translate(language, 'runtime.importFound', { count: candidates.length }),
    detail: translate(appSettings.language, "runtime.diskcollie_saves_an_independent_copy_later_edits.bdbc4a"),
    buttons: [
      translate(appSettings.language, "runtime.import_configuration.1381b4"),
      translate(appSettings.language, "runtime.not_now.45d80f")
    ],
    defaultId: 0,
    cancelId: 1,
    noLink: true
  })
  if (response.response === 0) {
    await importCcSwitchProviders()
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('diskcollie:agent-providers-changed')
    }
  }
}

async function importLocalAiConfigurations(): Promise<LocalAiImportResult> {
  const discovery = await discoverUsableLocalAiProviders(app.getPath('home'), process.env, appSettings.language)
  const synchronized = agentStore!.syncLocalImportedProviders(discovery.candidates)
  return {
    sourcesFound: discovery.sourcesFound,
    detected: discovery.detected,
    rejected: discovery.rejected,
    ...synchronized
  }
}

function emptyUpdateState(): AppUpdateState {
  return createUpdateState(app.getVersion(), process.windowsStore === true)
}

function updaterSupported(): boolean {
  if (!app.isPackaged || process.windowsStore) return false
  if (process.platform === 'darwin' || process.platform === 'win32') return true
  return process.platform === 'linux' && Boolean(process.env.APPIMAGE)
}

function publishUpdateState(state: AppUpdateState): AppUpdateState {
  updateState = state
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('diskcollie:update-state', state)
  }
  return state
}

function nextUpdateState(event: Parameters<typeof reduceUpdateState>[1]): AppUpdateState {
  return publishUpdateState(reduceUpdateState(updateState ?? emptyUpdateState(), event))
}

function updaterErrorMessage(error: unknown): string {
  if (isMissingUpdateManifestError(error)) {
    return translate(appSettings.language, "runtime.the_update_files_for_the_new_version_are_not_rea.f7e0b2")
  }
  return translate(appSettings.language, "runtime.there_was_a_problem_checking_or_downloading_the_.71a818")
}

function configureAppUpdater(): void {
  if (!updaterSupported()) {
    nextUpdateState({ type: 'unsupported' })
    return
  }

  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = true
  autoUpdater.allowPrerelease = false
  autoUpdater.on('checking-for-update', () => nextUpdateState({ type: 'checking' }))
  autoUpdater.on('update-available', (info: UpdateInfo) => {
    nextUpdateState({ type: 'available', version: info.version })
  })
  autoUpdater.on('update-not-available', (info: UpdateInfo) => {
    nextUpdateState({ type: 'not-available', version: info.version })
  })
  autoUpdater.on('download-progress', (progress: ProgressInfo) => {
    nextUpdateState({ type: 'progress', percent: progress.percent })
  })
  autoUpdater.on('update-downloaded', (info: UpdateInfo) => {
    nextUpdateState(updateReadyGate.downloaded(info.version))
  })
  if(process.platform==='darwin')nativeAppUpdater.on('update-downloaded',()=>{
    const event=updateReadyGate.nativeDownloaded()
    if(event)nextUpdateState(event)
  })
  autoUpdater.on('error', (error: Error) => {
    updateReadyGate.reset()
    if(!backgroundUpdateCheck.running)nextUpdateState({ type: 'error', message: updaterErrorMessage(error) })
  })
}

function checkForAppUpdate(): AppUpdateState {
  if (!updaterSupported()) return nextUpdateState({ type: 'unsupported' })
  return backgroundUpdateCheck.start()
}

function installAppUpdate(): void {
  if (process.windowsStore) throw new Error(translate(appSettings.language, 'settings.updateStoreManaged'))
  if (updateState?.phase !== 'downloaded') {
    throw new Error(translate(appSettings.language, "runtime.the_update_has_not_finished_downloading.6ad612"))
  }
  // quitAndInstall closes the BrowserWindow before the app's before-quit event.
  // Mark the quit first so the close-to-tray handler cannot hide the window and
  // prevent Squirrel.Mac from completing the installation.
  isQuitting = true
  nextUpdateState({ type: 'installing' })
  setImmediate(() => {
    try {
      autoUpdater.quitAndInstall(true, true)
    } catch (error) {
      isQuitting = false
      nextUpdateState({ type: 'error', message: updaterErrorMessage(error) })
    }
  })
}


function themeBackground(theme: AppTheme): string {
  const backgrounds: Record<AppTheme, string> = {
    porcelain: '#f4f2ed',
    graphite: '#101318',
    tiffany: '#e7f3f1',
    klein: '#eef1f8',
    burgundy: '#f2e9ed',
    mars: '#e7efeb',
    prussian: '#071e2a',
    midnight: '#171918'
  }
  return backgrounds[theme]
}

const PRIVILEGED_STAGE_SCRIPT = `
on appendCommand(currentCommand, nextCommand)
  if currentCommand is "" then return nextCommand
  return currentCommand & " && " & nextCommand
end appendCommand

on run argv
  set guiDomain to item 1 of argv
  set serviceCount to (item 2 of argv) as integer
  set argumentIndex to 3
  set shellCommand to ""

  if serviceCount > 0 then
    repeat with serviceIndex from 1 to serviceCount
      set serviceTarget to item argumentIndex of argv
      set launchCommand to "(/bin/launchctl bootout " & quoted form of guiDomain & " " & quoted form of serviceTarget & " >/dev/null 2>&1 || true)"
      set shellCommand to my appendCommand(shellCommand, launchCommand)
      set argumentIndex to argumentIndex + 1
    end repeat
  end if

  repeat while argumentIndex <= count argv
    set sourcePath to item argumentIndex of argv
    set destinationPath to item (argumentIndex + 1) of argv
    set moveCommand to "/bin/test -e " & quoted form of sourcePath & " && /bin/test ! -e " & quoted form of destinationPath & " && /bin/mv " & quoted form of sourcePath & " " & quoted form of destinationPath & " && /bin/test ! -e " & quoted form of sourcePath
    set shellCommand to my appendCommand(shellCommand, moveCommand)
    set argumentIndex to argumentIndex + 2
  end repeat

  do shell script shellCommand with administrator privileges
end run
`

function commandErrorDetail(error: unknown): string | null {
  if (!error || typeof error !== 'object') return null
  const stderr = 'stderr' in error && typeof error.stderr === 'string' ? error.stderr.trim() : ''
  const message = error instanceof Error ? error.message.trim() : ''
  const detail = stderr || message
  if (!detail) return null
  return detail.split(/\r?\n/).find((line) => line.trim())?.trim().slice(0, 300) ?? null
}

async function trashServiceSoftwareWithAdmin(
  uid: number,
  serviceTargets: string[],
  targets: string[]
): Promise<void> {
  const cleanupRoot = path.join(app.getPath('userData'), 'Privileged Cleanup')
  await mkdir(cleanupRoot, { recursive: true, mode: 0o700 })
  const stagingDirectory = await mkdtemp(path.join(cleanupRoot, 'pending-'))
  const moves = buildPrivilegedMoves(stagingDirectory, targets)
  const argumentsList = privilegedMoveArguments(uid, serviceTargets, moves)
  let adminError: unknown = null

  try {
    await execFileAsync(
      '/usr/bin/osascript',
      ['-e', PRIVILEGED_STAGE_SCRIPT, '--', ...argumentsList],
      { timeout: 120_000, maxBuffer: 1024 * 1024 }
    )
  } catch (error) {
    adminError = error
  }

  const remainingTargets = moves.filter(({ source }) => existsSync(source))
  if (remainingTargets.length > 0) {
    await rmdir(stagingDirectory).catch(() => undefined)
    const detail = commandErrorDetail(adminError)
    throw new Error(
      translate(appSettings.language, 'runtime.moveTargetsFailed', { count: remainingTargets.length, detail: detail ? translate(appSettings.language, 'runtime.errorDetail', { detail }) : translate(appSettings.language, 'runtime.retrySuffix') })
    )
  }

  const missingStagedTargets = moves.filter(({ destination }) => !existsSync(destination))
  if (missingStagedTargets.length > 0) {
    throw new Error(
      translate(appSettings.language, "runtime.the_startup_item_left_its_original_location_but_.6d246d", { p0: missingStagedTargets.length })
    )
  }

  for (const { destination } of moves) {
    try {
      await shell.trashItem(destination)
    } catch {
      throw new Error(
        translate(appSettings.language, "runtime.the_startup_item_was_removed_but_could_not_be_mo.3c7a96", { p0: stagingDirectory })
      )
    }
  }
  await rmdir(stagingDirectory).catch(() => undefined)
}

async function moveApplicationToTrashWithAdmin(
  source: string,
  destination: string
): Promise<void> {
  const uid = process.getuid?.()
  if (uid === undefined) throw new Error(translate(appSettings.language, "runtime.the_current_user_could_not_be_determined.8737d3"))
  try {
    await execFileAsync(
      '/usr/bin/osascript',
      [
        '-e',
        PRIVILEGED_STAGE_SCRIPT,
        '--',
        ...privilegedMoveArguments(uid, [], [{ source, destination }])
      ],
      { timeout: 120_000, maxBuffer: 1024 * 1024 }
    )
  } catch (error) {
    const detail = commandErrorDetail(error)
    throw new Error(translate(appSettings.language, 'runtime.macTrashFailed', { detail: detail ? translate(appSettings.language, 'runtime.errorDetail', { detail }) : translate(appSettings.language, 'runtime.retrySuffix') }))
  }
}

async function trashApplication(target: string): Promise<void> {
  const home = os.homedir()
  if (
    !isAllowedApplicationTrashTarget(target, home) ||
    !existsSync(target) ||
    !lstatSync(target).isDirectory()
  ) {
    throw new Error(translate(appSettings.language, "runtime.the_application_target_did_not_pass_local_safety.1b666b"))
  }

  try {
    await shell.trashItem(target)
  } catch {
    // Some valid apps trigger unrelated macOS privacy errors in Electron's Trash API.
  }
  if (!existsSync(target)) return

  const trashDirectory = path.join(home, '.Trash')
  if (!existsSync(trashDirectory) || !lstatSync(trashDirectory).isDirectory()) {
    throw new Error(translate(appSettings.language, "runtime.the_current_user_trash_is_unavailable.ede85a"))
  }
  const destination = applicationTrashDestination(target, trashDirectory)
  try {
    await rename(target, destination)
  } catch (error) {
    if (!isPermissionError(error)) {
      const detail = commandErrorDetail(error)
      throw new Error(translate(appSettings.language, 'runtime.appTrashFailed', { detail: detail ? translate(appSettings.language, 'runtime.errorDetail', { detail }) : '' }))
    }
    await moveApplicationToTrashWithAdmin(target, destination)
  }
  if (existsSync(target) || !existsSync(destination)) {
    throw new Error(translate(appSettings.language, "runtime.the_application_is_still_in_its_original_locatio.1ee7aa"))
  }
}

function trayCopy(language: AppLanguage): { open: string; quit: string; tooltip: string } {
  return { open: translate(language, "runtime.open_diskcollie.ff2bcb"), quit: translate(language, "runtime.quit_diskcollie.fc3d22"), tooltip: translate(language, "runtime.diskcollie_is_running.6f58ab") }
}

function showMainWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow()
    return
  }
  void app.dock?.show()
  mainWindow.show()
  mainWindow.focus()
}

function refreshTray(): boolean {
  if (!appSettings.closeToTray) {
    tray?.destroy()
    tray = null
    void app.dock?.show()
    return false
  }

  const copy = trayCopy(appSettings.language)
  if (!tray) {
    const iconFilename = 'icon.png'
    const iconPath = app.isPackaged
      ? path.join(process.resourcesPath, iconFilename)
      : path.join(process.cwd(), 'build', iconFilename)
    const sourceImage = nativeImage.createFromPath(iconPath)
    if (sourceImage.isEmpty()) {
      console.error(`DiskCollie tray icon is missing: ${iconPath}`)
      return false
    }
    tray = new Tray(sourceImage.resize({ width: 18, height: 18 }))
    tray.on('click', showMainWindow)
  }
  const template: MenuItemConstructorOptions[] = [
    { label: copy.open, click: showMainWindow },
    { type: 'separator' },
    {
      label: copy.quit,
      click: () => {
        isQuitting = true
        app.quit()
      }
    }
  ]
  tray.setToolTip(copy.tooltip)
  tray.setContextMenu(Menu.buildFromTemplate(template))
  return true
}

function applyWindowSettings(): void {
  // Packaged startup tasks are owned by Windows; registry paths become stale after Store updates.
  if (app.isPackaged && !process.windowsStore) {
    app.setLoginItemSettings({ openAtLogin: appSettings.launchAtLogin })
  }
  mainWindow?.setBackgroundColor(themeBackground(appSettings.theme))
  refreshTray()
}

function createWindow(): void {
  const window = new BrowserWindow({
    width: 1440,
    height: 840,
    minWidth: 1080,
    minHeight: 680,
    show: false,
    title: `DiskCollie ${app.getVersion()}`,
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 18, y: 17 },
    backgroundColor: themeBackground(appSettings.theme),
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      additionalArguments: [`--diskcollie-theme=${appSettings.theme}`, `--diskcollie-language=${appSettings.language}`],
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })
  protectWindow(window,trustedRenderer)
  mainWindow = window
  const stopVisibility = observeWindowVisibility(window, visible => {
    if (!window.webContents.isDestroyed()) window.webContents.send('diskcollie:window:visibility', visible)
  })

  window.once('ready-to-show', () => window.show())
  window.on('close', (event) => {
    if (shouldKeepWindowInTray(isQuitting, appSettings.closeToTray) && refreshTray()) {
      event.preventDefault()
      window.hide()
      void app.dock?.hide()
    }
  })
  window.on('closed', () => {
    stopVisibility()
    if (mainWindow === window) mainWindow = null
  })

  if (!app.isPackaged && process.env['ELECTRON_RENDERER_URL']) {
    void window.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void window.loadFile(path.join(__dirname, '../renderer/index.html'))
  }
}

async function executeRegisteredAction(action: RegisteredAction): Promise<void> {
  if (action.kind === 'terminate-process' || action.kind === 'terminate-process-force') {
    await terminateOverviewProcess(action.pid, action.kind === 'terminate-process-force')
    return
  }

  if (action.kind === 'delete-storage') {
    if (action.storageRuleId) {
      const result = await storageService.clean([action.storageRuleId])
      if (result.failures) throw new Error('The registered cleanup target could not be removed')
      return
    }
    if (!isAllowedStorageCleanupTarget(action.target, os.homedir())) {
      throw new Error(translate(appSettings.language, "runtime.the_storage_target_did_not_pass_local_validation.9c31f1"))
    }
    if (!existsSync(action.target)) {
      throw new Error(translate(appSettings.language, "runtime.the_cache_no_longer_exists_scan_again.3e6f5a"))
    }
    await deleteStorageTarget(action.target)
    return
  }

  if (action.kind === 'delete-storage-group') {
    if (
      !action.targets.length ||
      !action.targets.includes(action.target) ||
      action.targets.some((target) => !isAllowedStorageCleanupTarget(target, os.homedir()))
    ) {
      throw new Error(translate(appSettings.language, "runtime.a_storage_target_did_not_pass_local_validation_s.e315a6"))
    }
    await deleteStorageTargets(action.targets)
    return
  }

  if (action.kind === 'trash-home-artifact') {
    const target = await validateHiddenHomeArtifactCleanupTarget(
      action.target,
      action.expectedModifiedAtMs,
      action.expectedKind
    )
    await shell.trashItem(target)
    if (existsSync(target)) {
      throw new Error(translate(appSettings.language, "runtime.the_hidden_item_is_still_in_its_original_locatio.821c3f"))
    }
    return
  }

  if (action.kind === 'trash-project-artifact') {
    const target = await validateProjectArtifactCleanupTarget(
      action.target,
      action.projectRoot,
      action.expectedModifiedAtMs,
      action.expectedKind
    )
    await shell.trashItem(target)
    if (existsSync(target)) {
      throw new Error(translate(appSettings.language, "runtime.the_project_artifact_is_still_in_its_original_lo.6d9514"))
    }
    return
  }

  if (action.kind === 'trash-disk-usage') throw new Error(translate(appSettings.language, "runtime.review_and_remove_this_item_in_space_explorer.7de922"))

  if (action.kind === 'trash') {
    if (!existsSync(action.target)) throw new Error(translate(appSettings.language, "runtime.the_item_no_longer_exists_it_may_have_been_moved.a6f593"))
    await trashApplication(action.target)
    return
  }

  if (action.kind === 'stop-brew-service') {
    const brew = existsSync('/opt/homebrew/bin/brew')
      ? '/opt/homebrew/bin/brew'
      : '/usr/local/bin/brew'
    await execFileAsync(brew, ['services', 'stop', action.target], { timeout: 30_000 })
    return
  }

  if (action.kind === 'stop-launch-agent') {
    const uid = process.getuid?.()
    if (uid === undefined) throw new Error(translate(appSettings.language, "runtime.the_current_user_could_not_be_determined.8737d3"))
    await execFileAsync('/bin/launchctl', ['bootout', `gui/${uid}`, action.target], {
      timeout: 15_000
    })
    return
  }

  if (
    action.kind === 'trash-launch-agent-config' ||
    action.kind === 'trash-service-software' ||
    action.kind === 'trash-service-directory'
  ) {
    const uid = process.getuid?.()
    if (uid === undefined) throw new Error(translate(appSettings.language, "runtime.the_current_user_could_not_be_determined.8737d3"))
    const validTargets = action.kind === 'trash-service-directory'
      ? action.targets.includes(action.directoryTarget) &&
        isAllowedUserSelectedServiceDirectory(action.directoryTarget, os.homedir()) &&
        existsSync(action.directoryTarget) &&
        lstatSync(action.directoryTarget).isDirectory() &&
        action.targets.every((target) =>
          target === action.directoryTarget ||
          isAllowedServiceCleanupTarget(target, os.homedir())
        )
      : action.targets.every((target) =>
          isAllowedServiceCleanupTarget(target, os.homedir())
        )
    if (
      !action.targets.length ||
      !action.targets.includes(action.target) ||
      action.serviceTargets.some((target) => !action.targets.includes(target)) ||
      !validTargets
    ) {
      throw new Error(translate(appSettings.language, "runtime.the_cleanup_target_did_not_pass_local_safety_che.216d67"))
    }

    if (action.targets.some((target) => !existsSync(target))) {
      throw new Error(translate(appSettings.language, "runtime.the_cleanup_target_changed_after_the_scan_scan_a.781143"))
    }

    if (action.requiresAdmin) {
      await trashServiceSoftwareWithAdmin(uid, action.serviceTargets, action.targets)
      return
    }

    for (const serviceTarget of action.serviceTargets) {
      await execFileAsync('/bin/launchctl', ['bootout', `gui/${uid}`, serviceTarget], {
        timeout: 15_000
      })
    }

    for (const target of action.targets) {
      await shell.trashItem(target)
      if (existsSync(target)) {
        throw new Error(translate(appSettings.language, "runtime.a_cleanup_target_is_still_in_its_original_locati.a2feb6"))
      }
    }
    return
  }

  if (action.kind === 'brew-cleanup') {
    const brew = existsSync('/opt/homebrew/bin/brew')
      ? '/opt/homebrew/bin/brew'
      : '/usr/local/bin/brew'
    if (
      !action.removableVersions.length ||
      action.removableVersions.some((version) => !isSafeBrewVersion(version))
    ) {
      throw new Error(translate(appSettings.language, "runtime.the_homebrew_cleanup_target_is_invalid_scan_agai.81cf1f"))
    }

    const commandOptions = {
      timeout: 60_000,
      env: { ...process.env, LC_ALL: 'C', HOMEBREW_NO_AUTO_UPDATE: '1' }
    }
    const { stdout: cellarOutput } = await execFileAsync(
      brew,
      ['--cellar', action.target],
      commandOptions
    )
    const currentFormulaRoot = String(cellarOutput).trim()
    if (path.resolve(currentFormulaRoot) !== path.resolve(action.formulaRoot)) {
      throw new Error(translate(appSettings.language, "runtime.the_homebrew_directory_changed_after_the_scan_sc.312662"))
    }

    const { stdout, stderr } = await execFileAsync(
      brew,
      ['cleanup', '--dry-run', action.target],
      commandOptions
    )
    const stillRemovable = new Set(
      brewCleanupVersionTargets(
        `${String(stdout)}\n${String(stderr)}`,
        action.formulaRoot,
        action.removableVersions
      )
    )
    if (action.removableVersions.some((version) => !stillRemovable.has(version))) {
      throw new Error(translate(appSettings.language, "runtime.homebrew_cleanup_candidates_changed_after_the_sc.39246c"))
    }

    await execFileAsync(brew, ['cleanup', action.target], commandOptions)
    const remaining = action.removableVersions.filter((version) =>
      existsSync(path.join(action.formulaRoot, version))
    )
    if (remaining.length) {
      throw new Error(translate(appSettings.language, "runtime.homebrew_did_not_remove_this_action_was_not_mark.20c7e5", { p0: remaining.join(', ') }))
    }
    return
  }
}

function updateRegisteredActionsAfterExecution(action: RegisteredAction): void {
  if (action.kind === 'stop-launch-agent') {
    for (const registered of registeredActions.values()) {
      if ('serviceTargets' in registered) {
        registered.serviceTargets = registered.serviceTargets.filter(
          (target) => target !== action.target
        )
      }
    }
    return
  }

  if (action.kind !== 'trash-launch-agent-config') return
  const removedTargets = new Set(action.targets)
  for (const [id, registered] of registeredActions) {
    if (!('serviceTargets' in registered)) continue
    registered.targets = registered.targets.filter((target) => !removedTargets.has(target))
    registered.serviceTargets = registered.serviceTargets.filter(
      (target) => !removedTargets.has(target)
    )
    if (!registered.targets.length) registeredActions.delete(id)
    else if (removedTargets.has(registered.target)) registered.target = registered.targets[0]
  }
}

async function executeActionBatch(ids:string[],options?:MaintenanceExecutionOptions):Promise<ActionResult[]> {
  return maintenanceExecution.run(['maintenance'],()=>executeActionBatchClaimed(ids,options))
}
async function executeTerminalFixBatch(ids:string[],options?:MaintenanceExecutionOptions):Promise<TerminalFixRunResult> {
  return maintenanceExecution.run(['maintenance'],()=>executeTerminalFixBatchClaimed(ids,options))
}

async function executeTerminalFixBatchClaimed(
  ids: string[],
  options: MaintenanceExecutionOptions = defaultMaintenanceOptions('terminal')
): Promise<TerminalFixRunResult> {
  const uniqueIds = [...new Set(ids)].slice(0, 100)
  const results: ActionResult[] = []
  const groups = new Map<string, Array<{ id: string; fix: RegisteredTerminalFix }>>()
  const maintenanceRun = uniqueIds.length ? agentStore!.createMaintenanceRun({
    source: options.source,
    scanId: currentScanResult?.scanId ?? null,
    agentRunId: options.agentRunId ?? null,
    title: options.title,
    operations: uniqueIds.map((id) => {
      const finding = currentScanResult?.terminal.findings.find((item) => item.fix?.id === id)
      return {
        operationId: id,
        kind: registeredTerminalFixes.get(id)?.kind ?? 'expired-terminal-fix',
        title: finding ? `${finding.title} · ${finding.fix!.label}` : translate(appSettings.language, "runtime.expired_terminal_optimization.9ac4fc"),
        reversible: true,
        estimatedBytes: null,
        recoveryMode: 'backup' as const
      }
    })
  }) : null
  const ledgerOperations = new Map(
    maintenanceRun?.operations.map((operation) => [operation.operationId, operation]) ?? []
  )

  for (const id of uniqueIds) {
    const fix = registeredTerminalFixes.get(id)
    if (!fix) {
      const result = {
        id,
        ok: false,
        message: translate(appSettings.language, "runtime.this_optimization_has_expired_scan_again.9a159f")
      }
      results.push(result)
      const record = ledgerOperations.get(id)
      if (record) agentStore!.completeMaintenanceOperation(record.id, {
        status: 'failed',
        errorCode: 'operation.expired',
        message: result.message
      })
      continue
    }
    const group = groups.get(fix.target) ?? []
    group.push({ id, fix })
    groups.set(fix.target, group)
  }

  const completedBackups = new Map<string, TerminalFixBackup>()
  for (const [target, group] of groups) {
    try {
      const backup = await applyTerminalFixGroup(group.map((item) => item.fix))
      completedBackups.set(target, backup)
      for (const item of group) {
        const result = {
          id: item.id,
          ok: true,
          message: translate(appSettings.language, "runtime.optimized_automatically_the_original_configurati.36512a", { p0: mainDisplayPath(backup.backup) })
        }
        results.push(result)
        const record = ledgerOperations.get(item.id)
        if (record) agentStore!.completeMaintenanceOperation(record.id, {
          status: 'completed',
          recoveryRef: backup.backup,
          message: result.message
        })
      }
      for (const [id, registered] of registeredTerminalFixes) {
        if (registered.target === target) registeredTerminalFixes.delete(id)
      }
    } catch (error) {
      const message = error instanceof Error
        ? error.message
        : translate(appSettings.language, "runtime.automatic_optimization_failed.22ec2b")
      for (const item of group) {
        results.push({ id: item.id, ok: false, message })
        const record = ledgerOperations.get(item.id)
        if (record) agentStore!.completeMaintenanceOperation(record.id, {
          status: 'failed',
          errorCode: 'operation.execution_failed',
          message
        })
      }
    }
  }

  if (completedBackups.size) lastTerminalFixBackups = completedBackups
  if (maintenanceRun) agentStore!.completeMaintenanceRun(maintenanceRun.id)
  return { results, canUndo: lastTerminalFixBackups.size > 0 }
}

async function undoLastTerminalFixes(): Promise<ActionResult[]> {
  const results: ActionResult[] = []
  const backups = [...lastTerminalFixBackups]
  const maintenanceRun = backups.length ? agentStore!.createMaintenanceRun({
    source: 'undo',
    scanId: currentScanResult?.scanId ?? null,
    title: translate(appSettings.language, "runtime.restore_terminal_configuration.719730"),
    operations: backups.map(([target]) => ({
      operationId: target,
      kind: 'restore-terminal-backup',
      title: translate(appSettings.language, "runtime.restore.6413db", { p0: mainDisplayPath(target) }),
      reversible: false,
      recoveryMode: 'none'
    }))
  }) : null
  const ledgerOperations = new Map(
    maintenanceRun?.operations.map((operation) => [operation.operationId, operation]) ?? []
  )
  for (const [target, backup] of backups) {
    try {
      await restoreTerminalBackup(backup)
      lastTerminalFixBackups.delete(target)
      results.push({
        id: target,
        ok: true,
        message: translate(appSettings.language, "runtime.restored.d361b4", { p0: mainDisplayPath(target) })
      })
      const record = ledgerOperations.get(target)
      if (record) agentStore!.completeMaintenanceOperation(record.id, {
        status: 'completed',
        message: results.at(-1)?.message ?? null
      })
    } catch (error) {
      const result = {
        id: target,
        ok: false,
        message: error instanceof Error
          ? error.message
          : translate(appSettings.language, "runtime.the_terminal_configuration_could_not_be_restored.e919d6")
      }
      results.push(result)
      const record = ledgerOperations.get(target)
      if (record) agentStore!.completeMaintenanceOperation(record.id, {
        status: 'failed',
        errorCode: 'operation.restore_failed',
        message: result.message
      })
    }
  }
  if (maintenanceRun) agentStore!.completeMaintenanceRun(maintenanceRun.id)
  return results
}

async function executeActionBatchClaimed(
  ids: string[],
  options: MaintenanceExecutionOptions = defaultMaintenanceOptions('direct')
): Promise<ActionResult[]> {
  if (!Array.isArray(ids) || ids.some((id) => typeof id !== 'string' || id.length > 100)) {
    throw new Error(translate(appSettings.language, "runtime.the_action_request_is_invalid.ee6b31"))
  }
  const uniqueIds = [...new Set(ids)].slice(0, 100)
  const results: ActionResult[] = []
  const maintenanceRun = uniqueIds.length ? agentStore!.createMaintenanceRun({
    source: options.source,
    scanId: currentScanResult?.scanId ?? null,
    agentRunId: options.agentRunId ?? null,
    title: options.title,
    operations: uniqueIds.map((id) => describeRegisteredOperation(id, registeredActions.get(id)))
  }) : null
  const ledgerOperations = new Map(
    maintenanceRun?.operations.map((operation) => [operation.operationId, operation]) ?? []
  )
  for (const id of uniqueIds) {
    const action = registeredActions.get(id)
    if (!action) {
      const result = {
        id,
        ok: false,
        message: translate(appSettings.language, "runtime.this_action_has_expired_scan_again.bb0439")
      }
      results.push(result)
      const record = ledgerOperations.get(id)
      if (record) agentStore!.completeMaintenanceOperation(record.id, {
        status: 'failed',
        errorCode: 'operation.expired',
        message: result.message
      })
      continue
    }
    try {
      await executeRegisteredAction(action)
      updateRegisteredActionsAfterExecution(action)
      registeredActions.delete(id)
      const result = { id, ok: true, message: translate(appSettings.language, "message.success") }
      results.push(result)
      const record = ledgerOperations.get(id)
      if (record) agentStore!.completeMaintenanceOperation(record.id, {
        status: 'completed',
        recoveryRef: registeredActionRecoveryMode(action) === 'trash'
          ? path.join(os.homedir(), '.Trash')
          : null,
        message: result.message
      })
    } catch (error) {
      const result = {
        id,
        ok: false,
        message: error instanceof Error ? error.message : translate(appSettings.language, "runtime.action_failed.44c2d1")
      }
      results.push(result)
      const record = ledgerOperations.get(id)
      if (record) agentStore!.completeMaintenanceOperation(record.id, {
        status: 'failed',
        errorCode: 'operation.execution_failed',
        message: result.message
      })
    }
  }
  if (maintenanceRun) agentStore!.completeMaintenanceRun(maintenanceRun.id)
  return results
}

async function performScan(
  language: AppLanguage,
  onProgress?: (progress: ScanProgress) => void
): Promise<ScanResult> {
  if (scanInProgress) throw new Error(translate(appSettings.language, "runtime.a_scan_is_already_in_progress.3c8523"))
  scanInProgress = true
  try {
    const scannedBundle = reconcileScanCapabilities(
      {
        actions: registeredActions,
        terminalFixes: registeredTerminalFixes
      },
      process.platform === 'darwin'
        ? await runFullScan(onProgress ?? (() => undefined), language)
        : await runPortableScan(storageService, language, onProgress ?? (() => undefined))
    )
    registeredApplicationIconTargets = new Map(
      scannedBundle.result.applications.flatMap((application) => {
        const target = scannedBundle.revealTargets.get(application.id)
        return target ? [[application.id, target] as const] : []
      })
    )
    const bundle = applyScanWhitelist(
      scannedBundle,
      appSettings.serviceWhitelist,
      appSettings.storageWhitelist,
      appSettings.applicationWhitelist
    )
    registeredActions = bundle.actions
    registeredRevealTargets = bundle.revealTargets
    registeredTerminalFixes = bundle.terminalFixes
    currentScanResult = bundle.result
    return bundle.result
  } finally {
    scanInProgress = false
  }
}

app.whenReady().then(async () => {
  if(!primaryInstance)return
  protectSession(session.defaultSession)
  if(!customProfile&&process.env.DISKCOLLIE_TEST_RUN!=='1'){
    migrateLegacyProfile(app.getPath('userData'),['Memento','memento'].map(name=>path.join(app.getPath('appData'),name)))
  }
  await appStorage.maintain().catch(error => console.error('App cache maintenance failed', error))
  agentStore = new AgentStore(app.getPath('userData'),{available:()=>safeStorage.isEncryptionAvailable()&&(process.platform!=='linux'||safeStorage.getSelectedStorageBackend()!=='basic_text'),encrypt:value=>safeStorage.encryptString(value),decrypt:value=>safeStorage.decryptString(value)}, preferredLocale(app.getPreferredSystemLanguages().length ? app.getPreferredSystemLanguages() : [app.getLocale()]))
  appSettings = agentStore.getAppSettings()
  try { agentStore.pruneCompletedHistory(appSettings.aiHistoryRetentionDays) } catch (error) { console.error('History retention failed', error) }
  applyWindowSettings()
  updateState = emptyUpdateState()
  configureAppUpdater()

  storageService = new StorageService(() => appSettings.language, () => appSettings.scanExcludedDirectories, (location)=>{
    const directories=normalizeScanExcludedDirectories([...appSettings.scanExcludedDirectories,location])
    if(!isScanPathExcluded(location,directories))throw new Error('storage.ignoreLimit')
    appSettings=agentStore!.updateAppSettings({scanExcludedDirectories:directories})
    currentScanResult=null;registeredActions=new Map();registeredRevealTargets=new Map();registeredTerminalFixes=new Map()
    registeredApplicationIconTargets=new Map();registeredDiskUsageTargets=new Map();registeredDiskUsageNodes=new Map();diskUsageScanner?.cancel()
  })
  await storageService.init()
  storageService.register()
  new StartupService({profile:app.getPath('userData'),language:()=>appSettings.language,ledger:agentStore!}).register()
  storageService.startApplicationInventory()
  app.on('before-quit', stopPortableOverview)

  ipcMain.handle('diskcollie:window:visible', () => Boolean(mainWindow?.isVisible() && !mainWindow.isMinimized()))
  ipcMain.handle('diskcollie:get-version', () => app.getVersion())
  ipcMain.handle('diskcollie:update:get', () => updateState ?? emptyUpdateState())
  ipcMain.handle('diskcollie:update:check', () => checkForAppUpdate())
  ipcMain.handle('diskcollie:update:install', () => installAppUpdate())
  ipcMain.handle('diskcollie:overview:get', () => process.platform === 'darwin' ? overviewMonitor.collect() : collectPortableOverview())
  ipcMain.handle('diskcollie:processes:get', () => process.platform === 'darwin' ? overviewMonitor.collectProcesses() : collectPortableOverview())
  ipcMain.handle('diskcollie:overview:process-copy-name', (_event, name: unknown) => {
    clipboard.writeText(validateOverviewProcessName(name))
  })
  ipcMain.handle('diskcollie:overview:process-copy-pid', (_event, pid: unknown) => {
    clipboard.writeText(String(validateOverviewProcessPid(pid)))
  })
  ipcMain.handle('diskcollie:overview:process-terminate', (_event, input: unknown) => {
    const record = input && typeof input === 'object' ? input as { pid?: unknown; force?: unknown } : {}
    return terminateOverviewProcess(record.pid, record.force)
  })
  ipcMain.handle('diskcollie:get-application-icon', async (_event, id: string) => {
    if (typeof id !== 'string' || id.length > 100) return null
    const application = [
      ...(currentScanResult?.applications ?? []),
      ...(currentScanResult?.ignoredApplications ?? [])
    ].find((item) => item.id === id)
    const target = application ? registeredApplicationIconTargets.get(id) : null
    if (!application || !target || !existsSync(target)) return null
    return readApplicationIcon(target)
  })
  ipcMain.handle('diskcollie:get-process-icon', async (_event, command: string) => {
    const target = applicationBundleFromProcessCommand(command)
    if (target) {
      const source = await readApplicationIcon(target)
      if (source) return source
      try { const icon = await app.getFileIcon(target, { size: 'normal' }); return icon.isEmpty() ? null : icon.toDataURL() } catch { return null }
    }
    // Portable processes report executable paths; Electron resolves their OS icon.
    if (process.platform === 'darwin' || typeof command !== 'string' || command.length > 2000 || !path.isAbsolute(command)) return null
    try {
      const metadata = lstatSync(command)
      if (!metadata.isFile() || metadata.isSymbolicLink()) return null
      const icon = await app.getFileIcon(command, { size: 'normal' })
      return icon.isEmpty() ? null : icon.toDataURL()
    } catch { return null }
  })
  ipcMain.handle('diskcollie:open-application', async (_event, id: string) => {
    if (typeof id !== 'string' || id.length > 100) {
      throw new Error(translate(appSettings.language, "runtime.the_application_is_invalid_scan_again.ef5fc5"))
    }
    const application = currentScanResult?.applications.find((item) => item.id === id)
    const target = application ? registeredRevealTargets.get(id) : null
    if (
      !application ||
      !target ||
      path.extname(target).toLowerCase() !== '.app' ||
      !existsSync(target) ||
      !lstatSync(target).isDirectory()
    ) {
      throw new Error(translate(appSettings.language, "runtime.the_application_no_longer_exists_scan_again.d46c59"))
    }
    const error = await shell.openPath(target)
    if (error) {
      throw new Error(translate(appSettings.language, "runtime.could_not_open_the_application.76caa9", { p0: error }))
    }
  })
  ipcMain.handle('diskcollie:update-application', async (_event, id: string): Promise<ApplicationUpdateResult> => {
    if (typeof id !== 'string' || id.length > 100) {
      throw new Error(translate(appSettings.language, "runtime.the_application_is_invalid_scan_again.ef5fc5"))
    }
    const application = currentScanResult?.applications.find((item) => item.id === id)
    const brew = homebrewExecutable()
    const mas = masExecutable()
    const token = application?.updateToken
    const target = application ? registeredRevealTargets.get(id) : null
    if (!application?.updateAvailable || !application.updateSource || !token) {
      throw new Error(translate(appSettings.language, "runtime.this_application_has_no_executable_update_source.1a41fa"))
    }
    if (application.updateSource === 'homebrew-cask') {
      if (!/^[A-Za-z0-9@._+/-]+$/.test(token)) {
        throw new Error(translate(appSettings.language, "runtime.the_update_source_is_invalid_so_the_operation_wa.70ed89"))
      }
      if (!brew) throw new Error(translate(appSettings.language, "runtime.homebrew_is_not_installed.978180"))
      await execFileAsync(brew, ['upgrade', '--cask', token], {
        timeout: 10 * 60_000,
        maxBuffer: 4 * 1024 * 1024,
        env: { ...process.env, HOMEBREW_NO_AUTO_UPDATE: '1', LC_ALL: 'C' }
      })
      return { status: 'updated' }
    }
    if (application.updateSource === 'mac-app-store') {
      if (mas && application.updateMode === 'direct') {
        if (!/^\d+$/.test(token)) throw new Error(translate(appSettings.language, "runtime.the_app_store_update_identifier_is_invalid.f490d3"))
        await execFileAsync(mas, ['upgrade', token], { timeout: 10 * 60_000, maxBuffer: 4 * 1024 * 1024 })
        return { status: 'updated' }
      }
      await shell.openExternal(appStoreUpdateUrl(token))
      return { status: 'opened', destination: 'app-store' }
    }
    if (!/^https?:\/\//i.test(token)) {
      throw new Error(translate(appSettings.language, "runtime.the_application_update_url_is_invalid.447b85"))
    }
    if (!target || !existsSync(target)) {
      throw new Error(translate(appSettings.language, "runtime.the_application_no_longer_exists_scan_again.d46c59"))
    }
    if (application.updateUrl) {
      await installSparkleUpdate({ target, downloadUrl: application.updateUrl, expectedVersion: application.latestVersion }, appSettings.language)
      return { status: 'updated' }
    }
    const sparkle = sparkleUpdaterCommand(target)
    if (sparkle) {
      await runSparkleUpdater(target, sparkle, appSettings.language)
      return { status: 'opened', destination: 'application' }
    }
    const updaterMenuSelected = await openSparkleUpdater(target)
    if (!updaterMenuSelected) {
      throw new Error(translate(appSettings.language, "runtime.the_application_is_open_to_click_check_for_updat.bd4cd3"))
    }
    return { status: 'opened', destination: 'application' }
  })
  ipcMain.handle('diskcollie:open-system-settings', async (_event, section: string) => {
    const urls: Record<string, string> = {
      battery: 'x-apple.systempreferences:com.apple.Battery-Settings.extension',
      network: 'x-apple.systempreferences:com.apple.Network-Settings.extension'
    }
    const target = urls[section]
    if (!target) throw new Error(translate(appSettings.language, "runtime.the_system_settings_section_is_invalid.94a76a"))
    try {
      await shell.openExternal(target)
    } catch {
      await execFileAsync('/usr/bin/open', ['-a', 'System Settings'])
    }
  })
  ipcMain.handle('diskcollie:open-activity-monitor-network', () => openActivityMonitorNetwork())
  const invalidateScanScope=():void=>{
    storageService!.invalidateScanScope()
    currentScanResult=null
    registeredActions=new Map()
    registeredRevealTargets=new Map()
    registeredTerminalFixes=new Map()
    registeredApplicationIconTargets=new Map()
    registeredDiskUsageTargets=new Map()
    registeredDiskUsageNodes=new Map()
    diskUsageScanner?.cancel()
  }
  const saveScanDirectories=(directories:string[]):AppSettings=>{
    const previous=JSON.stringify(appSettings.scanExcludedDirectories)
    appSettings=agentStore!.updateAppSettings({scanExcludedDirectories:directories})
    if(previous!==JSON.stringify(appSettings.scanExcludedDirectories))invalidateScanScope()
    return appSettings
  }
  ipcMain.handle('diskcollie:settings:exclude-directory-add',async()=>{
    const selected=await dialog.showOpenDialog({properties:['openDirectory','multiSelections']})
    if(selected.canceled)return appSettings
    const directories:string[]=[]
    for(const selectedPath of selected.filePaths){
      const directory=await realpath(selectedPath)
      if(!(await lstat(directory)).isDirectory())throw new Error(translate(appSettings.language, "runtime.choose_a_folder.9ba1d9"))
      directories.push(directory)
    }
    return saveScanDirectories(normalizeScanExcludedDirectories([...appSettings.scanExcludedDirectories,...directories]))
  })
  ipcMain.handle('diskcollie:settings:exclude-directory-remove',(_event,directory:unknown)=>{
    if(typeof directory!=='string'||!appSettings.scanExcludedDirectories.includes(directory))return appSettings
    return saveScanDirectories(appSettings.scanExcludedDirectories.filter((entry)=>entry!==directory))
  })
  ipcMain.handle('diskcollie:app-storage:get', () => appStorage.usage())
  let clearCachePromise: Promise<import('../shared/app-storage').AppStorageUsage> | null = null
  ipcMain.handle('diskcollie:app-storage:clear-cache', () => clearCachePromise ??= (async () => {
    await session.defaultSession.clearCache()
    await session.defaultSession.clearCodeCaches({})
    await appStorage.clearCaches()
    return appStorage.usage()
  })().finally(() => { clearCachePromise = null }))
  ipcMain.handle('diskcollie:settings:get', () => appSettings)
  ipcMain.handle('diskcollie:settings:update', (_event, input: UpdateAppSettingsInput) => {
    const previousLanguage = appSettings.language
    const previousDirectories=JSON.stringify(appSettings.scanExcludedDirectories)
    appSettings = agentStore!.updateAppSettings(input)
    applyWindowSettings()
    if(previousDirectories!==JSON.stringify(appSettings.scanExcludedDirectories))invalidateScanScope()
    if (appSettings.language !== previousLanguage) {
      currentScanResult = null
      registeredActions = new Map()
      registeredRevealTargets = new Map()
      registeredApplicationIconTargets = new Map()
      registeredTerminalFixes = new Map()
      clearApplicationIconCache()
    }
    if (currentScanResult && (
      'serviceWhitelist' in input ||
      'storageWhitelist' in input ||
      'applicationWhitelist' in input
    )) {
      const filtered = applyScanWhitelist(
        {
          result: currentScanResult,
          actions: registeredActions,
          revealTargets: registeredRevealTargets,
          terminalFixes: registeredTerminalFixes
        },
        appSettings.serviceWhitelist,
        appSettings.storageWhitelist,
        appSettings.applicationWhitelist
      )
      currentScanResult = filtered.result
      registeredActions = filtered.actions
      registeredRevealTargets = filtered.revealTargets
      registeredTerminalFixes = filtered.terminalFixes
    }
    return appSettings
  })

  ipcMain.handle('diskcollie:scan', (event, language?: AppLanguage) =>
    performScan(language ?? appSettings.language, (progress) => {
      if (!event.sender.isDestroyed()) event.sender.send('diskcollie:scan-progress', progress)
    })
  )

  ipcMain.handle('diskcollie:disk-usage:scan', async (event) => {
    if (diskUsageScanner) {
      throw new Error(translate(appSettings.language, "runtime.a_disk_scan_is_already_running.16748f"))
    }
    const scanner = new DiskUsageScanner()
    diskUsageScanner = scanner
    try {
      const bundle = await scanner.scan(appSettings.language, (progress: DiskUsageProgress) => {
        if (!event.sender.isDestroyed()) event.sender.send('diskcollie:disk-usage-progress', progress)
      })
      registeredDiskUsageTargets = bundle.targets
      registeredDiskUsageNodes = indexDiskUsageNodes(bundle.result.root)
      return bundle.result
    } finally {
      if (diskUsageScanner === scanner) diskUsageScanner = null
    }
  })

  ipcMain.handle('diskcollie:disk-usage:cancel', () => {
    diskUsageScanner?.cancel()
  })

  ipcMain.handle('diskcollie:disk-usage:reveal', async (_event, id: string) => {
    if (typeof id !== 'string' || id.length > 100) {
      throw new Error(translate(appSettings.language, "runtime.the_disk_item_is_invalid_scan_again.e925ca"))
    }
    const target = registeredDiskUsageTargets.get(id)
    if (!target || !existsSync(target)) {
      throw new Error(translate(appSettings.language, "runtime.the_disk_item_no_longer_exists_scan_again.066f41"))
    }
    if (target === diskUsageScanRoot()) {
      const error = await shell.openPath('/')
      if (error) throw new Error(error)
      return
    }
    shell.showItemInFolder(target)
  })

  ipcMain.handle('diskcollie:agent:providers:list', () => agentStore!.listProviders())
  ipcMain.handle('diskcollie:agent:providers:import-local', () => importLocalAiConfigurations())
  ipcMain.handle('diskcollie:agent:providers:import-cc-switch', () => importCcSwitchProviders())
  ipcMain.handle('diskcollie:agent:providers:models', async (_event, input: DiscoverAgentModelsInput) => {
    const provider = agentStore!.resolveModelDiscoveryInput(input)
    try {
      return await discoverProviderModels(provider, undefined, undefined, appSettings.language)
    } catch (error) {
      throw new Error((await import('./agent/provider-factory')).providerErrorMessage(error, provider.apiKey, appSettings.language))
    }
  })
  ipcMain.handle('diskcollie:agent:providers:save', (_event, input: SaveAgentProviderInput) =>
    agentStore!.saveProvider(input)
  )
  ipcMain.handle('diskcollie:agent:providers:delete', (_event, id: string) => {
    agentStore!.deleteProvider(id)
  })
  ipcMain.handle('diskcollie:agent:providers:set-default', (_event, id: string) =>
    agentStore!.setDefaultProvider(id)
  )
  ipcMain.handle('diskcollie:agent:providers:test', async (_event, input: SaveAgentProviderInput) => {
    const provider = agentStore!.resolvePrivateProviderInput(input)
    try {
      const result = await (await import('./agent/provider-factory')).testProviderConnection(provider, undefined, appSettings.language)
      if (input.id) agentStore!.markProviderConnection(input.id, 'connected')
      return result
    } catch (error) {
      if (input.id) agentStore!.markProviderConnection(input.id, 'failed')
      throw new Error((await import('./agent/provider-factory')).providerErrorMessage(error, provider.apiKey, appSettings.language))
    }
  })
  ipcMain.handle('diskcollie:agent:runs:list', () => agentStore!.listRuns())
  ipcMain.handle('diskcollie:agent:runs:get', (_event, runId: string) => agentStore!.getRun(runId))
  ipcMain.handle('diskcollie:agent:runs:delete', (_event, runId: string) => {
    const run = agentStore!.getRun(typeof runId === 'string' ? runId : '')
    if (run && ['preparing', 'analyzing', 'plan-ready', 'executing', 'verifying'].includes(run.status)) {
      throw new Error(translate(appSettings.language, "runtime.the_task_is_still_running_delete_it_after_it_fin.cf37e6"))
    }
    agentStore!.deleteRun(runId)
  })
  ipcMain.handle('diskcollie:agent:runs:delete-many', (_event, runIds: string[]) => {
    if (!Array.isArray(runIds) || runIds.length === 0 || runIds.length > 500) {
      throw new Error(translate(appSettings.language, "runtime.select_valid_task_history_records.95770c"))
    }
    const uniqueIds = [...new Set(runIds)]
    const runs = uniqueIds.map((id) => agentStore!.getRun(typeof id === 'string' ? id : ''))
    if (runs.some((run) => !run)) {
      throw new Error(translate(appSettings.language, "runtime.some_task_history_records_no_longer_exist.462d1c"))
    }
    if (runs.some((run) => run && ['preparing', 'analyzing', 'plan-ready', 'executing', 'verifying'].includes(run.status))) {
      throw new Error(translate(appSettings.language, "runtime.a_selected_task_is_still_running_delete_it_after.d09097"))
    }
    agentStore!.deleteRuns(uniqueIds)
  })
  ipcMain.handle('diskcollie:maintenance:runs:list', () => agentStore!.listMaintenanceRuns())
  ipcMain.handle('diskcollie:maintenance:runs:delete-many', (_event, runIds: string[]) => {
    if (!Array.isArray(runIds)) {
      throw new Error(translate(appSettings.language, "runtime.select_valid_maintenance_records.224e16"))
    }
    agentStore!.deleteMaintenanceRuns(runIds)
  })
  ipcMain.handle('diskcollie:maintenance:recovery:reveal', async (_event, operationRecordId: string) => {
    if (typeof operationRecordId !== 'string' || operationRecordId.length > 100) {
      throw new Error(translate(appSettings.language, "runtime.the_recovery_location_is_invalid.2dbcef"))
    }
    const recovery = agentStore!.getMaintenanceRecovery(operationRecordId)
    if (!recovery || !existsSync(recovery.reference)) {
      throw new Error(translate(appSettings.language, "runtime.the_recovery_location_no_longer_exists.a02432"))
    }
    if (recovery.mode === 'trash') {
      const error = await shell.openPath(recovery.reference)
      if (error) throw new Error(error)
      return
    }
    shell.showItemInFolder(recovery.reference)
  })
  ipcMain.handle('diskcollie:agent:runs:start', async (event, input: StartAgentRunInput) => {
    if(input?.readOnlyExplanation===true)return (await getAgentRuntime()).startExplanation(input,appSettings.language,(agentEvent)=>{
      if(!event.sender.isDestroyed())event.sender.send('diskcollie:agent-run-event',agentEvent)
    })
    if (!currentScanResult) {
      throw new Error(translate(appSettings.language, "runtime.complete_a_computer_health_scan_first.8c2a07"))
    }
    if (scanInProgress) {
      throw new Error(translate(appSettings.language, "runtime.the_computer_health_scan_is_still_running_start_.266541"))
    }
    const processContext = input?.process
      ? await prepareOverviewProcessAgentActions(input.process)
      : undefined
    const agentInput = processContext ? { ...input, process: processContext } : input
    const explicitFocusIds = input?.diskUsageNodeId
      ? [await prepareDiskUsageAgentFocus(input.diskUsageNodeId)]
      : []
    return (await getAgentRuntime()).start(agentInput, currentScanResult, appSettings.language, (agentEvent) => {
      if (!event.sender.isDestroyed()) event.sender.send('diskcollie:agent-run-event', agentEvent)
    }, explicitFocusIds)
  })
  ipcMain.handle('diskcollie:agent:runs:cancel', (_event, runId: string) => {
    agentRuntime?.cancel(runId)
  })
  ipcMain.handle('diskcollie:agent:plans:add', async (_event, input: AddAgentPlanItemsInput) => {
    if (!currentScanResult) {
      throw new Error(translate(appSettings.language, "runtime.complete_a_computer_health_scan_first.8c2a07"))
    }
    return (await getAgentRuntime()).addPlanItems(input, currentScanResult)
  })

  ipcMain.handle('diskcollie:reveal-candidate-location', async (_event, id: string) => {
    if (typeof id !== 'string' || id.length > 100) {
      throw new Error(translate(appSettings.language, "runtime.the_location_is_invalid_scan_again.aa2786"))
    }
    const target = registeredRevealTargets.get(id)
    if (!target || !existsSync(target)) {
      throw new Error(translate(appSettings.language, "runtime.the_location_no_longer_exists_scan_again.5274d1"))
    }
    shell.showItemInFolder(target)
  })

  ipcMain.handle('diskcollie:reveal-terminal-finding', async (_event, id: string) => {
    if (typeof id !== 'string' || id.length > 100) {
      throw new Error(translate(appSettings.language, "runtime.the_terminal_diagnostic_is_invalid_scan_again.5c249e"))
    }
    const finding = currentScanResult?.terminal.findings.find((item) => item.id === id)
    if (!finding) throw new Error(translate(appSettings.language, "runtime.this_terminal_diagnostic_has_expired_scan_again.159cd4"))
    shell.showItemInFolder(terminalFindingConfigTarget(finding.source))
  })

  ipcMain.handle('diskcollie:run-terminal-fixes', async (_event, ids: string[]) => {
    if (!Array.isArray(ids) || ids.some((id) => typeof id !== 'string' || id.length > 100)) {
      throw new Error(translate(appSettings.language, "runtime.the_terminal_optimization_request_is_invalid.74f546"))
    }
    return executeTerminalFixBatch(ids)
  })

  ipcMain.handle('diskcollie:undo-terminal-fixes', () => undoLastTerminalFixes())

  ipcMain.handle('diskcollie:agent:plans:execute', async (event, input: ExecuteAgentPlanInput) => {
    const validated = selectExecutablePlanItems(
      agentStore!.getRun(typeof input?.runId === 'string' ? input.runId : ''),
      input,
      appSettings.language
    )
    const { run, items: selected } = validated
    const sendStatus = (status: 'executing' | 'verifying', message: string): void => {
      agentStore!.updateRun(run.id, { status })
      if (!event.sender.isDestroyed()) {
        event.sender.send('diskcollie:agent-run-event', {
          type: 'status',
          runId: run.id,
          status,
          message
        })
      }
    }

    let results: ActionResult[] = []
    try {
      sendStatus('executing', translate(appSettings.language, "runtime.executing_confirmed_operations.f018aa"))
      const actionResults = await executeActionBatch(
        selected.filter((item) => item.kind === 'action').map((item) => item.id),
        { source: 'agent', title: run.prompt, agentRunId: run.id }
      )
      const terminalResult = await executeTerminalFixBatch(
        selected.filter((item) => item.kind === 'terminal-fix').map((item) => item.id),
        { source: 'agent', title: run.prompt, agentRunId: run.id }
      )
      results = [...actionResults, ...terminalResult.results]
      sendStatus('verifying', translate(appSettings.language, "runtime.scanning_again_to_verify_results.2d5402"))
      const scan = await performScan(appSettings.language, (progress) => {
        if (!event.sender.isDestroyed()) event.sender.send('diskcollie:scan-progress', progress)
      })
      const combinedResults = new Map(run.results.map((result) => [result.id, result]))
      results.forEach((result) => combinedResults.set(result.id, result))
      const completed = agentStore!.updateRun(run.id, {
        status: 'completed',
        results: [...combinedResults.values()],
        error: results.some((result) => !result.ok)
          ? translate(appSettings.language, "runtime.some_operations_could_not_be_completed.9e6226")
          : null
      })
      if (!event.sender.isDestroyed()) {
        event.sender.send('diskcollie:agent-run-event', { type: 'completed', run: completed })
      }
      return { run: completed, scan }
    } catch (error) {
      const failed = agentStore!.updateRun(run.id, {
        status: 'failed',
        results,
        error: error instanceof Error
          ? error.message
          : translate(appSettings.language, "runtime.the_post_action_verification_scan_failed.a92435")
      })
      if (!event.sender.isDestroyed()) {
        event.sender.send('diskcollie:agent-run-event', { type: 'failed', run: failed })
      }
      throw error
    }
  })

  ipcMain.handle('diskcollie:run-actions', (_event, ids: string[]) => executeActionBatch(ids))

  createWindow()
  const promptForCcSwitchImport = (): void => {
    void offerCcSwitchImportOnce().catch((error) => {
      console.error('CC Switch one-time import prompt failed:', error)
    })
  }
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.once('did-finish-load', promptForCcSwitchImport)
  } else {
    promptForCcSwitchImport()
  }
  if (updaterSupported()) {
    const initialUpdateCheck = setTimeout(() => { void checkForAppUpdate() }, 3_000)
    initialUpdateCheck.unref()
    updateTimer = setInterval(() => { void checkForAppUpdate() }, 60 * 60 * 1_000)
    updateTimer.unref()
  }
  app.on('activate', () => {
    showMainWindow()
  })
}).catch(error=>{
  dialog.showErrorBox('DiskCollie',error instanceof Error?error.message:String(error))
  app.quit()
})

app.on('before-quit', () => {
  isQuitting = true
  diskUsageScanner?.cancel()
  diskUsageScanner = null
  if (updateTimer) clearInterval(updateTimer)
  updateTimer = null
  agentStore?.close()
  agentStore = null
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
