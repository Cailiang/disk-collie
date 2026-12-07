import type { AppStorageApi } from './app-storage'
import type {StartupApi} from './startup-types'
import type { StorageApi } from './storage-types'
export type ScanSection = 'services' | 'storage' | 'applications' | 'terminal'

import type { DiskCollieAgentApi } from './agent-types'
import type { DiskCollieSettingsApi } from './app-settings'
import type { MaintenanceRunRecord } from './maintenance-types'

export type RiskLevel = 'safe' | 'review' | 'protected'

export type CleanupCategory =
  | 'system'
  | 'applications'
  | 'browsers'
  | 'developer'
  | 'logs'
  | 'devices'

export type FindingConfidence = 'verified' | 'strong' | 'weak'
export type EstimateQuality = 'exact' | 'approximate' | 'unknown'
export type FindingReasonCode =
  | 'allowlisted-rebuildable-path'
  | 'homebrew-cleanup-preview'
  | 'measured-local-target'
  | 'managed-service'
  | 'service-runtime-anomaly'
  | 'service-orphaned'
  | 'duplicate-bundle-id'
  | 'stale-last-used-date'
  | 'unmatched-local-identity'
  | 'age-only-signal'
  | 'reviewable-application-log'
  | 'registered-local-operation'

export type ActionKind =
  | 'trash'
  | 'delete-storage'
  | 'delete-storage-group'
  | 'trash-home-artifact'
  | 'trash-disk-usage'
  | 'stop-brew-service'
  | 'stop-launch-agent'
  | 'trash-launch-agent-config'
  | 'trash-service-software'
  | 'trash-service-directory'
  | 'trash-project-artifact'
  | 'terminate-process'
  | 'terminate-process-force'
  | 'brew-cleanup'

export interface CandidateAction {
  kind: ActionKind
  label: string
  consequence: string
  reversible: boolean
  estimatedBytes?: number
  requiresAdmin?: boolean
}

export interface CandidateOperation extends CandidateAction {
  id: string
}

export interface ScanCandidate {
  id: string
  section: Exclude<ScanSection, 'terminal'>
  name: string
  subtitle: string
  description: string
  sizeBytes?: number
  ageDays?: number
  risk: RiskLevel
  status: string
  location?: string
  evidence: string[]
  confidence: FindingConfidence
  reasonCodes: readonly FindingReasonCode[]
  estimateQuality: EstimateQuality
  cleanupCategory?: CleanupCategory
  action?: CandidateAction
  operations?: CandidateOperation[]
  serviceAnomalies?: ServiceAnomalyKind[]
  serviceMetrics?: ServiceRuntimeMetrics
}

export type ServiceAnomalyKind =
  | 'orphaned'
  | 'high-cpu'
  | 'high-memory'
  | 'long-running'
  | 'failed'
  | 'stale'

export interface ServiceRuntimeMetrics {
  pid?: number
  cpuPercent?: number
  memoryBytes?: number
  runningSeconds?: number
}

export type ApplicationScope = 'user' | 'shared' | 'system'
export type ApplicationUpdateSource = 'homebrew-cask' | 'mac-app-store' | 'sparkle'
export type ApplicationUpdateMode = 'direct' | 'external'
export type ApplicationUpdateResult = { status: 'updated' } | { status: 'opened'; destination: 'app-store' | 'application' }

export interface InstalledApplication {
  id: string
  name: string
  version: string
  bundleId: string | null
  location: string
  sizeBytes: number
  lastUsedAt: string | null
  scope: ApplicationScope
  backgroundOnly?: boolean
  executable?: string | null
  urlSchemes?: string[]
  unused: boolean
  updateAvailable?: boolean
  latestVersion?: string | null
  updateSource?: ApplicationUpdateSource
  updateMode?: ApplicationUpdateMode
  updateToken?: string
  updateUrl?: string
  protectedReason?: string
  action?: CandidateOperation
}

export type TerminalFindingCode =
  | 'shell_startup_slow'
  | 'shell_startup_normal'
  | 'shell_config_cost_high'
  | 'shell_config_cost_normal'
  | 'shell_measurement_timeout'
  | 'nvm_eager_load'
  | 'pyenv_eager_init'
  | 'conda_eager_init'
  | 'ruby_manager_eager_init'
  | 'compinit_detected'
  | 'network_call_during_startup'
  | 'shell_file_large'
  | 'stale_environment_path'
  | 'path_missing_entries'
  | 'path_duplicate_entries'

export interface TerminalFinding {
  id: string
  code: TerminalFindingCode
  title: string
  detail: string
  severity: 'good' | 'notice' | 'slow'
  durationMs?: number
  source?: string
  recommendation?: string
  attributes?: Record<string, string | number | boolean>
  fix?: TerminalFixAction
}

export interface TerminalFixAction {
  id: string
  label: string
  consequence: string
}

export interface TerminalConfigFile {
  logicalPath: '~/.zshrc' | '~/.zprofile' | '~/.zshenv' | '~/.zlogin'
  exists: boolean
  lineCount?: number
  sizeBytes?: number
}

export interface SystemSnapshot {
  hostname: string
  osVersion: string
  diskTotalBytes: number
  diskFreeBytes: number
  memoryTotalBytes: number
  memoryUsedBytes: number
  uptimeSeconds: number
}

export type OverviewHealthIssue =
  | 'cpu-high'
  | 'memory-high'
  | 'disk-low'
  | 'thermal-limited'
  | 'battery-service'
  | 'restart-recommended'

export interface OverviewProcess {
  pid: number
  name: string
  command: string
  cpuPercent: number
  memoryPercent: number
  memoryBytes: number
  isSystem: boolean
}

export interface OverviewMetrics {
  collectedAt: string
  hostname: string
  osVersion: string
  uptimeSeconds: number
  hardware: {
    model: string
    cpuModel: string
    architecture: string
    logicalCores: number
  }
  health: {
    score: number
    status: 'excellent' | 'good' | 'fair' | 'attention'
    issues: OverviewHealthIssue[]
  }
  cpu: {
    usagePercent: number
    loadAverage: [number, number, number]
  }
  gpu: {
    name: string | null
    usagePercent: number | null
  }
  memory: {
    totalBytes: number
    usedBytes: number
    availableBytes: number
    usedPercent: number
  }
  disk: {
    totalBytes: number
    usedBytes: number
    freeBytes: number
    availableBytes: number
    usedPercent: number
  }
  network: {
    interfaceName: string | null
    receivedBytesPerSecond: number
    sentBytesPerSecond: number
  }
  battery: {
    available: boolean
    percent: number | null
    status: 'charging' | 'charged' | 'discharging' | 'unknown'
    powerSource: 'ac' | 'battery' | 'unknown'
    cycleCount: number | null
    healthPercent: number | null
  }
  thermal: {
    state: 'normal' | 'limited' | 'unknown'
    cpuSpeedLimitPercent: number | null
    availableCpus: number | null
  }
  processes: OverviewProcess[]
  diagnostics: string[]
}

export type ProcessMetrics = Pick<OverviewMetrics, 'collectedAt' | 'cpu' | 'memory' | 'processes' | 'diagnostics'>

export interface ScanResult {
  scanId: string
  startedAt: string
  completedAt: string
  system: SystemSnapshot
  candidates: ScanCandidate[]
  applications: InstalledApplication[]
  ignoredApplications: InstalledApplication[]
  terminal: {
    shell: string
    baselineMs: number | null
    startupMs: number | null
    sampleCount: number
    findings: TerminalFinding[]
    configFiles: TerminalConfigFile[]
  }
  timings: ScanTiming[]
  diagnostics: ScanDiagnostic[]
  warnings: string[]
}

export interface ScanTiming {
  section: ScanSection | 'system' | 'total'
  durationMs: number
}

export interface ScanDiagnostic {
  section: ScanSection | 'system'
  code:
    | 'scan.platform.unsupported'
    | 'scan.services.failed'
    | 'scan.storage.failed'
    | 'scan.applications.failed'
    | 'scan.hidden-home.failed'
    | 'scan.terminal.failed'
  severity: 'warning' | 'error'
  message: string
}

export interface ScanProgress {
  section: ScanSection | 'system'
  progress: number
  message: string
  activeSections?: ScanSection[]
  completedSections?: ScanSection[]
}

export type DiskUsageNodeKind = 'directory' | 'file'

export interface DiskUsageNode {
  id: string
  name: string
  location: string
  sizeBytes: number
  kind: DiskUsageNodeKind
  childCount: number
  omittedChildCount: number
  omittedSizeBytes: number
  children: DiskUsageNode[]
}

export interface DiskUsageScanResult {
  scanId: string
  root: DiskUsageNode
  scannedEntries: number
  retainedEntries: number
  inaccessibleEntries: number
  minimumDisplayBytes: number
  startedAt: string
  completedAt: string
}

export interface DiskUsageProgress {
  phase: 'scanning' | 'organizing'
  scannedEntries: number
  retainedEntries: number
  inaccessibleEntries: number
  currentLocation: string
  elapsedMs: number
  message: string
}

export interface ActionResult {
  id: string
  ok: boolean
  message: string
}

export interface TerminalFixRunResult {
  results: ActionResult[]
  canUndo: boolean
}

export type AppUpdatePhase =
  | 'store-managed'
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'preparing'
  | 'downloaded'
  | 'installing'
  | 'up-to-date'
  | 'error'
  | 'unsupported'

export interface AppUpdateState {
  currentVersion: string
  latestVersion: string | null
  updateAvailable: boolean
  phase: AppUpdatePhase
  downloadPercent: number | null
  checkedAt: string | null
  error: string | null
}

export interface DiskCollieApi extends DiskCollieAgentApi, DiskCollieSettingsApi, AppStorageApi, StorageApi, StartupApi {
  getVersion: () => Promise<string>
  getUpdateState: () => Promise<AppUpdateState>
  checkForUpdates: () => Promise<AppUpdateState>
  installUpdate: () => Promise<void>
  getOverviewMetrics: () => Promise<OverviewMetrics>
  getProcessMetrics: () => Promise<ProcessMetrics>
  copyOverviewProcessName: (name: string) => Promise<void>
  copyOverviewProcessPid: (pid: number) => Promise<void>
  terminateOverviewProcess: (input: { pid: number; force: boolean }) => Promise<void>
  scan: (language?: import('./app-settings').AppLanguage) => Promise<ScanResult>
  scanDiskUsage: () => Promise<DiskUsageScanResult>
  cancelDiskUsageScan: () => Promise<void>
  revealDiskUsageNode: (id: string) => Promise<void>
  trashDiskUsageNode: (id: string) => Promise<void>
  onDiskUsageNodeRemoved: (callback: (id: string) => void) => () => void
  getApplicationIcon: (id: string) => Promise<string | null>
  getProcessIcon: (command: string) => Promise<string | null>
  openApplication: (id: string) => Promise<void>
  updateApplication: (id: string) => Promise<ApplicationUpdateResult>
  openSystemSettings: (section: 'battery' | 'network') => Promise<void>
  openActivityMonitorNetwork: () => Promise<boolean>
  revealTerminalFinding: (id: string) => Promise<void>
  runActions: (ids: string[]) => Promise<ActionResult[]>
  runTerminalFixes: (ids: string[]) => Promise<TerminalFixRunResult>
  undoTerminalFixes: () => Promise<ActionResult[]>
  listMaintenanceRuns: () => Promise<MaintenanceRunRecord[]>
  deleteMaintenanceRuns: (runIds: string[]) => Promise<void>
  revealMaintenanceRecovery: (operationRecordId: string) => Promise<void>
  revealCandidateLocation: (id: string) => Promise<void>
  onScanProgress: (callback: (progress: ScanProgress) => void) => () => void
  onDiskUsageProgress: (callback: (progress: DiskUsageProgress) => void) => () => void
  onUpdateState: (callback: (state: AppUpdateState) => void) => () => void
  platform: NodeJS.Platform
}
