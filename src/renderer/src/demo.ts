import { translate } from '../../shared/localization'
import type { AppLanguage } from '../../shared/app-settings'
import type { MaintenanceRunRecord } from '../../shared/maintenance-types'
import type {
  DiskUsageNode,
  DiskUsageScanResult,
  OverviewMetrics,
  ScanCandidate,
  ScanProgress,
  ScanResult,
  ScanSection,
  TerminalFinding
} from '../../shared/types'

const GB = 1024 ** 3
const MB = 1024 ** 2
const SAFE_TRUST = {
  confidence: 'verified' as const,
  reasonCodes: ['allowlisted-rebuildable-path', 'measured-local-target'] as const,
  estimateQuality: 'exact' as const
}
const CLUE_TRUST = {
  confidence: 'weak' as const,
  reasonCodes: ['unmatched-local-identity', 'age-only-signal', 'measured-local-target'] as const,
  estimateQuality: 'exact' as const
}
const SERVICE_TRUST = {
  confidence: 'strong' as const,
  reasonCodes: ['managed-service', 'registered-local-operation'] as const,
  estimateQuality: 'unknown' as const
}
const APPLICATION_TRUST = {
  confidence: 'strong' as const,
  reasonCodes: ['registered-local-operation'] as const,
  estimateQuality: 'approximate' as const
}
const PROJECT_ARTIFACT_TRUST = {
  confidence: 'strong' as const,
  reasonCodes: ['registered-local-operation', 'measured-local-target'] as const,
  estimateQuality: 'exact' as const
}

export function localizedDemoOverviewMetrics(): OverviewMetrics {
  return {
    collectedAt: new Date().toISOString(),
    hostname: "Fang's MacBook Pro",
    osVersion: '15.5',
    uptimeSeconds: 11 * 86_400 + 9 * 3_600,
    hardware: {
      model: 'MacBookPro16,2',
      cpuModel: 'Intel Core i7-1068NG7',
      architecture: 'x64',
      logicalCores: 8
    },
    health: {
      score: 86,
      status: 'good',
      issues: ['restart-recommended']
    },
    cpu: { usagePercent: 47, loadAverage: [3.9, 3.42, 3.18] },
    gpu: { name: 'Intel Iris Plus Graphics', usagePercent: 13 },
    memory: {
      totalBytes: 32 * GB,
      usedBytes: 20.08 * GB,
      availableBytes: 11.92 * GB,
      usedPercent: 62.8
    },
    disk: {
      totalBytes: 500 * GB,
      usedBytes: 425 * GB,
      freeBytes: 75 * GB,
      availableBytes: 75 * GB,
      usedPercent: 85
    },
    network: {
      interfaceName: 'en0',
      receivedBytesPerSecond: 84 * 1024,
      sentBytesPerSecond: 18 * 1024
    },
    battery: {
      available: true,
      percent: 100,
      status: 'charged',
      powerSource: 'ac',
      cycleCount: 799,
      healthPercent: 80.2
    },
    thermal: {
      state: 'normal',
      cpuSpeedLimitPercent: 100,
      availableCpus: 8
    },
    processes: [
      { pid: 85945, name: 'mediaanalysisd', command: '/System/Library/PrivateFrameworks/MediaAnalysis.framework/Versions/A/mediaanalysisd', cpuPercent: 84, memoryPercent: 3.2, memoryBytes: 1.03 * GB, isSystem: true },
      { pid: 45918, name: 'codex', command: '~/Library/Application Support/AgentDock/clients/codex/bin/codex', cpuPercent: 16.3, memoryPercent: 0.7, memoryBytes: 222 * MB, isSystem: false },
      { pid: 64647, name: 'iTerm2', command: '/Applications/iTerm.app/Contents/MacOS/iTerm2', cpuPercent: 4.4, memoryPercent: 2.4, memoryBytes: 785 * MB, isSystem: false },
      { pid: 40390, name: 'Feishu', command: '/Applications/Lark.app/Contents/MacOS/Feishu', cpuPercent: 1.9, memoryPercent: 0.8, memoryBytes: 264 * MB, isSystem: false },
      { pid: 604, name: 'aciseagentd', command: '/opt/cisco/anyconnect/bin/aciseagentd', cpuPercent: 1.3, memoryPercent: 0.7, memoryBytes: 244 * MB, isSystem: false },
      { pid: 303, name: 'symptomsd', command: '/usr/libexec/symptomsd', cpuPercent: 0.3, memoryPercent: 0.1, memoryBytes: 13 * MB, isSystem: true },
      { pid: 163, name: 'opendirectoryd', command: '/usr/libexec/opendirectoryd', cpuPercent: 0.1, memoryPercent: 0.1, memoryBytes: 23 * MB, isSystem: true },
      { pid: 120, name: 'logd', command: '/usr/libexec/logd', cpuPercent: 0.1, memoryPercent: 0.2, memoryBytes: 61 * MB, isSystem: true }
    ],
    diagnostics: []
  }
}

export function localizedDemoMaintenanceRuns(language: AppLanguage): MaintenanceRunRecord[] {
  const createdAt = new Date(Date.now() - 18 * 60_000).toISOString()
  const completedAt = new Date(Date.now() - 17 * 60_000).toISOString()

  return [{
    id: 'demo-maintenance-terminal',
    source: 'terminal',
    scanId: `demo-scan-${language}`,
    agentRunId: null,
    title: translate(language, "runtime.optimize_terminal_startup.bb4539"),
    status: 'completed',
    createdAt,
    completedAt,
    operations: [{
      id: 'demo-maintenance-operation-terminal',
      runId: 'demo-maintenance-terminal',
      operationId: 'demo-terminal-nvm',
      kind: 'terminal-fix',
      title: translate(language, "runtime.disable_automatic_nvm_initialization.5c4a38"),
      status: 'completed',
      reversible: true,
      estimatedBytes: null,
      actualBytes: null,
      recoveryMode: 'backup',
      recoveryAvailable: true,
      errorCode: null,
      message: translate(language, "runtime.configuration_backup_is_available.d6133e"),
      createdAt,
      completedAt
    }]
  }]
}

function demoDiskNode(
  id: string,
  name: string,
  location: string,
  sizeBytes: number,
  children: DiskUsageNode[] = [],
  kind: DiskUsageNode['kind'] = 'directory'
): DiskUsageNode {
  return {
    id,
    name,
    location,
    sizeBytes,
    kind,
    childCount: children.length,
    omittedChildCount: 0,
    omittedSizeBytes: 0,
    children
  }
}

export function localizedDemoDiskUsageResult(language: AppLanguage): DiskUsageScanResult {
  const fang = translate(language, "runtime.fangcl.2659b2")
  const applicationSupport = demoDiskNode('disk-app-support', 'Application Support', `/Users/${fang}/Library/Application Support`, 48.6 * GB, [
    demoDiskNode('disk-claude', 'Claude', `/Users/${fang}/Library/Application Support/Claude`, 2.8 * GB),
    demoDiskNode('disk-codex-app', 'Codex', `/Users/${fang}/Library/Application Support/Codex`, 1.6 * GB),
    demoDiskNode('disk-antigravity-app', 'Antigravity', `/Users/${fang}/Library/Application Support/Antigravity`, 972 * MB)
  ])
  const userLibrary = demoDiskNode('disk-user-library', 'Library', `/Users/${fang}/Library`, 121.2 * GB, [
    applicationSupport,
    demoDiskNode('disk-caches', 'Caches', `/Users/${fang}/Library/Caches`, 19.4 * GB),
    demoDiskNode('disk-containers', 'Containers', `/Users/${fang}/Library/Containers`, 17.1 * GB),
    demoDiskNode('disk-developer', 'Developer', `/Users/${fang}/Library/Developer`, 15.8 * GB)
  ])
  const user = demoDiskNode('disk-user', fang, `/Users/${fang}`, 239.4 * GB, [
    userLibrary,
    demoDiskNode('disk-downloads', 'Downloads', `/Users/${fang}/Downloads`, 51.7 * GB),
    demoDiskNode('disk-movies', 'Movies', `/Users/${fang}/Movies`, 18.2 * GB),
    demoDiskNode('disk-gradle', '.gradle', `/Users/${fang}/.gradle`, 4.9 * GB),
    demoDiskNode('disk-gemini', '.gemini', `/Users/${fang}/.gemini`, 3.9 * GB),
    demoDiskNode('disk-cache', '.cache', `/Users/${fang}/.cache`, 2 * GB),
    demoDiskNode('disk-codex', '.codex', `/Users/${fang}/.codex`, 1.1 * GB),
    demoDiskNode('disk-antigravity', '.antigravity', `/Users/${fang}/.antigravity`, 376.5 * MB)
  ])
  const users = demoDiskNode('disk-users', 'Users', '/Users', 242.5 * GB, [
    user,
    demoDiskNode('disk-shared', 'Shared', '/Users/Shared', 2.8 * GB)
  ])
  const root = demoDiskNode('disk-root', 'Macintosh HD', '/', 287.6 * GB, [
    users,
    demoDiskNode('disk-applications', 'Applications', '/Applications', 38 * GB),
    demoDiskNode('disk-library', 'Library', '/Library', 6.8 * GB)
  ])
  return {
    scanId: `demo-disk-${language}`,
    root,
    scannedEntries: 186_420,
    retainedEntries: 2_846,
    inaccessibleEntries: 14,
    minimumDisplayBytes: 5 * MB,
    startedAt: new Date(Date.now() - 82_000).toISOString(),
    completedAt: new Date().toISOString()
  }
}

function createDemoResult(language: AppLanguage): ScanResult { return {
  scanId: 'browser-demo',
  startedAt: new Date(Date.now() - 42_000).toISOString(),
  completedAt: new Date().toISOString(),
  system: {
    hostname: translate(language, 'demo.3620350c9a'),
    osVersion: '15.5',
    diskTotalBytes: 494 * GB,
    diskFreeBytes: 68.4 * GB,
    memoryTotalBytes: 32 * GB,
    memoryUsedBytes: 21.7 * GB,
    uptimeSeconds: 19 * 24 * 60 * 60 + 8 * 60 * 60
  },
  candidates: [
    {
      ...SAFE_TRUST,
      id: 'demo-derived-data',
      section: 'storage',
      cleanupCategory: 'developer',
      name: 'Xcode DerivedData',
      subtitle: '~/Library/Developer/Xcode/DerivedData',
      location: '~/Library/Developer/Xcode/DerivedData',
      description: translate(language, 'source.Intermediate build output that Xcode regenerates during the next build.'),
      sizeBytes: 12.8 * GB,
      ageDays: 18,
      risk: 'safe',
      status: translate(language, 'runtime.reclaimable.320af8'),
      evidence: [translate(language, 'demo.d3dd12b0ee'), translate(language, 'demo.8d3c2ba500')],
      action: {
        kind: 'delete-storage',
        label: translate(language, 'runtime.clean_permanently.fba2b0'),
        consequence: translate(language, 'demo.c4d25f4ba7'),
        reversible: false
      }
    },
    {
      ...SAFE_TRUST,
      id: 'demo-npm',
      section: 'storage',
      cleanupCategory: 'developer',
      name: translate(language, 'source.npm content cache'),
      subtitle: '~/.npm/_cacache',
      location: '~/.npm/_cacache',
      description: translate(language, 'source.npm download cache. Future installs may download dependencies again.'),
      sizeBytes: 4.6 * GB,
      ageDays: 37,
      risk: 'safe',
      status: translate(language, 'runtime.reclaimable.320af8'),
      evidence: [translate(language, 'demo.5e5dc3011e'), translate(language, 'demo.d468ecbb5e')],
      action: {
        kind: 'delete-storage',
        label: translate(language, 'runtime.clean_permanently.fba2b0'),
        consequence: translate(language, 'demo.4cc05ddfbb'),
        reversible: false
      }
    },
    {
      ...PROJECT_ARTIFACT_TRUST,
      id: 'demo-project-node-modules',
      section: 'storage',
      cleanupCategory: 'developer',
      name: 'node_modules',
      subtitle: translate(language, 'demo.55a380b800'),
      location: '~/src/xdd/diskcollie/disk-collie/node_modules',
      description: translate(language, 'demo.7a634ee0c5'),
      sizeBytes: 2.1 * GB,
      ageDays: 9,
      risk: 'review',
      status: translate(language, 'runtime.developer_artifact.04525b'),
      evidence: [translate(language, 'demo.08e90df50d'), translate(language, 'demo.902775969d'), translate(language, 'demo.5d9b101107')],
      action: {
        kind: 'trash-project-artifact',
        label: translate(language, 'deep.method.trash'),
        consequence: translate(language, 'demo.108c9bfc80'),
        reversible: true,
        estimatedBytes: 2.1 * GB
      }
    },
    {
      ...SAFE_TRUST,
      id: 'demo-claude-cache',
      section: 'storage',
      cleanupCategory: 'applications',
      name: translate(language, 'source.Claude rebuildable caches'),
      subtitle: translate(language, 'demo.0e6c21e22b'),
      location: '~/Library/Application Support/Claude',
      description: translate(language, 'demo.e4c8716603'),
      sizeBytes: 2.4 * GB,
      ageDays: 3,
      risk: 'safe',
      status: translate(language, 'runtime.safely_rebuildable.981c5a'),
      evidence: [translate(language, 'demo.8fa9eacfc5'), translate(language, 'demo.4e07424389')],
      action: {
        kind: 'delete-storage-group',
        label: translate(language, 'runtime.clean_listed_caches.76f27c'),
        consequence: translate(language, 'demo.fc2f561f9f'),
        reversible: false
      }
    },
    {
      ...SAFE_TRUST,
      id: 'demo-safari-cache',
      section: 'storage',
      cleanupCategory: 'browsers',
      name: translate(language, 'source.Safari web caches'),
      subtitle: translate(language, 'demo.477558355e'),
      location: '~/Library/Containers/com.apple.Safari/Data/Library/Caches',
      description: translate(language, 'demo.653a477bbe'),
      sizeBytes: 1.1 * GB,
      ageDays: 1,
      risk: 'safe',
      status: translate(language, 'runtime.safely_rebuildable.981c5a'),
      evidence: [translate(language, 'demo.c8bcd8dfbe'), translate(language, 'demo.ac21af9ebd')],
      action: {
        kind: 'delete-storage-group',
        label: translate(language, 'runtime.clean_listed_caches.76f27c'),
        consequence: translate(language, 'demo.c3c14f1ffc'),
        reversible: false
      }
    },
    {
      ...SAFE_TRUST,
      id: 'demo-sandbox-cache',
      section: 'storage',
      cleanupCategory: 'applications',
      name: 'com.tinyspeck.slackmacgap',
      subtitle: translate(language, 'runtime.sandboxed_application_cache.d6198e'),
      location: '~/Library/Containers/com.tinyspeck.slackmacgap/Data/Library/Caches',
      description: translate(language, 'demo.59ae4e9f1a'),
      sizeBytes: 786 * MB,
      ageDays: 5,
      risk: 'safe',
      status: translate(language, 'runtime.structure_verified.29803b'),
      evidence: [translate(language, 'demo.6aef3e1ec2'), translate(language, 'demo.a44eb15cb1')],
      action: {
        kind: 'delete-storage',
        label: translate(language, 'runtime.clean_permanently.fba2b0'),
        consequence: translate(language, 'demo.7455b8ea1c'),
        reversible: false
      }
    },
    {
      id: 'demo-diagnostics',
      section: 'storage',
      cleanupCategory: 'logs',
      name: translate(language, 'source.Diagnostic and crash reports'),
      subtitle: '~/Library/DiagnosticReports',
      location: '~/Library/DiagnosticReports',
      description: translate(language, 'source.Historical diagnostics from macOS and applications. Cleanup removes old troubleshooting records.'),
      sizeBytes: 286 * MB,
      ageDays: 22,
      risk: 'review',
      status: translate(language, 'runtime.review_first.9f736c'),
      evidence: [translate(language, 'demo.110064f088'), translate(language, 'demo.1d2aa8117c')],
      confidence: 'strong',
      reasonCodes: ['reviewable-application-log', 'registered-local-operation', 'measured-local-target'],
      estimateQuality: 'exact',
      action: {
        kind: 'delete-storage',
        label: translate(language, 'demo.d05f1d0cb5'),
        consequence: translate(language, 'demo.4120c85ec3'),
        reversible: false
      }
    },
    {
      ...CLUE_TRUST,
      id: 'demo-lingma',
      section: 'storage',
      cleanupCategory: 'applications',
      name: '.lingma',
      subtitle: translate(language, 'source.Hidden Home item'),
      location: '~/.lingma',
      description: translate(language, 'demo.bfa77b63c2'),
      sizeBytes: 84 * MB,
      ageDays: 64,
      risk: 'review',
      status: translate(language, 'runtime.ownership_review.50b0dd'),
      evidence: [translate(language, 'demo.908d5b7ece'), translate(language, 'runtime.no_installed_macos_application_or_executable_com.d5c608'), translate(language, 'demo.d05071f632')],
      action: {
        kind: 'trash-home-artifact',
        label: translate(language, 'deep.method.trash'),
        consequence: translate(language, 'demo.d0de0272c2'),
        reversible: true
      }
    },
    {
      ...SERVICE_TRUST,
      id: 'demo-postgres',
      section: 'services',
      name: 'postgresql@14',
      subtitle: translate(language, 'runtime.homebrew_background_service.6ad675'),
      description: translate(language, 'runtime.runs_continuously_after_login_stopping_it_does_n.a82f33'),
      location: '/usr/local/opt/postgresql@14',
      risk: 'review',
      status: translate(language, 'demo.39fc8e8aaa'),
      evidence: [translate(language, 'demo.4ba6ab0fff'), translate(language, 'demo.8cc5842a37'), translate(language, 'demo.36918b65b3')],
      serviceAnomalies: ['high-cpu', 'high-memory'],
      serviceMetrics: {
        pid: 1148,
        cpuPercent: 34.2,
        memoryBytes: 1.4 * GB,
        runningSeconds: 19 * 24 * 60 * 60
      },
      action: {
        kind: 'stop-brew-service',
        label: translate(language, 'runtime.stop_service.4b9075'),
        consequence: translate(language, 'runtime.the_service_will_stop_immediately_and_no_longer_.df36cd'),
        reversible: true
      }
    },
    {
      ...SERVICE_TRUST,
      id: 'demo-sunlogin',
      section: 'services',
      name: 'com.oray.sunlogin.desktopagent',
      subtitle: translate(language, 'demo.fb782902be'),
      description: translate(language, 'runtime.the_associated_application_was_identified_from_t.65040a'),
      location: '/Applications/SunloginClient.app',
      risk: 'review',
      status: translate(language, 'runtime.loaded.6f66cf'),
      evidence: [
        translate(language, 'demo.aadbf23883'),
        translate(language, 'demo.d3a9afa277'),
        translate(language, 'demo.a6432f7c2a'),
        'Bundle ID：com.oray.sunlogin.client',
        translate(language, 'demo.f7a8429f40')
      ],
      operations: [
        {
          id: 'demo-sunlogin-stop',
          kind: 'stop-launch-agent',
          label: translate(language, 'runtime.stop_service_only.170842'),
          consequence: translate(language, 'runtime.the_process_will_stop_while_the_application_conf.76e12e'),
          reversible: true
        },
        {
          id: 'demo-sunlogin-cleanup',
          kind: 'trash-service-software',
          label: translate(language, 'runtime.uninstall_and_clean_detected_data.bc3735'),
          consequence: translate(language, 'demo.fffa18e287'),
          reversible: true,
          estimatedBytes: 286 * MB,
          requiresAdmin: true
        }
      ]
    },
    {
      ...SERVICE_TRUST,
      id: 'demo-lianghua-webui',
      section: 'services',
      name: 'com.lianghua.webui.fangcl',
      subtitle: translate(language, 'runtime.user_login_item.ec3b59'),
      description: translate(language, 'runtime.the_service_working_directory_was_confirmed_from.6aa8c9'),
      location: '/Users/fangcl/src/du/Lianghua_BTC_pg',
      risk: 'review',
      status: translate(language, 'runtime.stopped.2dbfa0'),
      evidence: [
        translate(language, 'demo.989651e5f7'),
        translate(language, 'demo.a113250ed3'),
        translate(language, 'demo.f8e80b41aa')
      ],
      operations: [
        {
          id: 'demo-lianghua-remove-startup',
          kind: 'trash-launch-agent-config',
          label: translate(language, 'runtime.remove_startup_item.a528a3'),
          consequence: translate(language, 'runtime.move_this_stopped_service_s_launch_configuration.f639b2'),
          reversible: true
        },
        {
          id: 'demo-lianghua-remove-directory',
          kind: 'trash-service-directory',
          label: translate(language, 'runtime.remove_services_and_directory.471c4d'),
          consequence: translate(language, 'demo.54d40d5304'),
          reversible: true
        }
      ]
    },
    {
      ...APPLICATION_TRUST,
      id: 'demo-app-android-studio',
      section: 'applications',
      name: 'Android Studio Preview',
      subtitle: translate(language, 'demo.a5fe6bd937'),
      description: translate(language, 'demo.4af9581343'),
      sizeBytes: 2.1 * GB,
      ageDays: 412,
      risk: 'review',
      status: translate(language, 'runtime.duplicate_version.c09657'),
      evidence: [translate(language, 'demo.e31736950b'), translate(language, 'demo.bb04896ed5')],
      action: {
        kind: 'trash',
        label: translate(language, 'deep.method.trash'),
        consequence: translate(language, 'demo.f0383e795d'),
        reversible: true
      }
    },
    {
      ...APPLICATION_TRUST,
      id: 'demo-app-postman',
      section: 'applications',
      name: 'Postman',
      subtitle: translate(language, 'demo.876225c4b7'),
      description: translate(language, 'demo.6199e3c1ca'),
      sizeBytes: 713 * MB,
      ageDays: 286,
      risk: 'review',
      status: translate(language, 'runtime.not_used_for_3_months.a1c4e1'),
      evidence: [translate(language, 'demo.d81ba6c4dc'), translate(language, 'demo.bf802df9d0')],
      action: {
        kind: 'trash',
        label: translate(language, 'deep.method.trash'),
        consequence: translate(language, 'runtime.the_app_bundle_will_move_to_the_trash_its_docume.ddd53f'),
        reversible: true
      }
    }
  ],
  applications: [
    {
      id: 'demo-inventory-android-studio',
      name: 'Android Studio Preview',
      version: '2023.1 Canary 8',
      bundleId: 'com.google.android.studio',
      location: '/Applications/Android Studio Preview.app',
      sizeBytes: 2.1 * GB,
      lastUsedAt: '2025-06-09T03:20:00.000Z',
      scope: 'shared',
      unused: true,
      action: {
        id: 'demo-app-android-studio',
        kind: 'trash',
        label: translate(language, 'runtime.uninstall.3eb038'),
        consequence: translate(language, 'runtime.the_app_bundle_will_move_to_the_trash_its_docume.ddd53f'),
        reversible: true
      }
    },
    {
      id: 'demo-inventory-postman',
      name: 'Postman',
      version: '10.21.4',
      bundleId: 'com.postmanlabs.mac',
      location: '/Applications/Postman.app',
      sizeBytes: 713 * MB,
      lastUsedAt: '2025-10-13T08:45:00.000Z',
      scope: 'shared',
      unused: true,
      action: {
        id: 'demo-app-postman',
        kind: 'trash',
        label: translate(language, 'runtime.uninstall.3eb038'),
        consequence: translate(language, 'runtime.the_app_bundle_will_move_to_the_trash_its_docume.ddd53f'),
        reversible: true
      }
    },
    {
      id: 'demo-inventory-arc',
      name: 'Arc',
      version: '1.102.0',
      bundleId: 'company.thebrowser.Browser',
      location: '/Applications/Arc.app',
      sizeBytes: 624 * MB,
      lastUsedAt: '2026-07-26T01:14:00.000Z',
      scope: 'shared',
      unused: false,
      action: {
        id: 'demo-app-arc',
        kind: 'trash',
        label: translate(language, 'runtime.uninstall.3eb038'),
        consequence: translate(language, 'runtime.the_app_bundle_will_move_to_the_trash_its_docume.ddd53f'),
        reversible: true
      }
    },
    {
      id: 'demo-inventory-vscode',
      name: 'Visual Studio Code',
      version: '1.102.2',
      updateAvailable: true,
      latestVersion: '1.103.0',
      updateSource: 'homebrew-cask',
      updateMode: 'direct',
      bundleId: 'com.microsoft.VSCode',
      location: '/Applications/Visual Studio Code.app',
      sizeBytes: 548 * MB,
      lastUsedAt: '2026-07-25T12:06:00.000Z',
      scope: 'shared',
      unused: false,
      action: {
        id: 'demo-app-vscode',
        kind: 'trash',
        label: translate(language, 'runtime.uninstall.3eb038'),
        consequence: translate(language, 'runtime.the_app_bundle_will_move_to_the_trash_its_docume.ddd53f'),
        reversible: true
      }
    },
    {
      id: 'demo-inventory-dingtalk',
      name: translate(language, 'demo.27389885c9'),
      version: '8.3.5',
      bundleId: '5ZSL2CJU2T.com.dingtalk.mac',
      location: '/Applications/DingTalk.app',
      sizeBytes: 1.2 * GB,
      lastUsedAt: '2026-07-26T01:00:00.000Z',
      scope: 'shared',
      unused: false,
      updateAvailable: true,
      latestVersion: '9.0.1',
      updateSource: 'mac-app-store',
      updateMode: 'external',
      updateToken: '1435447041',
      action: {
        id: 'demo-app-dingtalk',
        kind: 'trash',
        label: translate(language, 'runtime.uninstall.3eb038'),
        consequence: translate(language, 'runtime.the_app_bundle_will_move_to_the_trash_its_docume.ddd53f'),
        reversible: true
      }
    },
    {
      id: 'demo-inventory-miro',
      name: 'Miro',
      version: '0.8.97',
      bundleId: 'com.electron.realtimeboard',
      location: '~/Applications/Miro.app',
      sizeBytes: 391 * MB,
      lastUsedAt: null,
      scope: 'user',
      unused: false,
      action: {
        id: 'demo-app-miro',
        kind: 'trash',
        label: translate(language, 'runtime.uninstall.3eb038'),
        consequence: translate(language, 'runtime.the_app_bundle_will_move_to_the_trash_its_docume.ddd53f'),
        reversible: true
      }
    },
    {
      id: 'demo-inventory-thunder',
      name: translate(language, 'runtime.thunder.94d46e'),
      version: '5.80.5',
      bundleId: 'com.xunlei.Thunder',
      location: '/Applications/Thunder.app',
      sizeBytes: 691 * MB,
      lastUsedAt: '2026-07-24T12:06:00.000Z',
      scope: 'shared',
      executable: 'Thunder',
      urlSchemes: ['thunder', 'ed2k', 'magnet'],
      unused: false,
      action: {
        id: 'demo-app-thunder',
        kind: 'trash',
        label: translate(language, 'runtime.uninstall.3eb038'),
        consequence: translate(language, 'runtime.the_app_bundle_will_move_to_the_trash_its_docume.ddd53f'),
        reversible: true
      }
    },
    {
      id: 'demo-inventory-claude-handler',
      name: 'Claude Code URL Handler',
      version: '1.0',
      bundleId: 'com.anthropic.claude-code-url-handler',
      location: '~/Applications/Claude Code URL Handler.app',
      sizeBytes: 1.2 * MB,
      lastUsedAt: null,
      scope: 'user',
      backgroundOnly: true,
      executable: 'claude',
      urlSchemes: ['claude-cli'],
      unused: false,
      action: {
        id: 'demo-app-claude-handler',
        kind: 'trash',
        label: translate(language, 'runtime.uninstall.3eb038'),
        consequence: translate(language, 'runtime.the_app_bundle_will_move_to_the_trash_its_docume.ddd53f'),
        reversible: true
      }
    },
    {
      id: 'demo-inventory-app-store',
      name: 'App Store',
      version: '3.0',
      bundleId: 'com.apple.AppStore',
      location: '/System/Applications/App Store.app',
      sizeBytes: 45 * MB,
      lastUsedAt: '2026-07-29T01:00:00.000Z',
      scope: 'system',
      executable: 'App Store',
      urlSchemes: ['itms-apps', 'macappstore'],
      unused: false,
      protectedReason: translate(language, 'runtime.macos_system_application.48e436')
    }
  ],
  ignoredApplications: [],
  terminal: {
    shell: '/bin/zsh',
    baselineMs: 34,
    startupMs: 1240,
    sampleCount: 3,
    configFiles: [
      { logicalPath: '~/.zshenv', exists: false },
      { logicalPath: '~/.zprofile', exists: true, lineCount: 18, sizeBytes: 624 },
      { logicalPath: '~/.zshrc', exists: true, lineCount: 142, sizeBytes: 5840 },
      { logicalPath: '~/.zlogin', exists: false }
    ],
    findings: [
      {
        id: 'demo-terminal-total',
        code: 'shell_startup_slow',
        title: translate(language, 'runtime.interactive_shell_startup_is_slow.84bbce'),
        detail: translate(language, 'demo.375f2562c5'),
        severity: 'slow',
        durationMs: 1240,
        source: '/bin/zsh',
        recommendation: translate(language, 'runtime.review_the_synchronous_initialization_findings_b.7d834b')
      },
      {
        id: 'demo-terminal-config',
        code: 'shell_config_cost_high',
        title: translate(language, 'runtime.additional_configuration_cost.f33707'),
        detail: translate(language, 'demo.dbdec84d3f'),
        severity: 'slow',
        durationMs: 1206,
        source: translate(language, 'runtime.startup_baseline_comparison.50f04e')
      },
      {
        id: 'demo-terminal-nvm',
        code: 'nvm_eager_load',
        title: translate(language, 'source.NVM loads during shell startup'),
        detail: translate(language, 'source.The NVM shell script reads the file system synchronously and commonly adds startup delay.'),
        severity: 'notice',
        source: '~/.zshrc:86',
        recommendation: translate(language, 'source.Load NVM lazily when node, npm, or nvm is first used.'),
        fix: {
          id: 'demo-terminal-nvm',
          label: translate(language, 'runtime.disable_automatic_initialization.604e26'),
          consequence: translate(language, 'demo.2290275518')
        }
      },
      {
        id: 'demo-terminal-compinit',
        code: 'compinit_detected',
        title: translate(language, 'source.Zsh completion system initializes at startup'),
        detail: translate(language, 'demo.7c74d9419e'),
        severity: 'notice',
        source: '~/.zshrc:42',
        recommendation: translate(language, 'demo.1bbc91177a'),
        fix: {
          id: 'demo-terminal-compinit',
          label: translate(language, 'runtime.remove_duplicate_initialization.a29c9a'),
          consequence: translate(language, 'demo.aff0933370')
        }
      }
    ]
  },
  timings: [
    { section: 'system', durationMs: 120 },
    { section: 'services', durationMs: 680 },
    { section: 'storage', durationMs: 4210 },
    { section: 'applications', durationMs: 1820 },
    { section: 'terminal', durationMs: 3110 },
    { section: 'total', durationMs: 4330 }
  ],
  diagnostics: [],
  warnings: []
}

}
export const demoResult = createDemoResult('zh-CN')

export async function runDemoScan(
  onProgress: (progress: ScanProgress) => void,
  language: AppLanguage,
  duration=1120
): Promise<ScanResult> {
  const sections: ScanSection[] = ['services', 'storage', 'applications', 'terminal']
  const steps: ScanProgress[] = [
    { section: 'system', progress: 4, message: translate(language, 'runtime.reading_system_status.334d1c'), activeSections: [], completedSections: [] },
    { section: 'system', progress: 10, message: translate(language, 'runtime.system_status_loaded_checking_four_modules_in_pa.2249ea'), activeSections: sections, completedSections: [] },
    { section: 'services', progress: 30, message: translate(language, 'scan.sectionComplete', { section: translate(language, 'source.Background services') }), activeSections: ['storage', 'applications', 'terminal'], completedSections: ['services'] },
    { section: 'applications', progress: 50, message: translate(language, 'scan.sectionComplete', { section: translate(language, 'source.App cleanup') }), activeSections: ['storage', 'terminal'], completedSections: ['services', 'applications'] },
    { section: 'storage', progress: 70, message: translate(language, 'scan.sectionComplete', { section: translate(language, 'source.Storage') }), activeSections: ['terminal'], completedSections: ['services', 'applications', 'storage'] },
    { section: 'terminal', progress: 90, message: translate(language, 'runtime.all_four_modules_checked_preparing_the_results.6a8da5'), activeSections: [], completedSections: sections },
    { section: 'system', progress: 100, message: translate(language, 'runtime.scan_complete.cbb32d'), activeSections: [], completedSections: sections }
  ]
  for (const step of steps) {
    onProgress(step)
    await new Promise((resolve) => window.setTimeout(resolve, Math.min(90000,Math.max(1120,duration))/steps.length))
  }
  return {
    ...localizedDemoResult(language),
    completedAt: new Date().toISOString()
  }
}

export function localizedDemoResult(language: AppLanguage): ScanResult {
  return createDemoResult(language)
}
