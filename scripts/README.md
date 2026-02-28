# 脚本说明

本目录包含 Skills / Agents 所依赖的可执行脚本，需在**项目根目录**下运行（`node scripts/xxx.mjs`）。

## 环境要求

- Node.js（支持 ES modules）
- 小红书相关：Chrome（`channel: 'chrome'`），Playwright 安装见项目根 `npm install` 或 `pnpm install`
- 生图相关：`.env` 中 `GEMINI_API_KEY`；可选 `IMAGE_API=banana2` 使用 Nano Banana 2 模型

---

## 小红书发布与探索

| 脚本 | 说明 |
|------|------|
| **publish_xhs.mjs** | 批量发布：队列发布、`--creature=id`、`--login-only`、`--account=id` 等。依赖 `docs/creatures/images/index.json`（或自改 `INDEX_PATH`）和可选 `PUBLISH_QUEUE`。 |
| **xhs_read_comments.mjs** | 读评论：用户端笔记详情页抓评论 API + DOM。`--note=笔记id` 时从「我」页进入笔记。 |
| **xhs_explore_comments_step.mjs** | 探索 Step1：打开首页 → 点「我」→ 抓笔记列表，输出 `temp_assets/xhs_my_page.json`。 |
| **xhs_explore_comments_step2.mjs** | 探索 Step2：从 xhs_my_page 取笔记 → 从「我」页链接进详情 → 抓评论请求与 DOM，输出 `temp_assets/xhs_explore_note_detail.json`。 |
| **xhs_explore_notification.mjs** | 从「通知」进入，抓通知页内容；`--open-first-comment` 时打开第一条笔记并读评论。 |
| **xhs_creator_data.mjs** | 创作者平台拉取创作数据：打开 `creator.xiaohongshu.com/statistics/data-analysis`，抓请求与 DOM。 |
| **xhs_explore_comments.mjs** | 旧版探索：直接打开笔记详情并抓请求/DOM（易 404，建议用 step+step2）。 |
| **xhs_comments_test.mjs** | 测试创作者平台与用户端登录态是否通用。 |

**路径与登录**：  
- 发布/探索脚本使用 `.playwright-xhs-profile` 或 `temp_assets/xhs_storage_state.json`。  
- `publish_xhs.mjs` 内 `ROOT`、`INDEX_PATH`、`BASE`、`PUBLISH_QUEUE` 针对 creatures 项目；接入其它项目时需修改这些常量。

---

## 生图（Gemini / Nano Banana）

| 脚本 | 说明 |
|------|------|
| **generate_menna_lifestyle_api.mjs** | Gemini API 直连示例：参考图 + prompt，生成并保存。规则/agents 中提到的「参考脚本」指此类实现；模型可选 `gemini-2.5-flash-image` 或 `IMAGE_API=banana2` 时 `gemini-3-pro-image-preview`。 |
| **lifestyle_model_comparison.mjs** | 对比 2.5-flash 与 3-pro：同一提示词各生成一张，输出到 `temp_assets/model_comparison/comparison.html`。 |

Skills 中提到的 `scripts/generate_menna_batch3_api.mjs` 与 `scripts/update_images_index.mjs` 在原 creatures 仓库中；本仓库以 `generate_menna_lifestyle_api.mjs` 作为 API 调用参考，`update_images_index.mjs` 需从原项目拷贝或自实现。
