# DiskCollie 1.0.49 resource measurements

Measured on 2026-12-01, Intel Core i7-1068NG7 (2.30 GHz), 32 GiB RAM,
Darwin 25.6.0, x64 Developer ID-signed local builds. Baseline: 1.0.48,
source commit `10e6b75333b420e144a1373ce419fa0ffdd54743`.

| Metric | 1.0.48 | 1.0.49 | Reduction |
| --- | ---: | ---: | ---: |
| DMG download (MiB) | 87.63 | 85.85 | 2.0% |
| Installed app (MiB) | 250.48 | 236.57 | 5.6% |
| Home ready (ms) | 3276.56 | 1987.35 | 39.3% |
| Visible Electron RSS (MiB) | 458.99 | 385.42 | 16.0% |
| Hidden Electron RSS (MiB) | 469.81 | 385.14 | 18.0% |
| Visible Electron CPU (%) | 21.98 | 9.24 | 57.9% |
| Hidden Electron CPU (%) | 7.90 | 0.24 | 97.0% |

Startup/CPU/memory numbers are medians of three fresh-profile launches per
version with warm OS file caches. Each launch settles for five seconds, then
measures eight seconds visible and eight seconds hidden (after a one-second
visibility transition). No builds or tests ran alongside the performance run.
These are short local samples, not cold-disk startup, long-term idle usage, or
claims about other machines. CPU is summed over Electron processes, with one
CPU core equal to 100%; spawned native tools are not included. RSS sums process
working sets and may include shared memory. Home ready means the overview UI is
visible, not completion of every background inventory task.

Installed size sums regular, non-symlink bundle files; filesystem allocation and
Finder size can differ. The 1.0.48 installed size is the previously recorded
250.48 MiB. DMG sizes include the final outer signature and may vary slightly
between timestamped rebuilds. The app still includes Electron; these changes do
not eliminate its baseline size.

Reproduce with `DISKCOLLIE_SMOKE_EXECUTABLE=/absolute/path/to/DiskCollie.app/Contents/MacOS/DiskCollie npm run perf:desktop -- /tmp/desktop.json`.
Raw results: [before](measurements/desktop-before-1.0.49.json) and
[after](measurements/desktop-after-1.0.49.json).

## Validation and limits

- 462 unit tests passed, one platform-specific test skipped; 18 native tests passed.
- Typecheck, production build, scan/native smoke, full packaged Electron smoke and four-viewport UI smoke passed. UI checks include retained selections/results across first-time lazy navigation, startup loading, cache clearing, retention selection and English labels.
- Electron checks exercise hide/minimize/resume sampling, unloaded AI chunks at launch, lazy runtime loading, a local provider tool-call round trip and cache deletion while preserving providers, master key, settings and cleanup history. Existing Responses gateway, real file cleanup, hidden explorer reconciliation and updater tests also pass.
- Cache tests cover caps, symlinks, hardlinks, newest log tails and preservation of data files. History tests cover whole conversations, active tasks, pending plans, recent turns and maintenance links. Retention is opt-in and applies on the next launch.
- Runtime npm audit covers 137 external and bundled library packages and reports zero vulnerable packages. The full `npm run audit` still reports 19 existing findings in Electron/build/test dependencies (9 moderate, 8 high, 2 critical). No dependency versions were upgraded in this optimization; those findings require separate dependency maintenance. The runtime-library check does not certify the Electron engine.
- Local DMG validation checks ULMO compression, x86_64 app/native binaries, strict Developer ID signatures, retained locales and absence of duplicate bundled SDK distributions. ZIP update size and SHA-512 match the updater manifest.

The local installer is signed but not notarized or publicly published. Source is
committed and rebuilt cleanly for delivery; the final DMG checksum is reported
separately because code-signing timestamps change artifact bytes.
