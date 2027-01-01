# 安装与排查

[返回首页](../README.md) · [使用手册](GUIDE.md) · [English](SETUP.en.md)

## 环境

在项目根目录执行命令。构建需要 Node.js 22.13 或更高版本及 npm。服务使用 Python 3.11+ 标准库，读取压缩日志时调用 `zstd`。

```sh
node --version
npm --version
python3 --version
zstd --version
```

首次运行依次执行 `npm ci`、`npm run build` 和 `npm start`。安装依赖需要访问 npm 仓库。构建后也可直接运行 `python3 -m backend.server`，无需启动 Node.js 服务。

命令行启动不会自动打开浏览器。请保持终端运行，在浏览器地址栏输入下面的网址。按 Ctrl+C 停止服务。

**默认访问地址**　`http://127.0.0.1:8765/`　[打开仪表盘](http://127.0.0.1:8765/)

在 macOS 上，双击 [启动 TokenLens.command](../scripts/启动%20TokenLens.command) 会在服务就绪后自动用系统默认浏览器打开仪表盘。缺少构建产物时，脚本会先检查依赖并构建。若无法双击，运行 `zsh "scripts/启动 TokenLens.command"` 查看提示。

## 数据目录和端口

默认数据目录为 `~/.codex`。使用其他配置时，把 `CODEX_HOME` 指向含有 `sessions/` 和数据库的父目录。更改目录后重启服务。以下命令示例适用于 zsh 和 Bash。

```sh
CODEX_HOME="$HOME/codex-work" npm start -- --port 8766
```

**使用上述命令时的访问地址**　`http://127.0.0.1:8766/`　[打开仪表盘](http://127.0.0.1:8766/)

主题、语言和自定义列按浏览器和站点地址保存，更换端口会使用另一套偏好。

| 数据来源 | 用途 |
| --- | --- |
| `sessions/`、`archived_sessions/` | 从 JSONL 和 JSONL.ZST 中读取会话、模型、用量和响应事件 |
| `thread_history_1.sqlite` | 提供轮次、状态、计时及活动。缺少此库时无法列出轮次 |
| `state_5.sqlite`、`session_index.jsonl` | 补充标题、项目和线程关系 |

## 常见问题

| 现象 | 处理方式 |
| --- | --- |
| 页面无法连接 | 检查终端打印的地址。端口被占用时用 `npm start -- --port 8766`。请通过 HTTP 地址访问 |
| 会话为空或不完整 | 选择「全部时间」并清除筛选，检查数据目录、读取权限和页面警告。不同 Codex 版本的数据库结构可能不同 |
| 压缩历史缺失 | 确认启动服务的终端可以运行 `zstd --version` |
| 最新轮次未出现 | 检查是否暂停同步。默认约每 5 秒检查一次，未写完的日志行将在后续同步中重试 |
| 改动未生效 | 修改前端或手册后重新构建并刷新，修改后端后重启服务 |

## 隐私

服务仅监听本机回环地址。避免将端口代理到公网。界面按需加载详情，基础脱敏可能遗漏敏感内容。CSV 包含真实标识符。提交问题时请使用模拟示例。用量统计不代表账单或剩余额度。
