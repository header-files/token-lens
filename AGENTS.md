# TokenLens 开发指南

适用于整个仓库。TokenLens（透镜）用 Python 标准库读取 Codex 本地记录，React 和 TypeScript 负责筛选、统计与展示。命令均从仓库根目录运行。先按任务定位入口，统计定义查 [指标手册](docs/GUIDE.md)，产品范围查 [需求文档](docs/REQUIREMENTS.md)。

## 开始工作

- Node.js 22.13+、npm、Python 3.11+。用 `npm ci` 安装锁定依赖。压缩日志需要 `zstd`。浏览器测试使用本机 Chrome。
- `npm run build` 先检查 TypeScript，再由 Vite 将 `frontend/` 和两份手册打包到根目录的 `dist/`。这是生成目录，每次构建会清空。
- `npm start` 等价于 `python3 -m backend.server`，默认访问 [本机服务](http://127.0.0.1:8765/)。修改前端或手册后重新构建并刷新，后端改动需重启。单独启动 Vite 无法提供历史接口。
- 自动化验证优先用下方模拟测试。如需手动检查空状态，可用 `CODEX_HOME="$(mktemp -d)" npm start -- --port 8766` 启动独立实例。

## 按任务找代码

| 要改什么 | 首先查看 | 相关逻辑 |
| --- | --- | --- |
| 日志格式、增量更新、线程归属 | [backend/reader.py](backend/reader.py) | `Log.consume/read` 解析用量，`Reader._threads` 关联投影，`_owned_turns` 优先选取祖先线程的记录，`snapshot` 用同一投影生成统计和详情 |
| 单次响应、工具正文和脱敏 | [backend/inspection.py](backend/inspection.py) | `exchange` 按用量事件分段，`activity` 按类型取字段，`clean` 限长与脱敏。入口为 `Reader.inspect` |
| HTTP 路由、缓存、启动 | [backend/server.py](backend/server.py) | `Handler.serve` 校验请求及静态文件，`Store` 串行访问 Reader 并缓存快照 |
| 导航、日期、全局筛选、侧栏 | [frontend/src/main.tsx](frontend/src/main.tsx) | `useSnapshot` 轮询，`App` 管理页面和详情栈，`View` 把筛选结果及跳转回调传给子页面 |
| 新增指标、趋势或导出列 | [data.ts](frontend/src/data.ts) → [views.tsx](frontend/src/views.tsx) → [charts.tsx](frontend/src/charts.tsx) | 检查类型、`sum`、`buckets`、`csv`，同步逐轮表和根轮次表。通用表格见 `ui.tsx`，选列见 `metrics.tsx` |
| 活动时间线、响应和关联轮次 | [detail.tsx](frontend/src/detail.tsx) → [inspection.tsx](frontend/src/inspection.tsx) | 前者管理标签页和轮次摘要，后者展开后才请求内容 |
| 主题、翻译和偏好 | [i18n.ts](frontend/src/i18n.ts) · [style.css](frontend/src/style.css) | `Preferences.tsx`、`storage.ts`、`english.ts`、`detail-en.ts` 和对应组件样式均在 `frontend/src/` |
| 安装与启动器 | [package.json](package.json) · [macOS 启动器](scripts/启动%20TokenLens.command) | 脚本从自身位置定位根目录。改命令、端口或构建位置时同步中英文启动文档 |

## 数据流和约束

1. 数据目录由 `CODEX_HOME` 指定，默认 `~/.codex`。文件与作用见 [配置说明](docs/SETUP.md)。SQLite 使用只读连接。数据库、日志、正文和用户配置不得写入仓库或测试样例。
2. 页面每约 5 秒请求 `GET /api/snapshot`。所有 API 请求携带 `X-TokenLens: 1`。快照包含会话、线程、轮次、警告与版本，ETag 未变返回 304。调整字段时同时检查 Python 生产端及 `data.ts` 类型。
3. 先取快照，再读 `/api/turn/{id}` 的活动摘要和用量。展开后才读同一路径下的 `item/{ordinal}` 或 `response/{responseId}`。保持归属校验、Host 和来源校验、回环监听及静态资源白名单。日志内容以纯文本显示，内部指令和私有推理正文不进入响应。
4. 会话、线程、日志投影和轮次 ID 不可混用。按轮次 ID 去重继承记录，按响应 ID 去重用量。轮次采用最后有效的 `turn_token_usage`，单次响应用 `usage`。不要累加累计快照。输入包含缓存读，输出包含推理输出。命中率只用两项均有记录的轮次，按合计数相除。零与缺失分开处理。
5. 时间戳和耗时在前端以毫秒计，按本地轮次开始日期归组。筛选、图表和 CSV 共享匹配轮次。CSV 保持公式前缀防护，排除会话正文、命令和工具输出。
6. 中文列名还用作排序和持久化标识。只翻译显示文本，重命名存储键时处理旧值。保持用户原文、模型名及 ID。主题颜色优先使用 CSS 变量，检查深浅色、英文长标签和窄屏。
7. [中文手册](docs/GUIDE.md) 与 [英文手册](docs/GUIDE.en.md) 被 `GuidePanel.tsx` 作为原文导入。`guide.ts` 按二级标题、简介和两列表格解析，章节按顺序配对。同步增删章节和行，避免表格正文包含竖线。改页面名称还要检查帮助入口。

## 验证改动

| 改动 | 命令及覆盖范围 |
| --- | --- |
| Python | `npm run test:backend` 测试读取、压缩、追加、详情隔离和 HTTP 边界。未安装 zstd 时压缩测试会跳过 |
| 前端统计、CSV 或文档 | `npm run test:frontend` 测试合成轮次、手册结构、链接和锚点。Node 直接加载的本地 TypeScript 模块需带 .ts 后缀 |
| 常规提交 | `npm test` 运行以上两组，再用 `npm run build` 检查类型和打包 |
| 页面或前后端联动 | 构建后运行 `npm run test:browser`。[测试入口](tests/run_browser.py) 用 [模拟历史](tests/fixtures.py) 和随机回环端口执行 `tests/browser/` 下的三组 Playwright 测试。无需个人账户或正在运行的服务。设置 `LENS_SHOTS=1` 可在 `test-results/` 留存模拟截图 |

## 提交前

- 仅在明确需要核验真实历史时使用 [本地审计](scripts/audit_local.py)。`python3 -m scripts.audit_local --record` 将当前截止时间和聚合值写入已忽略的 `.local/audit.json`，不覆盖旧基线。省略参数按相同截止时间复查。历史变更也可能造成差异。
- 检查 `git status --short --untracked-files=all` 和 `git diff --cached`。避免提交个人路径、账户信息、真实 ID、会话、导出物、截图或固定使用量。更新功能时同步相关测试及中英文手册。变更入口或目录时同步本文。
