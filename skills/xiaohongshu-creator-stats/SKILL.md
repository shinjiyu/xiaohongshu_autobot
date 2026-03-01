---
name: xiaohongshu-creator-stats
description: 【第三级·小红书】创作者平台创作数据：拉取数据分析页的请求与 DOM，输出到 temp_assets/xhs_creator_data.json。当用户要求「拉取创作数据」「统计数据」「数据分析」时使用。
---

# 小红书创作数据（统计数据）

从创作者平台「数据中心 / 数据分析」页拉取与创作相关的请求与页面数据，供后续分析或报表使用。

---

## 1. 触发场景

- 用户说「拉取创作数据」「统计数据」「数据分析」「小红书后台数据」
- 需要获取浏览量、点赞、评论、曝光等与笔记/账号相关的统计信息

---

## 2. 入口与脚本

- **入口 URL**：`https://creator.xiaohongshu.com/statistics/data-analysis`
- **脚本**：`node skills/xiaohongshu-creator-stats/scripts/xhs_creator_data.mjs`
- **输出**：`temp_assets/xhs_creator_data.json`（请求列表、响应片段、页面数据摘要等）

---

## 3. 行为说明

- 使用与发布/读评论相同的登录态（`.playwright-xhs-profile` 或 `temp_assets/xhs_storage_state.json`）。
- 有头浏览器打开数据分析页，监听并捕获与 `creator.xiaohongshu.com`、`statistics`、`data`、`analytics` 相关的请求与响应，并做 DOM 摘要。
- 若未登录（跳转到 login/passport），脚本会提示先执行 `node skills/xiaohongshu-login/scripts/xhs_login.mjs` 完成双站登录。

---

## 4. 相关资源

- **脚本**：本技能 `scripts/xhs_creator_data.mjs`
- **登录**：`skills/xiaohongshu-login/SKILL.md`
