## 下载 / Downloads

1.0.41 本地 macOS Intel 验证包：[DiskCollie-1.0.41-x64.dmg](release/DiskCollie-1.0.41-x64.dmg)。已使用 Developer ID 签名，未公证。

Local macOS Intel validation package for 1.0.41: [DiskCollie-1.0.41-x64.dmg](release/DiskCollie-1.0.41-x64.dmg). Developer ID signed; not notarized.

当前公开版本 / Current public release: [GitHub Downloads](https://github.com/Cailiang/disk-collie/releases/latest)（macOS / Windows / Linux）。

## 1.0.41 更新 / What's new

- 修复 OpenAI Responses 网关在首次工具调用成功后仍连接失败的问题，完整传回工具上下文和加密推理信息。
- 连接测试与实际 AI 功能共用修复；失败时显示 HTTP 状态与可读原因，隐藏凭据及 IPC 包装文字。
- Fix Responses gateway tool round trips by sending complete tool history and encrypted reasoning context without server-side storage references.
- Share the fix across connection tests and actual AI tasks; show readable HTTP errors while redacting credentials.

[完整更新记录 / Full changelog](https://github.com/Cailiang/disk-collie/blob/main/CHANGELOG.md)
