# DiskCollie

See what uses your disk. Review what to clean.

[Website](https://diskcollie.app) · [简体中文](README_ZH.md) · [Latest release](https://github.com/Cailiang/disk-collie/releases/latest) · [Release history](https://github.com/Cailiang/disk-collie/releases)

## Download

| Platform | Download |
| --- | --- |
| macOS | [Apple Silicon](https://github.com/Cailiang/disk-collie/releases/download/v1.0.53/DiskCollie-1.0.53-arm64.dmg) · [Intel](https://github.com/Cailiang/disk-collie/releases/download/v1.0.53/DiskCollie-1.0.53-x64.dmg) |
| Windows | [x64](https://github.com/Cailiang/disk-collie/releases/download/v1.0.53/DiskCollie-1.0.53-x64.exe) · [arm64](https://github.com/Cailiang/disk-collie/releases/download/v1.0.53/DiskCollie-1.0.53-arm64.exe) |
| Linux | x64: [AppImage](https://github.com/Cailiang/disk-collie/releases/download/v1.0.53/DiskCollie-1.0.53-x86_64.AppImage) · [DEB](https://github.com/Cailiang/disk-collie/releases/download/v1.0.53/DiskCollie-1.0.53-amd64.deb) / arm64: [AppImage](https://github.com/Cailiang/disk-collie/releases/download/v1.0.53/DiskCollie-1.0.53-arm64.AppImage) · [DEB](https://github.com/Cailiang/disk-collie/releases/download/v1.0.53/DiskCollie-1.0.53-arm64.deb) |

macOS packages are signed and notarized. [SHA-256 checksums](https://github.com/Cailiang/disk-collie/releases/download/v1.0.53/SHA256SUMS.txt).

## Your device at a glance

![DiskCollie overview with device health, CPU, memory, storage and cleanup totals](docs/screenshots/overview-en.png)

## Find where the space goes

![Space explorer with a folder tree and an interactive disk map](docs/screenshots/space-explorer-en.png)

## Manage your applications

![Application manager with installed apps, sizes and update controls](docs/screenshots/applications-en.png)

## Manage what starts automatically

![Startup optimization with grouped applications, enabled and disabled states, and leftover registrations](docs/screenshots/startup-en.png)

Version 1.0.54 adds Japanese (日本語) alongside English and Simplified Chinese in Settings → Language.

Screenshots use demo data. Also includes large files, duplicate search, privacy cleanup, startup optimization and an optional AI advisor.

1.0.60 groups local-app files for complete type selection, protects database/settings files, checks app status and explains icon actions. See [features](docs/FEATURES.md).

[Feature guide](docs/FEATURES.md) · [Development](docs/LOCAL_AGENT_DEVELOPMENT.md) · [Release process](docs/RELEASING.md) · [Changelog](CHANGELOG.md) · [MIT license](LICENSE)

AI credentials are imported only when you choose the import action in Settings and are protected by the operating system credential store. Privacy cleanup excludes unsaved editor backups and requires related applications to be closed.

Microsoft Store builds use Store-managed updates and Windows startup settings. See the [MSIX build and submission guide](docs/MICROSOFT_STORE.md).
