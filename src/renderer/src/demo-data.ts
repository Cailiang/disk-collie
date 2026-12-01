type OverviewDemo = typeof import('./demo')
type StorageDemo = typeof import('./storage-demo')
type PrivacyDemo = typeof import('./privacy-demo')
type StartupDemo = typeof import('./startup-demo')

// Initialized before React mounts in browser preview. Desktop paths use the preload bridge.
export let localizedDemoDiskUsageResult: OverviewDemo['localizedDemoDiskUsageResult']
export let localizedDemoMaintenanceRuns: OverviewDemo['localizedDemoMaintenanceRuns']
export let localizedDemoOverviewMetrics: OverviewDemo['localizedDemoOverviewMetrics']
export let localizedDemoResult: OverviewDemo['localizedDemoResult']
export let runDemoScan: OverviewDemo['runDemoScan']
export let demoApps: StorageDemo['demoApps']
export let demoCleanup: StorageDemo['demoCleanup']
export let demoDuplicates: StorageDemo['demoDuplicates']
export let demoHistory: StorageDemo['demoHistory']
export let demoIndex: StorageDemo['demoIndex']
export let demoLarge: StorageDemo['demoLarge']
export let demoRelated: StorageDemo['demoRelated']
export let demoChildren: StorageDemo['demoChildren']
export let demoRelatedChildren: StorageDemo['demoRelatedChildren']
export let demoPrivacyItems: PrivacyDemo['demoPrivacyItems']
export let demoPrivacyPreview: PrivacyDemo['demoPrivacyPreview']
export let demoStartup: StartupDemo['demoStartup']

export async function loadBrowserDemo(): Promise<void> {
  const [overview, storage, privacy, startup] = await Promise.all([import('./demo'), import('./storage-demo'), import('./privacy-demo'), import('./startup-demo')])
  ;({localizedDemoDiskUsageResult, localizedDemoMaintenanceRuns, localizedDemoOverviewMetrics, localizedDemoResult, runDemoScan} = overview)
  ;({demoApps, demoCleanup, demoDuplicates, demoHistory, demoIndex, demoLarge, demoRelated, demoChildren, demoRelatedChildren} = storage)
  ;({demoPrivacyItems, demoPrivacyPreview} = privacy)
  ;({demoStartup} = startup)
}
