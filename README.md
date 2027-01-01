<img src="frontend/public/assets/tokenlens.svg" alt="TokenLens" width="64" align="right">

# TokenLens（透镜）

[English](README.en.md) · [使用手册](docs/GUIDE.md) · [配置与排查](docs/SETUP.md)

TokenLens 是一个本地 Codex 用量仪表盘。它只读已有的会话记录，无需 API Key。

- **查用量**　按项目、日期或模型比较 Token 消耗、缓存命中率和首 Token 延迟。
- **追任务**　从会话下钻到分支、轮次和单次模型请求，查看工具参数、耗时与结果。
- **做分析**　自选指标列，组合筛选并导出 CSV。支持中英文和深浅色模式。

## 快速启动

需要 Node.js 22.13+、npm、Python 3.11+ 和本地 Codex 历史。读取压缩日志还需 `zstd`。

```sh
npm ci
npm run build
npm start
```

`npm start` 只启动本地服务，不会自动打开浏览器。请保持终端运行，在浏览器地址栏输入下面的网址。

**默认访问地址**　`http://127.0.0.1:8765/`　[打开仪表盘](http://127.0.0.1:8765/)

下次启动只需运行 `npm start`，再访问同一网址。

**macOS 用户**也可双击 [启动 TokenLens.command](scripts/启动%20TokenLens.command)。启动器会在服务就绪后自动用系统默认浏览器打开仪表盘。

**指定其他数据目录（可选）**　默认读取 `~/.codex`。在 Bash 或 zsh 中，可用下面的命令替换上面的 `npm start`。将示例路径改为包含 `sessions/` 和 `thread_history_1.sqlite` 的目录。

```sh
CODEX_HOME="$HOME/codex-work" npm start
```

此设置仅对本次启动生效。服务已运行时，先按 Ctrl+C 停止，再用新路径启动。

TokenLens 在你的电脑上处理所有数据。它不会将任何数据上传到外部服务器。

## 开发

运行 `npm test` 执行单元测试。构建后可用 `npm run test:browser` 在 Chrome 中验证交互。两者均使用模拟数据。

[开发指南](AGENTS.md) · [需求与统计口径](docs/REQUIREMENTS.md)

## 许可证

TokenLens 采用 [MITNC 1.1（MIT + No Capture）](LICENSE)。除协议列明的排除对象外，用户可按条款使用、修改、分发和商用。分发时须保留版权声明和完整许可证。
