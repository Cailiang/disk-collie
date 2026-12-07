# DiskCollie Release Process

GitHub Actions is the only supported path for publishing DiskCollie packages. Developer machines produce the required traceability build but do not upload platform packages directly to GitHub Releases.

The canonical repository and updater source is [Cailiang/disk-collie](https://github.com/Cailiang/disk-collie). The former `memento-client` repository is archived. A source-repository migration does not create a release tag. Before the first public DiskCollie release, configure the signing/notarization secrets in the new repository; GitHub does not transfer repository secrets when code is pushed elsewhere. Existing historical Memento packages retain their original names.

## Published Targets

| Platform | Architecture | Package |
| --- | --- | --- |
| macOS | Intel x64 | DMG |
| macOS | Apple Silicon arm64 | DMG |
| Windows | x64 / arm64 | NSIS installer |
| Linux | x64 / arm64 | AppImage / DEB |

The portable storage and process adapters are described in [Cross-platform rebuild](CROSS_PLATFORM_REBUILD.md). Release CI builds and collects every platform. Native `beforePack` compilation matches the package architecture and includes `native/source-revision.json` in Resources. Each build runner needs Rust and its native platform compiler.

Linux x64 artifacts use Electron Builder's target-specific architecture names: `x86_64.AppImage` and `amd64.deb`. Linux arm64 artifacts use `arm64` for both formats. The collector preserves these filenames so update manifests reference the exact published payloads.

Public macOS packages must be Developer ID signed, notarized and stapled. A complete public release has **19 assets**: eight installers (two DMG, two EXE, two AppImage, two DEB), two signed-app macOS ZIPs, four updater blockmaps, four update manifests and `SHA256SUMS.txt`. The checksum manifest covers eight installers. macOS and Windows manifests merge both architectures; Linux publishes x64 and arm64 manifests separately.

The signer signs executable code, including the native engine. Chromium `.pak` data resources are covered by the enclosing bundle's resource seal and skipped as individual code-signing targets, avoiding hundreds of unnecessary timestamp requests. Strict verification of the complete bundle remains required.

## Package size

Bundled renderer and main/preload libraries belong in `devDependencies`: Vite
includes used code in the output, with AI/provider chunks loaded on demand.
Only external runtime packages (currently `electron-updater`) stay in
`dependencies`. Main/preload output is minified. Exclude dependency source maps,
TypeScript declarations/sources and MDX from published ASAR archives; reject
unbundled duplicate AI SDK/zod/smol-toml directories in the DMG verifier.
When moving a library, verify its bundled dynamic imports and run the packaged
Electron smoke (including a local provider tool-call round trip).
Keep `bundledRuntimeDependencies` in package.json aligned with the bundled entry
libraries. `audit:runtime` checks the locked transitive graph of both those
libraries and external runtime dependencies, regardless of npm's dev flags.
It does not audit the Electron engine as a library; `npm run audit` reports
Electron and the full development toolchain as well.
Keep Electron locales aligned with the supported UI languages (`en-US`, `zh-CN`, `ja-JP`; Electron uses `ja` for Japanese);
macOS uses `en.lproj`, `zh_CN.lproj` and `ja.lproj`, so its builder override uses those names.
The DMG verifier checks the installed ASAR and retained locales before signature
verification. New UI languages must also update these packaging settings/checks.

macOS DMGs use LZMA (`ULMO`, supported by macOS 10.15 and later). The current
builder schema does not accept `ULMO`, so `artifactBuildCompleted` runs
`scripts/compress-mac-dmg.mjs` after DMG creation and before distribution. It
converts into a temporary directory beside the original, verifies the image
checksum and format, then atomically replaces the original. A conversion or
verification failure fails the build and leaves the original intact.

Keep `dmg.writeUpdateInfo` disabled: macOS updates use ZIPs and their blockmaps,
and DMG metadata calculated before conversion/signing would be stale. The hook
rejects precomputed DMG update metadata or `dmg.sign` to enforce ordering. App
signing/notarization happens before packaging; final DMG signing, notarization,
stapling and release checksums happen after conversion. Never convert an already
published or notarized DMG in place. The verifier requires `ULMO` in both local
and public builds. Compression reduces downloads, not installed size; validate
mounting on the oldest supported macOS before a public release.

## Change Checklist

For every user-requested code or UI change:

1. Bump the patch version in `package.json` and `package-lock.json`.
2. Update `CHANGELOG.md`, `RELEASE_NOTES.md`, and affected project documentation.
3. Run the complete verification suite below.
4. Build and verify the local Intel x64 DMG.
5. Commit the source so the package can be traced to an exact revision.

Documentation-only maintenance, including screenshots and formatting an existing release description, does not create a new application package. Application code or packaged UI changes still require the full checklist above.

## Local Verification

```bash
npm ci
npm test
npm run native:test
npm run typecheck
npm run build
npm run scan:smoke
npm run electron:smoke
npm run audit:runtime
git diff --check
```

Start the web development server in one terminal:

```bash
npm run dev:web -- --port 4174 --strictPort
```

Keep it running while the UI smoke test executes in another terminal:

```bash
npm run ui:smoke -- http://127.0.0.1:4174
```

`--strictPort` makes an occupied port fail visibly instead of silently starting Vite on another port while the smoke test connects to an older server. Confirm that the server on `4174` serves the checkout being verified.

Chinese UI smoke and performance fixtures explicitly save `zh-CN` before their first launch,
so selectors do not depend on the runner's OS language. `locale-smoke.mjs` separately
uses fresh profiles to verify system-language selection, saved preferences and the
preload boot screen after changing language and reloading the same window. Preload
reads only current language/theme from an in-memory IPC handler guarded by the same
window, main-frame and document checks as the rest of the application IPC.

On headless Linux, install `openbox`, `x11-utils`, `gnome-keyring` and `dbus-x11`, then run the Electron smoke
with `xvfb-run --auto-servernum dbus-run-session -- bash scripts/electron-linux-smoke.sh`. Xvfb alone
does not provide a window manager to handle the native minimize/restore checks.
The wrapper starts an isolated, unlocked Secret Service for credential-storage checks, waits for Openbox and the keyring to be ready, and removes its temporary keyring when the test exits.

Build the required local package with the exact project identity qualifier:

```bash
CSC_NAME='Beijing Digital Union Network Technology Co., Ltd. (6EDPX6CD7U)' npm run dist:mac -- --x64 --config.mac.notarize=false
```

The local bundle check verifies the disk image, bundled version, executable architecture, and strict application signature. Record the DMG checksum after any signing or stapling step:

```bash
version="$(node -p "require('./package.json').version")"
scripts/verify-mac-dmg.sh x64 "release/DiskCollie-${version}-x64.dmg" bundle
shasum -a 256 "release/DiskCollie-${version}-x64.dmg"
```

Use `developer-id-local` with `APPLE_SIGNING_IDENTITY` and `APPLE_TEAM_ID` to require the Developer ID on both the app and signed DMG without requiring notarization. The `bundle` mode also checks the application identifier; verify the Developer ID authority and Team ID separately as listed below. A local Developer ID-signed app can pass these checks without notarization credentials. The public workflow uses `developer-id` mode with `APPLE_SIGNING_IDENTITY` and `APPLE_TEAM_ID`; that stricter mode additionally requires the signed DMG, Gatekeeper acceptance, and valid stapled tickets on both the app and DMG. The local build and public CI build can have different checksums; use the Release's `SHA256SUMS.txt` for downloaded public installers.

Commit the verified source, rebuild so `source-revision.json` records a clean commit, then verify all of the following:

- `hdiutil verify` accepts `release/DiskCollie-<version>-x64.dmg`.
- The mounted `DiskCollie.app` reports the same version as `package.json`.
- `file DiskCollie.app/Contents/MacOS/DiskCollie` reports an `x86_64` executable.
- `codesign --verify --deep --strict` accepts the mounted application bundle.
- `codesign --display --verbose=4` reports the expected Developer ID authority and Team ID `6EDPX6CD7U`.
- A SHA-256 checksum is recorded for the DMG.
- The matching x64 ZIP and ZIP blockmap are generated for the macOS updater.
- The source commit contains the matching version and release notes.

## Public Release

Keep both READMEs brief and lead with direct installer downloads and current screenshots. `RELEASE_NOTES.md` contains only the current version: put the eight installer links first, followed by a short bilingual change list. Historical notes belong in `CHANGELOG.md`.

Before publishing, update the versioned download URLs in both READMEs and `RELEASE_NOTES.md`. Preserve every existing GitHub Release, its assets, source tag, and changelog entry. Publishing a new version must never delete older release entries or assets. Present release history in descending publication-time (`published_at`) order, newest first, and mark the current stable release as latest. Do not recreate older releases or change their publication dates to reorder them.

Editing screenshots, README copy or the presentation of an existing release is documentation maintenance; update the published release body from `RELEASE_NOTES.md` without rebuilding or replacing verified installers.

1. Merge the verified source into `main` and push `main`.
2. Read the version from `package.json` and create the matching annotated tag.
3. Push the tag and monitor the `Release` workflow through publication.
4. Confirm that the GitHub Release contains exactly 19 expected platform installers, updater payloads, metadata files, and `SHA256SUMS.txt`.
5. Confirm that `SHA256SUMS.txt` has exactly eight installer entries and does not include itself.
6. Confirm that both macOS DMGs pass Gatekeeper and contain valid stapled notarization tickets.
7. Confirm that `latest-mac.yml` contains both architecture-specific ZIPs and validate the Windows/Linux manifests and matching architecture packages.
8. Confirm that all previously published releases and assets remain intact and the release history lists the newest publication first.

```bash
git switch main
git pull --ff-only origin main
git push origin main
version="$(node -p "require('./package.json').version")"
git tag -a "v${version}" -m "DiskCollie ${version}"
git push origin "v${version}"
```

The workflow rejects a pushed tag that does not exactly match `package.json`. A manual `workflow_dispatch` runs validation and the same native build matrix, retains temporary Actions artifacts for 14 days, and intentionally does not create a public release.

Do not reuse or move an existing release tag. Fix the source, increment the version, and publish a new tag.

For a local signed DMG, sign the final disk image with the full Developer ID Application identity, then run:

```sh
APPLE_SIGNING_IDENTITY='Developer ID Application: Beijing Digital Union Network Technology Co., Ltd. (6EDPX6CD7U)' APPLE_TEAM_ID=6EDPX6CD7U scripts/verify-mac-dmg.sh x64 release/DiskCollie-1.0.9-x64.dmg developer-id-local
```

`DISKCOLLIE_SMOKE_EXECUTABLE` can point `electron:smoke` at the packaged application executable. The smoke creates only its own test files and an isolated user profile. Local notarization is optional; public notarization and stapling remain mandatory.

The app checks GitHub first on every launch and hourly. Network/source-access failures fall back to `https://diskcollie.app/releases/latest.json` and the generic feed `https://diskcollie.app/updates`. The website mirrors macOS ZIPs as well as Windows EXE and Linux AppImage payloads, validates SHA-512 from the official updater manifests, and publishes all four manifests only after their payloads are local. Website fallback uses full downloads; GitHub remains preferred on the next check. Hash/signature failures do not trigger source switching.

## Microsoft Store

Use the separate [MSIX build and submission guide](MICROSOFT_STORE.md). Store identity comes from Partner Center; the Microsoft Store MSIX workflow creates unsigned upload packages without publishing a GitHub Release.
