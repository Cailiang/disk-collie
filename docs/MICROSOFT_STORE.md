# Microsoft Store / MSIX

DiskCollie has a separate x64/ARM64 Store build. Microsoft signs the submitted package after certification. The existing EXE downloads remain a separate distribution channel. Adding this build does **not** mean the app is already approved or listed in the Store.

## 1. Obtain the Store identity / 获取商店身份

In Partner Center, create/select **MSIX or PWA app**, reserve the app name, then open **Product management → Product identity**. The EXE/MSI screen asking for installer URLs is a different submission path. If the name is already reserved by an EXE/MSI product, resolve the reservation with Partner Center/support; do not delete the existing listing automatically.

在合作伙伴中心选择 **MSIX 或 PWA 应用**，预留名称，打开 **产品管理 → 产品标识**。复制包身份和发布者三个值，并在 **管理应用名称** 确认已预留的显示名称；不能用 GitHub 用户名、Electron appId 或自己生成的 CN 替代：

| Partner Center field | Build environment variable |
| --- | --- |
| Package/Identity/Name | `MS_STORE_IDENTITY_NAME` |
| Package/Identity/Publisher (entire `CN=...` value) | `MS_STORE_PUBLISHER` |
| Package/Properties/PublisherDisplayName | `MS_STORE_PUBLISHER_DISPLAY_NAME` |
| Reserved app name (Manage app names) | `MS_STORE_DISPLAY_NAME` |

These values are public package metadata, not private keys. The confirmed values from Partner Center are stored in `build/msix/store-identity.json`:

- Name: `cailiang.DiskCleanCollie`
- Publisher: `CN=A3460874-1C26-4D97-AAE8-B96CCCECDB32`
- Publisher display name: `cailiang`
- Reserved app display name: `DiskCleanCollie`

Both packaging and verification use this file by default. Environment variables above may explicitly override it; blank or invalid overrides cause the build to fail. The application ID is `DiskCollie`; package versions use `major.minor.patch.0`, with the final component reserved for the Store.

The package `Properties/DisplayName`, Windows app `VisualElements/DisplayName`, and startup task label all use the reserved name **DiskCleanCollie**. The existing executable and artifact filenames remain `DiskCollie`. A matching package identity alone is insufficient: Partner Center rejects an unreserved display name such as `DiskCollie` for this product. If the reserved name changes, update the explicit `displayName` field; do not derive it from the executable or package identity.

## 2. Build / 构建

Push the build commit to a `store/**` branch to trigger **Microsoft Store MSIX** automatically. Once the workflow is on the default branch, it can also be run through **Actions → Microsoft Store MSIX → Run workflow**. No identity inputs are required. The workflow builds natively on Windows x64 and ARM64, verifies the package, and uploads `DiskCollie-store-x64` and `DiskCollie-store-arm64` workflow artifacts. It does not submit or publish the app.

Local builds require Windows, Node 22.13+, Rust with the MSVC toolchain, and the Visual Studio C++ build tools. The confirmed Store identity is already configured; run:

```powershell
npm ci
npm run dist:store -- --x64
./scripts/verify-store.ps1 -Architecture x64
```

Build ARM64 on a Windows ARM64 machine using `--arm64` and `-Architecture arm64`. Results are `release/store/DiskCollie-<version>-<arch>.msix` and corresponding `.msix.sha256` files. The current electron-builder 26.x `appx` target invokes Microsoft's MakeAppx with an explicit `.msix` output; it does not rename an EXE. A modern SDK toolset is pinned because the legacy bundle predates the manifest's desktop6 properties.

Windows MSVC builds use `.cargo/config.toml` to statically link the scanner's C runtime. Do not override this with dynamic CRT flags: users must not need a separate Visual C++ Redistributable to scan. The archive verifier checks normal and delay-load DLL imports of the actual packaged engine, then runs the scanner's fixture smoke test from an extracted copy. Developer/CI machines often already have the runtime installed, so a successful launch alone cannot verify this dependency requirement.

Store upload builds are intentionally unsigned and omit GitHub updater metadata. Upload them to Partner Center; an unsigned upload artifact is not a double-click installer. Local sideload testing requires a separate test-signed copy and a trusted test certificate, or a Partner Center package flight. Never distribute the test private key or substitute its publisher in the Store build.

The four Store logos are checked in under `build/appx`. To regenerate them from the existing vector mark, install librsvg (`rsvg-convert`) and run `npm run icon:store`; CI does not need librsvg.

## 3. Desktop behavior and capability review / 桌面能力审核

The minimum package OS version is Windows 10 build 19041. DiskCollie runs at normal desktop integrity; elevation remains limited to explicit existing user actions and the Windows UAC prompt.

| Capability | Reviewer explanation |
| --- | --- |
| `runFullTrust` | DiskCollie is an Electron desktop utility with a bundled native disk-scanning engine. It scans user-selected local storage and executes cleanup operations only after user review. |
| `unvirtualizedResources` | User-approved cleanup must remove the actual selected cache/privacy files in AppData, and startup management must modify the actual selected HKCU startup registration. Virtualized writes would affect private copies while leaving the original data/configuration unchanged. Both filesystem and registry write virtualization are disabled for this reason. |
| `allowElevation` | User-requested changes to protected/all-user startup entries may require Windows administrator consent. The app does not request administrator rights at launch or elevate without an explicit action. |

These restricted capabilities require Microsoft review. Approval is not guaranteed; keep the capability explanation and test instructions with the submission. If a capability is rejected, redesign or disable the affected feature before shipping instead of claiming an operation succeeded against a virtualized copy.

商店版检测到 MSIX 包身份后，停止官网下载更新和安装流程，设置中显示“更新由 Microsoft Store 管理”。登录启动通过清单声明默认关闭的 `DiskCollieStartup` 任务，用户在 **Windows 设置 → 应用 → 启动** 中管理；应用不再写入随商店更新而变化的 EXE 路径。

MSIX has an immutable installation directory. DiskCollie already stores writable data outside that directory. With AppData virtualization disabled, test both application data persistence and uninstall behavior; do not assume all app-created files are automatically removed by Windows.

## 4. Validate and submit / 验证和提交

The workflow checks package identity/version, all three display names against the reserved name, the x64/ARM64 PE headers of both executables, assets, native source revision, capability declarations, startup opt-in, and absence of direct update feeds. MakeAppx performs packaging validation. These checks do **not** replace installed-package or Store certification tests.

Before submission, run the Windows App Certification Kit and test an installed package on Windows 10/11 (as applicable) and native ARM64:

- Launch, tray behavior, languages, and the native scanner; confirm `process.windowsStore` is true.
- Use a clean Windows installation without an added Visual C++ Redistributable to verify scanner startup. Test both a small user-owned folder and the normal full-disk scan.
- Scan and remove **test-owned** cache files in real AppData; confirm the originals change, unrelated files remain, and no isolated-copy success is reported.
- Create **test-owned** HKCU/all-user startup registrations; test disable/restore and UAC cancellation/approval. Confirm the real registry state.
- Enable/disable DiskCollie in Windows startup settings; verify login behavior after a Store package update.
- Confirm the settings page offers no direct EXE update, and no GitHub updater network request or installer runs.
- Test privacy cleanup and app management against test-owned targets, including access-denied and running-app cases.
- Upgrade through a Store test flight, verify settings/data remain, and uninstall to inspect expected cleanup behavior.

在 MSIX 产品的 **提交 → 程序包** 中上传两个 `.msix` 文件，等待包验证，填写受限能力用途、商店描述、截图、隐私政策和审核测试说明，再提交认证。这里上传文件，不再填写 EXE URL 或 `/S` 参数。

Use real Windows application screenshots in every language listing. Replace non-Windows screenshots in Chinese, English and Japanese; images from a macOS build do not demonstrate the submitted Windows experience.

## Scanner certification follow-up (1.0.66) — 2026-12-08

- The 2026-12-08 report identifies an unusable **Scan Disk** feature (10.1.2.10) with `Storage engine stopped; scan again`, non-Windows screenshots in all language listings (10.1.1.3), and a restricted-capability request that has **not yet been processed** because of those issues (10.6.3). The supporting ZIP contains the same error screenshot and no engine logs.
- Both 1.0.65 upload archives contain a scanner importing `VCRUNTIME140.dll`, without bundling the runtime or declaring a framework dependency. This is a confirmed packaging defect and a plausible cause of startup failure on a clean PC; the report does not include the review machine's exit code, so it does not prove that this was its only failure.
- Version 1.0.66 enables the static C runtime for Windows MSVC targets and adds import checks plus execution of the scanner extracted from the MSIX. These checks do not install the MSIX, exercise package identity or replace a clean installed-package test.
- Unexpected native startup/exit failures now write `native-engine-failure.json` into Electron's app logs directory (normally `%APPDATA%\DiskCollie\logs` on Windows). A custom `--user-data-dir` keeps the report in that profile's `logs` directory. The file keeps only the latest failure, including app version, binary location, exit code/hex code, signal and at most the last 8 KiB of stderr. Scan requests/results are not logged. Collect this local report if scanning still fails; `0xc0000135` means a Windows loader dependency is missing, whereas other codes need separate investigation.
- Local verification: 15 focused tests passed, including loader error diagnostics, retry/cancellation, normal/delay imports and both PE architectures. The new import check correctly rejects both actual 1.0.65 MSIX engine binaries. The full suite has 551 passed, 1 skipped and the previously reproduced macOS Finder preference environment failure. All 24 Rust tests, TypeScript, the production build and scan/native smoke passed.
- Electron and four-viewport checks were attempted but their desktop processes still cannot launch in this execution environment. The required Intel DMG build reached code signing and failed because the project Developer ID identity is unavailable; no signed 1.0.66 DMG/checksum was produced. New Windows x64/ARM64 packages, installed-package testing and WACK remain pending; this local change does not establish that the certification failure is resolved.

References: [Rust static C runtimes](https://doc.rust-lang.org/reference/linkage.html#static-and-dynamic-c-runtimes), [Microsoft Visual C++ runtime deployment](https://learn.microsoft.com/en-us/cpp/windows/latest-supported-vc-redist).

## Reserved display name correction (1.0.65) — 2026-12-07

- Partner Center rejected 1.0.64 because `Package/Properties/DisplayName` was `DiskCollie`, which is not a reserved name for the `DiskCleanCollie` product. The Store metadata now explicitly records `displayName: DiskCleanCollie`; package, Windows app and startup task display names all use it.
- Builder-rendered manifest tests verify the three names for both architectures, including XML escaping of an explicit name override. The Windows archive verifier checks the actual three names against the configured reservation before uploading build artifacts.
- Local checks: all 4 Store packaging tests passed; full suite 540 passed, 1 skipped, and the previously reproduced Finder preference environment failure. TypeScript, production build, scan/native smoke and `git diff --check` passed.
- Electron and four-viewport smoke were attempted again, but Electron/Chrome could not launch in this execution environment. Intel DMG packaging reached signing and failed because the keychain exposes no valid project Developer ID identity; no signed DMG or checksum was produced. These environment limitations remain separate from Windows cloud packaging and Partner Center validation.
- GitHub authentication is now available through the local memory credential cache, allowing autonomous push and artifact downloads. The Windows workflow validates the corrected 1.0.65 packages; Partner Center must still validate the newly uploaded files.

## Windows build follow-up (1.0.64) — 2026-12-07

- [The 1.0.64 workflow](https://github.com/Cailiang/disk-collie/actions/runs/47738335533) passed all x64 tests, MSIX packaging, verification and artifact upload at commit `f02f966dff593ae907917eade484e7e4640395a6`. The downloaded x64 artifact matches GitHub's archive SHA-256; local checks also confirm MSIX CRCs, identity/version, both PE architectures, packaged app version, clean native source revision, capabilities, disabled virtualization, opt-in startup and absence of a local signature/direct update feed.
- Local x64 upload: `release/store/DiskCollie-1.0.64-x64.msix`; SHA-256 `abd3d9038a7e3e56a6b99fb116a839dba9a6862f4ed10d10e988217d85210ad7`.
- That run's ARM64 job failed the running-editor privacy test before packaging. The fixture created a file at the scan's time boundary; it now sets an earlier modification time and asserts a ready, nonempty source before testing the running-editor guard. This follow-up changes tests/documentation only and retains version 1.0.64. All 7 shell/desktop privacy tests and TypeScript checks passed; the full local suite remains 540 passed, 1 skipped and the known Finder environment failure. The ARM64 package needs a new successful run.
- [The first Windows workflow](https://github.com/Cailiang/disk-collie/actions/runs/47737024337) completed the 1.0.63 ARM64 tests, MSIX build, archive verification and artifact upload successfully. x64 stopped at three test assertions: two local-app inventory counts and one concurrent ignore/scan assertion. Both architectures will need a successful new run for 1.0.64.
- Local-app inventory and cleanup snapshots now retain exact bigint file IDs and nanosecond timestamps. A regression fixture reproduces numeric ID collisions, verifies distinct files remain visible, deduplicates a real hard link, and rejects a changed ID before cleanup. Concurrent ignore tests now wait for native scan/hash entry and the mock honors initial exclusions.
- Local verification: 34 focused tests passed; full suite 540 passed, 1 skipped, 1 failed. The only failure is the previously reproduced macOS Finder preference baseline failure. TypeScript, production build, scan/native smoke and `git diff --check` passed.
- Electron and four-viewport smoke were retried but their processes still cannot launch in this session. Intel DMG packaging reached signing and failed because no valid Developer ID identity was available; no new signed DMG or SHA-256 was produced.
- Public GitHub API reads now work with explicit DNS resolution. Direct API artifact downloads return HTTP 401 without authentication; public artifacts can be downloaded through nightly.link's redirects and checked against GitHub's own artifact digest. This session's keychain/GitHub credentials remain unavailable for pushing. Installed-package testing and Store certification remain pending.

## Confirmed identity verification (1.0.63) — 2026-12-07

- The three actual Partner Center values are now configured and pass the electron-builder schema check. The Store workflow builds `store/**` branches without manual identity inputs.
- Full suite: 539 passed, 1 skipped, 1 failed. The remaining Finder preference test is the previously reproduced baseline failure. TypeScript checks, production build, scan/native smoke, workflow YAML and `git diff --check` passed.
- Electron and four-viewport smoke still cannot launch their desktop processes in this session. A local Intel DMG build reused the installed Electron distribution, but stopped because the keychain exposed no valid Developer ID signing identity. No signed DMG or checksum was generated.
- GitHub access from this session fails DNS resolution (`Could not resolve host: api.github.com`), and the browser access host is unavailable. Windows cloud builds, actual MSIX archive verification, installed-package tests and Store certification remain pending. The earlier missing-identity blocker is resolved.

## Initial local verification (1.0.62) — 2026-12-07

- Passed: 28 focused Store-manifest/update/localization tests, 24 native Rust tests, TypeScript checks, production build, scan/native smoke, electron-builder config schema, workflow YAML, four PNG sizes, and `git diff --check`.
- Full suite: 537 passed, 1 skipped, 2 failed. The Finder preference deletion failure also reproduces in the unchanged `1.0.61` source in an isolated checkout. The storage-service concurrency test passed on an isolated rerun (all 17 tests in that file passed); the initial full-suite failure remains recorded.
- Electron and four-viewport UI smoke were attempted but could not launch Electron/Chrome in this session (macOS process/bootstrap access errors). Their new Store assertions have not been visually verified here.
- The required local Developer ID DMG build was attempted but failed downloading Electron (`ENOTFOUND github.com`); the current keychain also reported zero valid signing identities. No new DMG or corresponding SHA-256 was produced.
- No real Partner Center identity has been supplied, so the Store preflight correctly rejects the build. Windows MSIX packaging, archive verification, installed-package testing and certification remain pending. No package was uploaded, no workflow was run remotely, and no public release was published.

## References

- [MSIX Store readiness checklist: reserved display name](https://learn.microsoft.com/en-us/windows/apps/publish/store-readiness-checklist)
- [Microsoft code-signing options](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options)
- [Create an MSIX submission](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msix/create-app-submission)
- [Flexible virtualization](https://learn.microsoft.com/en-us/windows/msix/desktop/flexible-virtualization)
- [Restricted capability declarations](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/app-capability-declarations)
- [MakeAppx](https://learn.microsoft.com/en-us/windows/msix/package/create-app-package-with-makeappx-tool)
