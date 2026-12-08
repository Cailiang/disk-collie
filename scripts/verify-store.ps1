param([Parameter(Mandatory)][ValidateSet('x64', 'arm64')][string]$Architecture)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$metadata = Get-Content -LiteralPath (Join-Path $PSScriptRoot '../package.json') -Raw | ConvertFrom-Json
$packagePath = Join-Path $PSScriptRoot "../release/store/DiskCollie-$($metadata.version)-$Architecture.msix"
$storeIdentity = Get-Content -LiteralPath (Join-Path $PSScriptRoot '../build/msix/store-identity.json') -Raw | ConvertFrom-Json
function Resolve-StoreValue([string]$name, [string]$defaultValue) {
  $value = [Environment]::GetEnvironmentVariable($name)
  if ($null -eq $value) { $value = $defaultValue }
  if ([string]::IsNullOrWhiteSpace($value)) { throw "Missing $name" }
  return $value.Trim()
}
$expectedIdentity = Resolve-StoreValue 'MS_STORE_IDENTITY_NAME' $storeIdentity.identityName
$expectedPublisher = Resolve-StoreValue 'MS_STORE_PUBLISHER' $storeIdentity.publisher
$expectedPublisherDisplayName = Resolve-StoreValue 'MS_STORE_PUBLISHER_DISPLAY_NAME' $storeIdentity.publisherDisplayName
$expectedDisplayName = Resolve-StoreValue 'MS_STORE_DISPLAY_NAME' $storeIdentity.displayName
$archive = [IO.Compression.ZipFile]::OpenRead($packagePath)
try {
  function Read-PackageBytes([string]$name) {
    $entry = $archive.Entries | Where-Object { $_.FullName.Replace('\', '/') -ceq $name }
    if (@($entry).Count -ne 1) { throw "Missing or duplicate package entry: $name" }
    $source = $entry.Open()
    $memory = [IO.MemoryStream]::new()
    try { $source.CopyTo($memory); return ,$memory.ToArray() }
    finally { $source.Dispose(); $memory.Dispose() }
  }
  [xml]$manifest = [Text.Encoding]::UTF8.GetString((Read-PackageBytes 'AppxManifest.xml'))
  $ns = [Xml.XmlNamespaceManager]::new($manifest.NameTable)
  $ns.AddNamespace('m', 'http://schemas.microsoft.com/appx/manifest/foundation/windows10')
  $ns.AddNamespace('d6', 'http://schemas.microsoft.com/appx/manifest/desktop/windows10/6')
  $ns.AddNamespace('desktop', 'http://schemas.microsoft.com/appx/manifest/desktop/windows10')
  $ns.AddNamespace('uap', 'http://schemas.microsoft.com/appx/manifest/uap/windows10')
  $ns.AddNamespace('rescap', 'http://schemas.microsoft.com/appx/manifest/foundation/windows10/restrictedcapabilities')
  $identity = $manifest.SelectSingleNode('/m:Package/m:Identity', $ns)
  if ($identity.GetAttribute('Name') -cne $expectedIdentity -or $identity.GetAttribute('Publisher') -cne $expectedPublisher -or
      $identity.GetAttribute('Version') -cne "$($metadata.version).0" -or $identity.GetAttribute('ProcessorArchitecture') -cne $Architecture) {
    throw 'MSIX identity, publisher, version or architecture mismatch'
  }
  $publisherDisplayName = $manifest.SelectSingleNode('/m:Package/m:Properties/m:PublisherDisplayName', $ns)
  if ($publisherDisplayName.InnerText -cne $expectedPublisherDisplayName) { throw 'Publisher display name mismatch' }
  $displayName = $manifest.SelectSingleNode('/m:Package/m:Properties/m:DisplayName', $ns)
  if ($displayName.InnerText -cne $expectedDisplayName) { throw 'Package display name must match the reserved Store name' }
  foreach ($property in @('RegistryWriteVirtualization', 'FileSystemWriteVirtualization')) {
    if ($manifest.SelectSingleNode("/m:Package/m:Properties/d6:$property", $ns).InnerText -cne 'disabled') { throw "$property must be disabled" }
  }
  foreach ($capability in @('runFullTrust', 'unvirtualizedResources', 'allowElevation')) {
    if (-not $manifest.SelectSingleNode("/m:Package/m:Capabilities/rescap:Capability[@Name='$capability']", $ns)) { throw "Missing $capability" }
  }
  $application = $manifest.SelectSingleNode('/m:Package/m:Applications/m:Application', $ns)
  if ($application.GetAttribute('Id') -cne 'DiskCollie' -or $application.GetAttribute('EntryPoint') -cne 'Windows.FullTrustApplication' -or $application.GetAttribute('Executable') -cne 'app\DiskCollie.exe') { throw 'Invalid application entry point' }
  $visualElements = $application.SelectSingleNode('uap:VisualElements', $ns)
  if ($visualElements.GetAttribute('DisplayName') -cne $expectedDisplayName) { throw 'Application display name must match the reserved Store name' }
  $startup = $manifest.SelectSingleNode('//desktop:StartupTask', $ns)
  if ($startup.GetAttribute('TaskId') -cne 'DiskCollieStartup' -or $startup.GetAttribute('Enabled') -cne 'false') { throw 'Startup task must be opt-in' }
  if ($startup.GetAttribute('DisplayName') -cne $expectedDisplayName) { throw 'Startup display name must match the reserved Store name' }
  foreach ($name in @('app/DiskCollie.exe', 'app/resources/native/disk-collie-engine.exe')) {
    $bytes = Read-PackageBytes $name
    if ($bytes.Length -lt 64 -or $bytes[0] -ne 0x4D -or $bytes[1] -ne 0x5A) { throw "Invalid executable: $name" }
    $offset = [BitConverter]::ToInt32($bytes, 0x3c)
    if ($offset -lt 0 -or $offset + 6 -gt $bytes.Length -or [BitConverter]::ToUInt32($bytes, $offset) -ne 0x00004550) { throw "Invalid PE header: $name" }
    $expectedMachine = if ($Architecture -eq 'x64') { 0x8664 } else { 0xAA64 }
    if ([BitConverter]::ToUInt16($bytes, $offset + 4) -ne $expectedMachine) { throw "Wrong executable architecture: $name" }
  }
  foreach ($name in @('app/resources/app.asar', 'app/resources/native/source-revision.json', 'assets/StoreLogo.png', 'assets/Square44x44Logo.png', 'assets/Square150x150Logo.png', 'assets/Wide310x150Logo.png', 'AppxBlockMap.xml', '[Content_Types].xml')) {
    if ((Read-PackageBytes $name).Length -eq 0) { throw "Empty package entry: $name" }
  }
  if ($archive.Entries.FullName -match 'app-update\.yml$|AppxSignature\.p7x$') { throw 'Store upload must have no direct updater feed or local package signature' }
  # Inspect and execute the exact scanner inside the upload archive. CI images
  # already contain VC++ runtimes, so execution alone cannot catch a missing DLL.
  $nativeDirectory = Join-Path ([IO.Path]::GetTempPath()) "diskcollie-store-native-$([Guid]::NewGuid())"
  [IO.Directory]::CreateDirectory($nativeDirectory) | Out-Null
  try {
    $enginePath = Join-Path $nativeDirectory 'disk-collie-engine.exe'
    [IO.File]::WriteAllBytes($enginePath, (Read-PackageBytes 'app/resources/native/disk-collie-engine.exe'))
    & node (Join-Path $PSScriptRoot 'verify-native-runtime.mjs') $enginePath
    if ($LASTEXITCODE -ne 0) { throw 'Packaged scanner has an unsupported runtime dependency' }
    & node (Join-Path $PSScriptRoot 'native-smoke.mjs') $enginePath
    if ($LASTEXITCODE -ne 0) { throw 'Packaged scanner smoke test failed' }
  } finally { Remove-Item -LiteralPath $nativeDirectory -Recurse -Force }
} finally { $archive.Dispose() }
$hash = (Get-FileHash -LiteralPath $packagePath -Algorithm SHA256).Hash.ToLowerInvariant()
"$hash  $([IO.Path]::GetFileName($packagePath))" | Set-Content -LiteralPath "$packagePath.sha256" -Encoding ascii
Write-Host "Verified unsigned Store upload: $packagePath"
Write-Host "SHA256: $hash"
