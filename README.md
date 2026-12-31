<div align="center">

# llm-cost-watch

**零依赖的中英双语 Token 与大模型 API 成本估算 CLI**

在提交超长上下文或批量运行 Agent 之前，一键估算文件、目录或标准输入在主流国内外大模型（DeepSeek / Qwen / GLM / Gemini / GPT / Claude）下的 Token 占用、上下文窗口占比与费用。

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A520-339933)](https://nodejs.org/)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-0-e62845)](./package.json)

</div>

---

## 特性

- **零外部依赖**：纯 Node.js 标准库实现，秒级启动，无需安装庞大原生分词器即可快速估算。
- **中文与代码友好**：区别于粗暴的 `chars / 4`，独立加权统计 CJK 字符、英文标识符、数字与代码符号。
- **多维度对比**：同时输出上下文窗口占用进度条、缓存命中折算（`--cache`）、USD / CNY 币种切换，支持 `table`、`markdown`、`json` 三种输出格式。
- **灵活价格源**：内置主流国内外模型参考价，支持 `--pricing custom.json` 自定义价格表；实时价格与模型动态可查阅 [iwantaito.top](https://iwantaito.top)。

## 快速使用

```bash
# 估算整个代码仓库的上下文占用与费用（人民币显示）
node ./bin/llm-cost-watch.mjs ./src --currency cny --out 2000

# 只筛选 DeepSeek 与 Gemini，并按 70% Prompt Cache 命中率估算
node ./bin/llm-cost-watch.mjs ./docs --models deepseek,gemini --cache 0.7

# 从管道估算单条 Prompt，并输出 Markdown 表格
cat prompt.md | node ./bin/llm-cost-watch.mjs --format markdown
```

## 参数说明

| 参数 | 说明 | 默认值 |
| --- | --- | --- |
| `--out <tokens>` | 预估输出 Token 数 | `1000` |
| `--cache <0..1>` | Prompt Cache 命中比例 | `0` |
| `--currency <usd\|cny>` | 计价币种 | `usd` |
| `--models <list>` | 按模型名或厂商逗号过滤 | 全部内置模型 |
| `--ext <list>` | 扫描目录时仅统计指定扩展名 | 全部非二进制文件 |
| `--pricing <file>` | 自定义模型价格 JSON 文件 | 内置价格表 |
| `--format <table\|markdown\|json>` | 输出格式 | `table` |

## 测试

```bash
npm test
```

## 许可证

[MIT](./LICENSE)
