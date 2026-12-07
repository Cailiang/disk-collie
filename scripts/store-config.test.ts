import { createRequire } from 'node:module'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const require = createRequire(import.meta.url)
const { createStoreConfig } = require('./store-config.cjs')
const { default: AppXTarget } = require('app-builder-lib/out/targets/AppxTarget')
const { Arch } = require('builder-util')
const metadata = require('../package.json')
// Test-only identities are never used by the real build or workflow.
const identity = {
  MS_STORE_IDENTITY_NAME: '12345.TestDiskCollie',
  MS_STORE_PUBLISHER: 'CN=11111111-2222-3333-4444-555555555555',
  MS_STORE_PUBLISHER_DISPLAY_NAME: 'Test & Company',
  MS_STORE_DISPLAY_NAME: 'Reserved & App'
}

describe('Store packaging', () => {
  it('uses the confirmed Partner Center identity when no overrides are supplied', () => {
    expect(createStoreConfig({}).appx).toMatchObject({
      identityName: 'cailiang.DiskCleanCollie',
      publisher: 'CN=A3460874-1C26-4D97-AAE8-B96CCCECDB32',
      publisherDisplayName: 'cailiang',
      displayName: 'DiskCleanCollie'
    })
  })

  it('rejects blank or malformed overrides instead of silently using a different identity', () => {
    for (const key of Object.keys(identity)) expect(() => createStoreConfig({ ...identity, [key]: '' })).toThrow(key)
    expect(() => createStoreConfig({ ...identity, MS_STORE_IDENTITY_NAME: 'not a package name' })).toThrow('IDENTITY_NAME')
    expect(() => createStoreConfig({ ...identity, MS_STORE_PUBLISHER: 'DiskCollie' })).toThrow('PUBLISHER')
  })

  it.each([['x64', Arch.x64], ['arm64', Arch.arm64]])('renders the actual builder manifest for %s, escaping identity text and preserving desktop capabilities', async (architecture, arch) => {
    const config = createStoreConfig(identity)
    const directory = await mkdtemp(path.join(os.tmpdir(), 'diskcollie-msix-manifest-'))
    const target = Object.create(AppXTarget.prototype)
    target.options = config.appx
    target.packager = {
      appInfo: {
        productFilename: 'DiskCollie', productName: 'DiskCollie', description: metadata.description,
        getVersionInWeirdWindowsForm: (includeBuildNumber: boolean) => {
          expect(includeBuildNumber).toBe(false)
          return `${metadata.version}.0`
        }
      },
      config,
      platformSpecificBuildOptions: config.win,
      info: { metadata, appDir: process.cwd() },
      getResource: (name: string) => path.resolve('build', name)
    }
    try {
      const file = path.join(directory, 'AppxManifest.xml')
      await target.writeManifest(file, arch, identity.MS_STORE_PUBLISHER, ['StoreLogo.png', 'Square44x44Logo.png', 'Square150x150Logo.png', 'Wide310x150Logo.png'])
      const xml = await readFile(file, 'utf8')
      expect(xml).toContain(`ProcessorArchitecture="${architecture}"`)
      expect(xml).toContain(`Version="${metadata.version}.0"`)
      expect(xml).toContain('<PublisherDisplayName>Test &amp; Company</PublisherDisplayName>')
      expect(xml).toContain('<DisplayName>Reserved &amp; App</DisplayName>')
      expect(xml).toContain('<uap:VisualElements DisplayName="Reserved &amp; App"')
      expect(xml).toContain('Application Id="DiskCollie" Executable="app\\DiskCollie.exe" EntryPoint="Windows.FullTrustApplication"')
      expect(xml).toContain('TaskId="DiskCollieStartup" Enabled="false" DisplayName="Reserved &amp; App"')
      for (const capability of ['runFullTrust', 'allowElevation', 'unvirtualizedResources']) expect(xml).toContain(`<rescap:Capability Name="${capability}"`)
      for (const property of ['FileSystemWriteVirtualization', 'RegistryWriteVirtualization']) expect(xml).toContain(`<desktop6:${property}>disabled</desktop6:${property}>`)
      expect(xml).not.toMatch(/\$\{/)
      expect(config.publish).toBeNull()
      expect(config.win.signExecutable).toBe(false)
      expect(config.directories.output).not.toBe(metadata.build.directories.output)
    } finally { await rm(directory, { recursive: true, force: true }) }
  })
})
