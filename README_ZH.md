# DiskCollie

看清磁盘占用，核对后再清理。

[官网](https://diskcollie.app) · [English](README.md) · [最新版本](https://github.com/Cailiang/disk-collie/releases/latest) · [历史版本](https://github.com/Cailiang/disk-collie/releases)

## 下载

| 平台 | 下载安装包 |
| --- | --- |
| macOS | [Apple 芯片](https://github.com/Cailiang/disk-collie/releases/download/v1.0.53/DiskCollie-1.0.53-arm64.dmg) · [Intel](https://github.com/Cailiang/disk-collie/releases/download/v1.0.53/DiskCollie-1.0.53-x64.dmg) |
| Windows | [x64](https://github.com/Cailiang/disk-collie/releases/download/v1.0.53/DiskCollie-1.0.53-x64.exe) · [arm64](https://github.com/Cailiang/disk-collie/releases/download/v1.0.53/DiskCollie-1.0.53-arm64.exe) |
| Linux | x64: [AppImage](https://github.com/Cailiang/disk-collie/releases/download/v1.0.53/DiskCollie-1.0.53-x86_64.AppImage) · [DEB](https://github.com/Cailiang/disk-collie/releases/download/v1.0.53/DiskCollie-1.0.53-amd64.deb) / arm64: [AppImage](https://github.com/Cailiang/disk-collie/releases/download/v1.0.53/DiskCollie-1.0.53-arm64.AppImage) · [DEB](https://github.com/Cailiang/disk-collie/releases/download/v1.0.53/DiskCollie-1.0.53-arm64.deb) |

macOS 安装包已签名并公证。[SHA-256 校验和](https://github.com/Cailiang/disk-collie/releases/download/v1.0.53/SHA256SUMS.txt)。

## 设备状态，一目了然

![设备概览：健康度、CPU、内存、存储与清理统计](docs/screenshots/overview-zh.png)

## 空间花在哪，看图就知道

![空间分析：目录树与可交互的磁盘占用图](docs/screenshots/space-explorer-zh.png)

## 安装了哪些应用，清楚掌握

![应用管理：查看已安装应用、体积与更新操作](docs/screenshots/applications-zh.png)

## 启动了什么，一眼看清

![启动项优化：按应用查看启用、禁用和残留的启动配置](docs/screenshots/startup-zh.png)

1.0.54 新增日语（日本語），可在「设置 → 语言」中切换；同时保留简体中文与英文。

截图使用演示数据。还支持大文件、重复文件、隐私清理、启动项优化与可选的 AI 清理顾问。

[详细功能](docs/FEATURES_ZH.md) · [开发文档](docs/LOCAL_AGENT_DEVELOPMENT.md) · [发布流程](docs/RELEASING.md) · [更新记录](CHANGELOG.md) · [MIT 许可](LICENSE)

AI 配置仅在设置页主动导入，密钥由操作系统凭据存储保护。隐私清理排除编辑器未保存备份，相关应用运行时不允许清理其数据。

1.0.60 支持本地应用文件按类型全选，保护数据库和配置，提前检查应用状态并补齐按钮提示，详见[功能说明](docs/FEATURES_ZH.md)。

Microsoft Store 安装版由商店管理更新，并在 Windows 设置中管理登录启动。参见 [MSIX 构建与上架指南](docs/MICROSOFT_STORE.md)。
