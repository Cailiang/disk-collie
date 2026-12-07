const { build, version } = require('../package.json')
const storeIdentity = require('../build/msix/store-identity.json')

function createStoreConfig(env = process.env) {
  const defaults = {
    MS_STORE_IDENTITY_NAME: storeIdentity.identityName,
    MS_STORE_PUBLISHER: storeIdentity.publisher,
    MS_STORE_PUBLISHER_DISPLAY_NAME: storeIdentity.publisherDisplayName,
    MS_STORE_DISPLAY_NAME: storeIdentity.displayName
  }
  const required = name => {
    const value = (env[name] ?? defaults[name])?.trim()
    if (!value) throw new Error(`Missing ${name}. Copy the exact value from Partner Center; see docs/MICROSOFT_STORE.md.`)
    if (/[\u0000-\u001f]/.test(value)) throw new Error(`Invalid control character in ${name}`)
    return value
  }
  const identityName = required('MS_STORE_IDENTITY_NAME')
  const publisher = required('MS_STORE_PUBLISHER')
  const publisherDisplayName = required('MS_STORE_PUBLISHER_DISPLAY_NAME')
  const displayName = required('MS_STORE_DISPLAY_NAME')
  if (!/^[A-Za-z0-9.-]{3,50}$/.test(identityName)) throw new Error('MS_STORE_IDENTITY_NAME must be the exact Package/Identity/Name from Partner Center')
  if (!/^CN=.+/.test(publisher)) throw new Error('MS_STORE_PUBLISHER must be the full Package/Identity/Publisher value, including CN=')
  if (!/^\d+\.\d+\.\d+$/.test(version) || version.split('.').some(n => Number(n) > 65535) || Number(version.split('.')[0]) === 0) {
    throw new Error('Store builds require a stable major.minor.patch version with major > 0 and components <= 65535')
  }
  return {
    ...build,
    // Keep Store artifacts and updater metadata separate from direct downloads.
    directories: { ...build.directories, output: 'release/store' },
    publish: null,
    toolsets: { winCodeSign: '1.1.0' }, // SDK 10.0.26100; the legacy kit predates desktop6.
    win: { ...build.win, target: ['appx'], signExecutable: false, forceCodeSigning: false },
    appx: {
      artifactName: 'DiskCollie-${version}-${arch}.msix',
      identityName,
      publisher,
      publisherDisplayName,
      applicationId: 'DiskCollie',
      displayName,
      languages: ['en-US', 'zh-CN', 'ja-JP'],
      backgroundColor: '#f1f5eb',
      minVersion: '10.0.19041.0',
      maxVersionTested: '10.0.26100.0',
      setBuildNumber: false,
      electronUpdaterAware: false,
      capabilities: ['runFullTrust', 'unvirtualizedResources', 'allowElevation'],
      customManifestPath: 'msix/AppxManifest.xml'
    }
  }
}

module.exports = { createStoreConfig }
