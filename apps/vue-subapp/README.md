# 数据治理子应用

基于 **Vue 3 + TypeScript + Vite** 的微前端子应用，通过 Wujie 接入主应用。
应用内包含 Pipeline/算子画布、Pipeline 参数连线和 AI 聊天助手。

## 功能

- Pipeline 与算子库切换面板
- 在画布中拖入算子并编辑初始化参数、运行参数
- 节点连线、参数连线、选中删除和画布适配
- 加载并渲染 Pipeline 配置
- 通过 WebSocket 与 DataFlow AI 助手对话
- 保持用户会话和聊天历史
- 支持独立运行，也支持由 Wujie 基座挂载

## 技术栈

- Vue 3
- TypeScript
- Vite 5
- Vue Flow
- Fluent UI 组件：`@creatorsn/vfluent3`
- WebSocket：`ws`
- Markdown 渲染：`markdown-it`

## 目录结构

```text
apps/vue-subapp/
├── src/
│   ├── main.ts                         # 独立运行与 Wujie 生命周期入口
│   ├── App.vue                         # 子应用根组件
│   └── pipeline-operator-demo/
│       ├── index.vue                   # Pipeline 画布主页面
│       ├── api/mockApi.js              # Pipeline、算子 Mock API
│       ├── components/
│       │   ├── FlowNode.vue            # 算子节点
│       │   ├── SourceNode.vue          # 输入数据节点
│       │   ├── OperatorLibrary.vue     # 算子库面板
│       │   ├── PipelineList.vue        # Pipeline 列表
│       │   └── chatPanel/index.vue     # AI 聊天面板
│       ├── data/mockData.js            # Mock Pipeline 与算子数据
│       └── server/
│           ├── index.js                # 聊天服务入口
│           ├── chatServer.js           # WebSocket 与 HTTP 服务
│           ├── claude.js               # Claude CLI 子进程封装
│           ├── historyStore.js         # 用户聊天历史持久化
│           └── chatServer.test.js      # 聊天与历史测试
├── vite.config.ts
└── package.json
```

## 环境要求

- Node.js >= 18
- pnpm >= 8
- 需要 AI 聊天时，需安装并在 `PATH` 中提供 `claude` CLI

## 启动

在 monorepo 根目录安装依赖：

```bash
pnpm install
```

启动当前子应用及其 AI 聊天服务：

```bash
pnpm dev:vue
```

或者直接进入子应用目录：

```bash
cd apps/vue-subapp
pnpm dev
```

服务地址：

- Vite 页面：<http://localhost:8002>
- AI 聊天 WebSocket：`ws://localhost:8002/api/v1/agent/ws`
- 聊天后端直连：<http://127.0.0.1:3101>

启动主应用和所有应用：

```bash
pnpm dev
```

然后访问主应用：<http://localhost:8000>

## AI 聊天后端

`pnpm dev` 会同时启动：

1. Vite 子应用，监听 `8002`
2. Node.js 聊天服务，监听 `127.0.0.1:3101`

Vite 将 `/api/v1/agent/ws` 代理到聊天服务。聊天后端会调用 Claude CLI，
并将会话历史保存到：

```text
apps/vue-subapp/src/pipeline-operator-demo/server/data/chat-history.json
```

可通过环境变量覆盖配置：

| 环境变量 | 默认值 | 说明 |
| --- | --- | --- |
| `DATAFLOW_CLAUDE_CLI` | `claude` | Claude CLI 命令或可执行文件路径 |
| `DEMO_CHAT_HOST` | `127.0.0.1` | 聊天服务监听地址 |
| `DEMO_CHAT_PORT` | `3101` | 聊天服务端口 |

示例：

```powershell
$env:DATAFLOW_CLAUDE_CLI = "C:\Tools\claude.exe"
$env:DEMO_CHAT_PORT = "3101"
pnpm dev
```

聊天服务提供健康检查：

```text
GET http://127.0.0.1:3101/health
```

> 当前后端实现统一由 Claude CLI 提供回复；UI 中的 Agent 选择用于保留界面状态。

## Wujie 接入

子应用入口同时兼容独立运行和基座运行：

- 独立运行时直接执行 `createApp(App)` 并挂载到 `#app`
- Wujie 运行时暴露 `window.__WUJIE_MOUNT` 和 `window.__WUJIE_UNMOUNT`
- 生命周期由基座调用，不重复挂载应用

在主应用中注册子应用时使用：

```ts
{
  name: 'vue-subapp',
  url: 'http://localhost:8002',
  alive: true
}
```

生产构建的资源基础路径为 `/micro/vue-subapp/`，入口和静态资源应部署在该路径下。

## 构建与预览

构建子应用：

```bash
pnpm --filter vue-subapp run build
```

构建产物位于：

```text
apps/vue-subapp/dist/
```

预览构建产物：

```bash
pnpm --filter vue-subapp run preview
```

预览地址：<http://localhost:8002>

在生产部署中，需要确保 `/api/v1/agent/ws` 由反向代理转发到聊天服务。

## 测试

运行聊天服务测试：

```bash
cd apps/vue-subapp
node --test src/pipeline-operator-demo/server/chatServer.test.js
```

测试覆盖：

- 聊天历史持久化与校验
- Claude CLI 参数构造
- Claude 流式输出解析
- WebSocket 历史恢复、消息校验和流式响应
