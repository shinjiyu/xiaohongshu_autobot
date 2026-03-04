# xiaohongshu_autobot

Skills 与脚本：小红书自动化（登录、发布、评论、创作数据），用于 Cursor 复用。

## 目录结构

| 目录 | 说明 |
|------|------|
| **skills/** | Cursor Skills（小红书发布、评论、统计） |
| **scripts/** | 脚本索引与运行说明（实际脚本在各技能目录 `skills/<名>/scripts/`） |

## 内容概览

### 技能体系（三级）

- **docs/SKILLS_STRUCTURE.md** — 第一级 Playwright 约束 → 第二级 页面自探索 → 第三级 小红书具体技能。发布直接走脚本，无需发布子代理。

### 小红书运营（第三级 Skills + 脚本）

- **skills/README.md** — 技能总览与能力检查清单。
- **.cursor/skills/playwright-constraints/** — 【第一级】有头、不下载浏览器、profile/多开、data URL 提取等。
- **.cursor/skills/explore-ui-to-script/**、**dom-self-explore/** — 【第二级】页面自探索流程与模式。
- **skills/xiaohongshu-login/** — 登录：双站、扫码、storage state。
- **skills/xiaohongshu-publish/** — 发布工作流：脚本 `xhs_publish_image_text.mjs`、`xhs_publish_longform_test.mjs`，故障排除。
- **skills/xiaohongshu-comments/** — 读评论、探索、通知页；回复入口说明。
- **skills/xiaohongshu-creator-stats/** — 创作者平台创作数据。

## 使用说明

- 将本仓库 **skills** 拷贝到你的项目（如 `.cursor/skills`），或通过 Cursor Skill 配置引用。发布通过技能 + 脚本完成，无 agents/rules。
- **脚本**：各技能脚本位于 `skills/<技能名>/scripts/`，在项目根执行 `node skills/<技能名>/scripts/xxx.mjs`。详见 `scripts/README.md`。
- `xhs_publish_image_text.mjs` 依赖发布队列与 `docs/creatures/images/index.json`（或自改路径）。

## 来源

整理自 [creatures](https://github.com/shinjiyu/creatures) 等仓库的小红书自动化能力；agents 与 rules 已收敛为 skills + 脚本。
