## 下载 / Downloads

- **1.0.44 本地 macOS Intel 安装包 / Local macOS Intel installer:** [DiskCollie-1.0.44-x64.dmg](release/DiskCollie-1.0.44-x64.dmg)。使用 Developer ID 签名，未公证。 / Developer ID signed, not notarized.
- **公开版本 / Public release:** [GitHub 最新正式版 / Latest public release](https://github.com/Cailiang/disk-collie/releases/latest)，提供 macOS、Windows 和 Linux 安装包。 / Installers for macOS, Windows and Linux.
- **官网 / Website:** [diskcollie.app](https://diskcollie.app)

## 1.0.44 更新 / What's new

- 修复 du-dp-openai 在工具调用后提示消息条目不存在的问题；回传完整历史时移除未保存的服务端条目 ID，保留推理信息与工具关联。
- 增加连续工具调用与真实 Electron 连接测试的回归验证。
- GitHub 仓库简介和中英文 README 加入官网入口。
- Fix missing message items on du-dp-openai after tool calls by replaying complete history without server-side item IDs, preserving reasoning and tool associations.
- Verify repeated tool calls and real Electron provider requests.
- Add the official website to the GitHub introduction and both READMEs.

[完整更新记录 / Full changelog](https://github.com/Cailiang/disk-collie/blob/main/CHANGELOG.md)
