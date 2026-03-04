# 小红书发布 · 参考

## 通用发布工作流（不绑业务）

- **探索结论**：`skills/xiaohongshu-publish/docs/generic-publish-workflow.md` — 有哪几种发布形式（上传图文 / 上传视频 / 写长文）、第一种「上传图文」的操作顺序与通用化要点；探索时不真实发布。
- **探索脚本**：`node skills/xiaohongshu-publish/scripts/xhs_explore_publish_forms.mjs`（输出 `temp_assets/xhs_publish_forms_explore.json` 与截图）。

## 路径与登录态

- 图片路径相对于**项目根**；脚本或子代理内会转为绝对路径再上传。
- 登录态：使用 `node skills/xiaohongshu-login/scripts/xhs_login.mjs` 完成**双站登录**后，会保存到 `temp_assets/xhs_storage_state.json`；发布/读评论/创作数据脚本优先加载该文件，无则使用 `.playwright-xhs-profile`。

## 脚本用法（发布）

- `node skills/xiaohongshu-publish/scripts/xhs_publish_image_text.mjs`：按项目内队列发布（若有）。
- `node skills/xiaohongshu-publish/scripts/xhs_publish_image_text.mjs --dry-run`：只生成文案不发布。
- `node skills/xiaohongshu-publish/scripts/xhs_publish_image_text.mjs --login-only`：仅打开创作者站登录（不推荐；推荐用本仓库登录技能脚本做双站登录）。

## 子代理委派参数建议

```text
images_ordered: string[]   // 图片路径（项目根相对）
title?: string
content?: string
publish_options?: { draft: boolean }
```

## 输出含义

- `published`：已发布。
- `draft_saved`：已存草稿。
- `needs_login`：需先运行登录工作流。
- `failed`：见 `error_message`。

---

## 可迁移性（Windows / OpenClaw）

- **登录态位置**：Chrome 持久化 profile 在 `.playwright-xhs-profile`；登录脚本还会导出到 `temp_assets/xhs_storage_state.json`。
- **迁移**：拷贝 `temp_assets/xhs_storage_state.json` 或整个 `.playwright-xhs-profile` 到新环境同路径即可复用。`xhs_storage_state.json` 含敏感会话，应加入 `.gitignore`。
- **环境**：需安装 Chrome；登录与发布均为有头浏览器，Windows/OpenClaw 需有可见桌面或远程桌面。
