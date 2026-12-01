# DiskCollie 1.0.51 process-page resource measurements

## Findings and changes

The reported screenshot shows a high Renderer reading and one unread AI result. It is a single process-list sample, not a sustained measurement. The old table froze the entire process snapshot while the pointer or keyboard focus was inside it, so a previous CPU peak could stay visible. Version 1.0.51 holds row order only: current CPU/memory readings keep updating, missing processes leave the list and new identities follow retained rows.

A production Renderer CPU profile identified repeated Intl date/number construction and rendering of the hidden home charts during process refresh. The macOS collector also launched disk-capacity JavaScript, network, GPU, battery and thermal commands even on the process page. The new process IPC collects only CPU ticks, memory and processes (vm_stat and ps), sharing in-flight samples with the full overview collector. Refresh remains every 2.5 seconds. Separate snapshots, memoized workspaces and a stable AI context keep unrelated retained pages out of the refresh path. Scans, cleanup reconciliation, filters and selections remain active within retained workspaces.

Native hide/show regression testing also reproduced missing Electron window events on this Mac despite accurate isVisible() state. An event-driven observer now checks native visibility flags once per second as a fallback, sends IPC only when visibility changes, and disposes when the window closes. This check performs no system/process collection; the Renderer sampling timer stops while hidden.

Waiting for one mock AI response produced roughly 930–970 style recalculations in ten seconds in 1.0.50, associated with the small spinning toolbar icon. The new pending-task clock is static: task counts, status text, aria-busy and unread-result reminders update on actual task events without a continuous animation. Completed/unread results also have no continuous animation. Date/number formatters are reused; cleanup charts refresh for history/locale/day changes rather than each CPU sample.

## Results

Medians of three launches; CPU is percent of one core and RSS is MiB.

| Phase | CPU 1.0.50 | CPU 1.0.51 | RSS 1.0.50 | RSS 1.0.51 |
| --- | ---: | ---: | ---: | ---: |
| Process page, initial unfiltered view | 10.15% | 9.27% | 439.7 | 415.4 |
| Filtered to DiskCollie | 2.14% | 1.43% | 448.7 | 420.6 |
| Waiting for one AI explanation | 11.36% | 1.56% | 437.9 | 408.1 |
| Completed AI result, unread | 1.76% | 1.06% | 443.9 | 410.8 |
| Refresh paused | 0.16% | 0.20% | 443.4 | 409.5 |
| Window hidden after pause | 0.09% | 0.13% | 442.0 | 409.6 |

Waiting-task CPU fell by 86.2%; completed/unread CPU fell by 39.8%, with 33.1 MiB less summed RSS in the completed phase. The initial process-page phase still includes icon/inventory warmup and has substantial variability (new-version total CPU samples: 13.00%, 8.90%, 9.27%); do not interpret it as a settled idle baseline. Paused/hidden CPU increased by about 0.04 percentage points while the new visibility fallback was enabled, remaining around 0.20%/0.13%.

The pending-task Renderer style-recalculation median fell from 933 to 4 per ten seconds; recorded new-version phases had no running animations. The controlled hover/keyboard test passed in all three launches: row order stayed fixed as CPU fell from 58.7% to 0.4% and memory changed, then CPU sorting resumed on release.

Raw measurements: [before](measurements/process-before-1.0.51.json), [after](measurements/process-after-1.0.51.json).

## Method and limits

- Compare the signed Intel x64 packaged 1.0.50 and 1.0.51 apps on the same Intel i7-1068NG7 machine (32 GiB, macOS 26.6.2 / Darwin 25.6).
- Three fresh-profile launches per version, warm OS caches. Each phase settles for three seconds and measures ten seconds. No builds or test suites run during the recorded measurements.
- Visit the process page, filter to DiskCollie, scan one owned 12 MiB fixture, start one file explanation, return to processes while its loopback HTTP response is delayed, release the response, then pause and hide the app. The hidden phase follows an already paused refresh; separate Electron smoke tests verify hiding/minimizing during active refresh.
- Explicitly select the loopback provider and remove automatically imported providers from the temporary test profile before submitting any measured task. Assert exactly one request. The mock does no model computation and uses no real credentials.
- CPU is the sum of Electron Browser/Renderer/GPU/Utility cumulative CPU deltas, with one core equal to 100%. Native-engine and spawned-command CPU are excluded, so collector savings outside Electron are not included. RSS is summed across Electron processes and can include shared pages.
- CDP records Renderer script/layout/style activity. Diagnostic CPU profiles are optional and disabled for the recorded comparison. No timing thresholds are asserted on a variable host.
- This is a small fixture and a short response, not a full-disk scan, a long conversation, or a local-model benchmark. The reported 58.7% Renderer value was not reproduced as sustained idle load. Results describe these measured scenarios only.

## Reproduce and regression coverage

```sh
DISKCOLLIE_SMOKE_EXECUTABLE='/absolute/path/DiskCollie.app/Contents/MacOS/DiskCollie' npm run perf:processes -- /tmp/process-performance.json
```

The script also verifies live CPU/memory updates while holding pointer/keyboard row order using controlled IPC samples after measurements. Main-process tests verify the reduced collector scope, shared concurrent requests, fresh subsequent samples and error recovery. The Electron smoke test verifies that hidden home charts receive no mutations during process refresh, resume when revisited, and stop sampling on pause/hide/minimize. Existing full UI coverage verifies retained scans, selections, AI completion/return/retry and four viewport layouts.

## Validation

- 470 unit tests passed; one platform-specific test skipped. All 18 native tests passed.
- Type checking, production build, scan/native smoke, packaged Electron smoke and all 44 four-viewport page captures passed, including background AI state and retained cleanup/scan flows.
- Runtime-library audit: 137 external/bundled npm packages, zero vulnerable runtime-library packages. The full dependency tree still has 19 existing Electron/build/test findings; no dependency versions were changed here.
- Tested application ASAR SHA-256: `1315b9c00069d0c7d9df269f504efdc79bd3aabac1c115227f65a480fad80e0a`. The final clean rebuild must match this payload and carry a clean source revision.
