# DiskCollie Agent Development Contract

DiskCollie Agent is a from-scratch product rebuild. Reuse deterministic scanner and cleanup internals when they remain useful, but do not restore the old Renderer, hosted AI analysis, legacy Memento Server, OAuth, or AI Gateway architecture.

This repository is self-contained. Resolve source, assets, tests and packaging inputs from this repository root. The former source checkout is retired and may be deleted; do not read it or use it as a fallback. Any required project-owned input must be migrated into this repository before use. Legacy user-profile migration is separate from the retired source checkout.

For every user-requested code or UI change in this repository, complete every item below before sending the final response. Do not defer packaging or wait for the user to remind you:

1. Keep UI structure, copy, and interaction consistent across the production Renderer, current project documentation, and automated UI coverage in this repository. Update them together when visible behavior changes.
2. Bump the patch version in `package.json` and `package-lock.json`.
3. Update both `CHANGELOG.md` and `RELEASE_NOTES.md` for that version.
4. Run tests, type checking, the production build, the scan smoke test, the real Electron smoke test, the four-viewport UI smoke test, and `git diff --check`.
5. Build a local Intel x64 macOS DMG with the exact project-owned Developer ID identity qualifier.
6. Verify the DMG with `hdiutil`, confirm the bundled app version, `x86_64` executable architecture, and strict Developer ID bundle signature, and calculate its SHA-256.
7. Commit the source changes so the installer can be traced to a commit.
8. Give the user the installer path and SHA-256 without waiting for a reminder.

When the user requests a public release, merge the verified source into `main`, push `main`, create the matching `v<package-version>` tag, and monitor `.github/workflows/release.yml` through successful publication. Confirm all expected platform assets and `SHA256SUMS.txt` in the GitHub Release before reporting completion.

Keep both repository READMEs concise, led by direct installer downloads and real product screenshots. `RELEASE_NOTES.md` and the public release description contain only the current version, with installer links first; historical notes stay in `CHANGELOG.md`. Preserve all historical GitHub Releases, their assets, and source tags. Never delete older releases as part of publishing. Present release history in descending publication-time order, with the newest release first, and mark the current stable release as latest.

Local macOS packages are Developer ID signed when the project identity is available. Public workflow packages must also be notarized and stapled before upload.
