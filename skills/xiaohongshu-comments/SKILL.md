---
name: xiaohongshu-comments
description: 【第三级·小红书】读评论（用户端笔记详情）、探索评论（我页→笔记列表→详情抓 API/DOM）、通知页进入；回复评论的入口说明与当前能力边界。当用户要求「读评论」「看某笔记的评论」「从通知进评论」或了解如何回复评论时使用。
---

# 小红书评论与回复

**重要**：创作者后台（creator.xiaohongshu.com）**没有评论区**，看评论与回复评论均在**用户端** `www.xiaohongshu.com` 的笔记详情页下方进行。

---

## 1. 触发场景

- 用户说「读评论」「看某条笔记的评论」「从通知进评论」「评论怎么回复」
- 需要抓取某笔记的评论 API 或 DOM 做分析、备份或后续自动化

---

## 2. 读评论

- **脚本**：`skills/xiaohongshu-comments/scripts/xhs_read_comments.mjs`
- **方式**：在用户端笔记详情页，优先拦截评论 API（`edith.xiaohongshu.com/api/sns/web/v2/comment/page?note_id=xxx`），解析 `comments` 列表；未抓到 API 时用 DOM 选择器抽取评论文本。
- **用法**：
  - `node skills/xiaohongshu-comments/scripts/xhs_read_comments.mjs --note=笔记id`：自动从「我」页进入该笔记并抓评论（依赖或生成 `temp_assets/xhs_my_page.json`）
  - `node skills/xiaohongshu-comments/scripts/xhs_read_comments.mjs`：打开首页，用户手动点进笔记后按回车再抽评论
- **输出**：控制台打印评论列表（API 或 DOM 抽取）；评论相关数据可被脚本写入或由 Agent 从控制台/结果文件解析。

---

## 3. 探索评论（获取笔记列表与评论结构）

- **Step1**（我页 → 笔记列表）：`node skills/xiaohongshu-comments/scripts/xhs_explore_comments_step.mjs [--account=id]`  
  输出 `temp_assets/xhs_my_page.json`，供 Step2 或读评论使用 `--note` 时的默认笔记来源。
- **Step2**（笔记详情 → 评论 API/DOM）：`node skills/xiaohongshu-comments/scripts/xhs_explore_comments_step2.mjs [--note=id] [--account=id]`  
  从 xhs_my_page 取笔记或直接传 `--note=id`，打开详情并抓评论相关请求与 DOM，输出 `temp_assets/xhs_explore_note_detail.json`。
- **通知页**：`node skills/xiaohongshu-comments/scripts/xhs_explore_notification.mjs [--open-first-comment] [--account=id]`  
  从「通知」进入，抓通知内容；`--open-first-comment` 时打开第一条与笔记相关的通知并读该笔记评论。

---

## 4. 回复评论（当前能力边界）

- **入口**：用户端笔记详情页 `www.xiaohongshu.com/explore/<笔记id>`，评论区在笔记下方；每条评论可有「回复」入口。
- **当前**：项目内**暂无专用「回复评论」自动化脚本**。若需回复，需在用户端页面手动操作，或后续基于 Playwright 在笔记详情页定位评论并填写回复框后提交（需自行实现并注意平台规则）。
- 登录态与读评论共用：使用 `xhs_publish_image_text.mjs --login-only`（或 `--login-qr`）登录后，读评论脚本使用同一 profile 或 `temp_assets/xhs_storage_state.json`。

---

## 5. 登录态测试

- `node skills/xiaohongshu-comments/scripts/xhs_comments_test.mjs [--account=id]`：检测创作者平台与用户端是否均已登录，并提示「看/回评论在用户端笔记详情页」。

---

## 6. 相关资源

- **脚本**：本技能 `scripts/` 下 `xhs_read_comments.mjs`、`xhs_explore_comments_step.mjs`、`xhs_explore_comments_step2.mjs`、`xhs_explore_notification.mjs`、`xhs_comments_test.mjs`
- **登录**：`skills/xiaohongshu-login/SKILL.md`
