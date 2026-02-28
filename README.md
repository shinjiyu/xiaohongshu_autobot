# xiaohongshu_autobot

Skills、Rules 与 Subagent 定义：来自 [creatures](https://github.com/shinjiyu/creatures) 项目的小红书自动化与 Nano Banana（Gemini 生图）相关能力整理，用于 Cursor / Agent 复用。

## 目录结构

| 目录 | 说明 |
|------|------|
| **skills/** | Cursor Skills（小红书发布、生活图生成技巧等） |
| **rules/** | Cursor Rules（生图方式偏好、Nano Banana / Gemini API） |
| **agents/** | Subagent 定义（小红书发布子代理、ID 卡/生活图生图子代理等） |
| **scripts/** | Skills/Agents 依赖的可执行脚本（发布、读评论、探索、创作数据、生图示例） |

## 内容概览

### 小红书相关

- **skills/xiaohongshu-publish/** — 小红书发布工作流：触发场景、发布规范（标题/正文/标签/图片顺序）、主流程与子代理分工、故障排除。
- **skills/xiaohongshu-publish/reference.md** — 路径格式、队列与脚本用法、多账号、登录方式、可迁移性。
- **agents/xiaohongshu-publisher.md** — 发布子代理：Playwright 上传与发布、登录交互、Troubleshooting。

### Nano Banana / 生图相关

- **rules/creature-image-generation-preference.mdc** — 生物图片生成方式偏好：API 直连（Gemini/Banana2）、模型切换（`IMAGE_API=banana2`）、调用链路、路由决策、禁止方式、Prompt 与世界观约束。
- **skills/lifestyle-image-generation-lessons/SKILL.md** — 生活图生成技巧：ID 必传、强视角、Banana2 模型、器官数量约束、禁止图中文字。
- **agents/creature-lifestyle-growth-image-generator.md** — 生活图/发育图生成子代理（Banana2 / Gemini API 直连）。
- **agents/creature-id-card-generator.md** — ID 卡生成子代理（Gemini API）。
- **agents/creature-id-image-generator.md** — 仅 ID 卡图片生成的子代理（Gemini API）。
- **agents/playwright-image-generator.md** — 已废弃，仅作 API 失败时的最终回退。

## 使用说明

- 将本仓库 **skills**、**rules**、**agents** 拷贝到你的项目对应位置（如 `.cursor/skills`、`.cursor/rules`、`.cursor/agents`），或通过 Cursor 的 Skill/Rule/Agent 配置引用。
- **脚本**：本仓库已包含 `scripts/` 目录（`publish_xhs.mjs`、xhs 探索/读评论/创作数据、生图示例等），在项目根执行 `node scripts/xxx.mjs`。详见 `scripts/README.md`。
- `publish_xhs.mjs` 依赖发布队列与 `docs/creatures/images/index.json`（或自改路径）；生图依赖 `.env` 中 `GEMINI_API_KEY` 及可选 `IMAGE_API=banana2`。

## 来源

整理自 [creatures](https://github.com/shinjiyu/creatures) 仓库中的：

- `.cursor/skills/xiaohongshu-publish/`
- `.cursor/skills/lifestyle-image-generation-lessons/`
- `.cursor/rules/creature-image-generation-preference.mdc`
- `.cursor/agents/xiaohongshu-publisher.md`
- `.cursor/agents/creature-lifestyle-growth-image-generator.md`
- `.cursor/agents/creature-id-card-generator.md`
- `.cursor/agents/creature-id-image-generator.md`
- `.cursor/agents/playwright-image-generator.md`
