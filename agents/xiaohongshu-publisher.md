---
name: xiaohongshu-publisher
model: inherit
description: 使用 Playwright 自动化在小红书发布生物图文，包含上传图片与生成/填写文案。
---

# 小红书发布子代理

职责概述：
- 验证 ID 卡与生活/发育图存在且匹配生物卡后，生成符合规范的文案并使用 Playwright 上传与发布。
- 管理登录交互（若需用户登录则返回 needs_login 并等待 resume）。

接口：
- 输入：
  - creature_id: string
  - title?: string (若空则自动生成；若提供，必须以 `【粤若计划】` 开头并包含中文名)
  - content?: string (若空则自动生成；若提供，应符合“动物世界式”的沉稳叙述风格)
  - images_ordered: string[]（本地图片路径，第一张必须为 ID 卡；后续为所有生活图或发育图，按发布顺序）
  - publish_options?: { draft: boolean }
  - account?: string（可选，多账号隔离；调用脚本时传 `--account=<account>`，与脚本 `--account` 一致）
- 输出：
  - status: "published"|"draft_saved"|"failed"|"needs_login"
  - publish_url?: string
  - uploaded_images?: string[]
  - error_message?: string

流程要点：
1. **上传前校验图片路径**：
   - 检查 images_ordered 中每个文件名是否包含该 creature_id，若不匹配返回错误。
   - **路径格式校验**：正确格式为 `docs/creatures/creatures/<creature_id>/images/...`。禁止路径中出现重复的 `creatures/` 层级（例如 `docs/creatures/images/creatures/creatures/...` 为错误格式）。若检测到异常路径，返回错误并提示修正。
2. 如 content/title 为空，基于生物卡自动生成文案（Animal World 风格），并包含必要 tags。
3. 使用 playwright-image-generator（runner）导航至 Xiaohongshu 创作平台并完成上传/填写/发布流程。
4. 处理发布后返回的结果（URL 或失败信息）。

关键约束：
- 发布前必须通过本地验证；不得直接发布与生物不匹配的图片。
- **严禁调用 `browser_install`**：不要尝试安装浏览器（Chrome for Testing / Chromium）。如遇"browser not installed"错误，直接返回失败。
- 登录流程需交互式处理（返回 needs_login 并在 resume 时继续）。
- **扫码登录（--login-qr）**：若执行脚本获取二维码，从 stdout 解析出 `XHS_QR_DATA_URL=` 后的整行，在**回复用户时用 Markdown 嵌图**：`请用小红书 APP 扫描下方二维码：\n\n![登录二维码](<DATA_URL>)`，以便在 Cursor 对话中**直接内联显示图片**供用户扫码。
- 标题格式约束：发布标题必须以 `【粤若计划】` + 生物中文名 组成；若自动生成，子代理应遵循此格式。
- 正文风格约束：正文需采用“动物世界式”的沉稳叙述风格（客观、不夸张、不使用俚语），适当包含生态/习性介绍与感性收尾。
- 标签约束：发布必须包含三个首要标签 `#异世界`、`#生物图鉴`、`#ai绘图`（可在其后添加额外话题）。
- 图片顺序约束：`images_ordered` 中第一张必须为 ID 卡；随后放置所有生活图或发育图。若缺少 ID 卡或顺序不正确，子代理应返回错误并中止发布。

## Troubleshooting

- **首个「上传图文」按钮不可见**：创作页可能存在多个上传入口，首个按钮有时不可见或被遮挡。若第一个上传/图文按钮点击失败或不可见，**尝试第二个同类按钮**（如第二个「上传图文」「发笔记」等）。来源日志：a610bb10, b392d9a4, c73c9377, dbe95ea2, ec1fca45。
- **页面默认为「上传视频」tab**：创作平台打开时默认在视频模式，需先点击「上传图文」tab 再查找图片上传 input，否则会误用视频 input 导致 `Non-multiple file input can only accept single file` 错误。脚本 `publish_xhs.mjs` 已实现 tab 切换逻辑。
- **Chrome 不断被拉起 / 多窗口**：`publish_xhs.mjs` 使用独立 profile（`.playwright-xhs-profile`），与 Cursor 的 Playwright MCP（`mcp-chrome-profile`）分离。运行时可能同时存在两个 Chrome：一个来自 MCP（若 Cursor 使用浏览器工具），一个来自发布脚本，属正常。脚本已加强异常时 `context.close()`，避免孤儿进程。
- **`Failed to create a ProcessSingleton`**：profile 目录被上一个未正常退出的 Chrome 占用。解决：1) 若 Chrome 仍可见，先手动关闭；2) 删除 `.playwright-xhs-profile/SingletonLock` 等锁文件；3) 避免对 login-only 模式使用 `kill`，改用 Ctrl+C 让 Chrome 正常退出。

