

Based on the code map analysis, I've identified this is a Node.js CLI tool for monitoring DeepSeek API balance in real-time. Now I'll create a comprehensive README.md file:

# ccplugin1-deep-seekbalance

DeepSeek API 余额实时显示 HUD 工具

## 项目简介

这是一个用于在终端中实时显示 DeepSeek API 账户余额的 HUD（抬头显示器）工具。它通过读取 DeepSeek API 的账户信息，实时监控你的 API 使用配额和剩余额度，并以可视化的方式在终端中展示。

## 功能特性

- **实时余额查询**：自动获取 DeepSeek API 账户余额信息
- **缓存机制**：本地缓存余额数据，减少 API 请求频率
- **可视化进度条**：使用进度条直观显示配额使用情况
- **颜色区分**：根据余额百分比自动切换颜色（绿色→黄色→红色）
- **环境变量配置**：支持通过环境变量配置 API Key
- **文件配置支持**：支持从配置文件读取自定义设置

## 核心模块

| 模块 | 说明 |
|------|------|
| `src/balance.ts` | API 余额获取与缓存管理 |
| `src/config.ts` | 配置加载与环境变量处理 |
| `src/index.ts` | 主程序入口与渲染循环 |
| `src/render/` | 终端 UI 渲染组件 |
| `src/types.ts` | TypeScript 类型定义 |

## 安装

```bash
npm install
```

## 编译

```bash
npm run build
```

或使用 ts-node 直接运行：

```bash
npx ts-node src/index.ts
```

## 使用方法

### 配置 API Key

你可以通过以下任一方式配置 DeepSeek API Key：

**方式一：环境变量（推荐）**

```bash
export DEEPSEEK_API_KEY=your_api_key_here
```

**方式二：配置文件**

在项目根目录创建 `config.json` 文件：

```json
{
  "apiKey": "your_api_key_here"
}
```

### 运行程序

```bash
node dist/index.js
```

或直接在源码目录运行：

```bash
npx ts-node src/index.ts
```

## 输出示例

程序运行时会在终端中显示类似以下的余额信息：

```
DeepSeek API 余额: ████████░░ 80% 剩余
API Quota: $10.00 / $12.50
```

进度条会根据余额百分比自动调整：
- 绿色 (>50%): 余额充足
- 黄色 (20%-50%): 余额偏低
- 红色