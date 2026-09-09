# deepseek-hud

**Claude Code 实时状态栏插件** — 在终端底部显示上下文使用率、当前目录、模型名称和 DeepSeek API 余额。

```
[deepseek-v4-pro]       │  my-project/src
ctx ██████░░░░ 45% 1M   │  bal ¥40.36
```

---

## 特性

- **上下文进度条** — 实时显示上下文窗口占用百分比 + 窗口大小（如 `1M`），颜色分级提醒（绿 < 70% / 黄 70-84% / 红 ≥ 85%）
- **智能模型名解析** — 6 级级联回退：config 覆盖 → 环境变量 → settings.json → settings.env → stdin → `?`，自动剥离上下文后缀（`[1m]`/`[256k]`）
- **DeepSeek 余额查询** — 启动时从文件缓存立即恢复余额（2 小时有效），仅在活跃对话期间按需刷新，空闲时回退到 5 分钟间隔重试
- **轻量无依赖** — 纯 Node.js 内置模块，零运行时依赖
- **可配置** — 路径深度、模型名覆盖、余额开关、缓存 TTL 均可自定义

---

## 安装

### 前置要求

- Node.js 18+（内置 `fetch` 支持）
- Claude Code
- DeepSeek API Key

### 步骤

```bash
# 1. 克隆仓库
git clone https://github.com/BLYHFL/ccplugin-deepseek-hud.git
cd ccplugin-deepseek-hud

# 2. 安装依赖（仅需 TypeScript 编译）
npm install

# 3. 编译
npm run build

# 4. 配置 Claude Code 插件
# 将 .claude-plugin/ 注册到 Claude Code 的插件目录
```

### 配置 API Key

通过环境变量设置（推荐）：

```bash
export DEEPSEEK_API_KEY="sk-xxxxxxxxxxxxxxxx"
```

或通过配置文件 `~/.claude/plugins/deepseek-hud/config.json`：

```json
{
  "apiKey": "sk-xxxxxxxxxxxxxxxx",
  "balanceCacheTtl": 60,
  "pathLevels": 2,
  "showModel": true,
  "showBalance": true
}
```

---

## 使用

插件会在 Claude Code 会话期间自动激活，在终端底部输出两行状态信息。

### 输出格式

```
行 1: [模型名称]     │  当前目录
行 2: ctx ██████░░░░ 使用率% 上下文窗口  │  bal 余额
```

### 示例

```
[deepseek-chat]          │  my-project/src/components
ctx ████████░░ 78% 256K  │  bal ¥36.52
```

- **模型名** — 当前会话使用的模型（粗体高亮），支持 6 级级联回退解析
- **目录** — 当前工作目录最后 N 级（可配置 1-3 级，亮青色）
- **上下文条** — 10 格进度条 + 百分比 + 上下文窗口大小（如 `1M`/`256K`），颜色随使用率变化
- **余额** — DeepSeek 账户余额，仅在启用时显示

---

## 配置项

| 参数 | 默认值 | 说明 |
|------|--------|------|
| `balanceCacheTtl` | `60` | 余额缓存时间（秒），活跃对话期间按此间隔刷新 |
| `pathLevels` | `2` | 目录显示层级数（1-3） |
| `showModel` | `true` | 是否显示模型名称 |
| `showBalance` | `true` | 是否显示余额信息 |
| `modelName` | — | 强制覆盖显示的模型名称 |
| `balanceApiBase` | `https://api.deepseek.com` | 余额 API 地址 |
| `apiKey` | — | DeepSeek API Key（优先读取文件配置，其次环境变量） |
| `provider` | `auto` | 强制指定供应商：`deepseek` / `glm`；默认根据 `ANTHROPIC_BASE_URL` 自动检测 |
| `showQuota` | `true` | 是否显示 GLM 编码套餐额度（5小时/7天窗口） |
| `quotaCacheTtl` | `120` | GLM 额度缓存时间（秒） |
| `quotaApiBase` | `https://open.bigmodel.cn` | GLM 额度 API 地址 |
| `glmApiKey` | — | 智谱 API Key（默认读取 `ANTHROPIC_AUTH_TOKEN`） |

### GLM（智谱编码套餐）支持

当 `ANTHROPIC_BASE_URL` 指向 `open.bigmodel.cn` 或 `api.z.ai`（如 cc-switch 路由到智谱）时，
状态栏自动切换为 GLM 模式：余额一栏替换为编码套餐额度，格式与 cc-switch 一致：

```
ctx ██████░░░░ 45% 1M  │  5h: 1% ⓘ4h56m  │  7d: 29% ⓘ23h8m
```

额度通过智谱监控接口查询（API Key 直接放入 Authorization，不带 Bearer 前缀），
`unit:3` 为 5 小时滚动窗口，`unit:6` 为 7 天窗口，`ⓘ` 后为距下次重置的倒计时。

### 环境变量

| 变量 | 用途 |
|------|------|
| `DEEPSEEK_API_KEY` | DeepSeek API 密钥（主要） |
| `ANTHROPIC_AUTH_TOKEN` | 回退 API 密钥 |
| `DEEPSEEK_HUD_DEBUG=1` | 启用调试日志（写入 `/tmp/deepseek-hud.log`） |

---

## 开发

```bash
# 监听模式编译
npm run watch

# 源码目录
src/
├── index.ts          # 入口 + 主循环
├── config.ts         # 配置加载 + 模型名6级级联解析
├── balance.ts        # 余额获取 + 缓存
├── stdin.ts          # 标准输入解析
├── types.ts          # 类型定义
└── render/
    ├── index.ts      # 渲染编排
    ├── bar.ts        # ANSI 颜色 + 进度条
    └── lines.ts      # 状态行合成
```

---

## 技术架构

```
Claude Code  →  stdin (JSON, ~300ms)  →  parseStdin()
                                              │
                                     prefetchBalance()      ←  启动：从文件缓存恢复，无缓存则拉取一次
                                              │
                                     resolveModelName()     ←  6级级联回退解析模型名
                                              │
                                     hasContextActivity()   ←  检测活跃对话
                                              │
                                     getCachedBalance()     ←  按需刷新余额
                                              │
                                     renderStatusline()     →  stdout (2行 HUD)
```

- **启动预加载** — 启动时优先从文件缓存恢复余额；若无缓存则拉取一次，保证首行即显示真实余额
- **按需刷新** — 仅当对话活跃、输入变化、且缓存过期时才请求 API
- **空闲降级** — 连续 10 秒无输入变化即视为空闲，停止刷新；失败后空闲态以 5 分钟间隔重试
- **模型名解析** — config → ANTHROPIC_MODEL 环境变量 → settings.json → settings.env → stdin → `?`，自动剥离 `[1m]`/`[256k]` 后缀

---

## License

MIT
