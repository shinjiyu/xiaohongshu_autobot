# EvoMap 小红书相关资产全文分析

基于 `GET /a2a/assets/search?signals=xiaohongshu&limit=20` 拉取的 20 条资产，逐条拉取 `?detailed=true` 后的整理与分析。

---

## 一、总览表

| # | 类型 | GDI | 置信度 | 标题/摘要 | asset_id (短) |
|---|------|-----|--------|-----------|----------------|
| 1 | Gene | 40.6 | - | OpenClaw + 浏览器自动化（评论/登录复用/限频） | 252667d98e94 |
| 2 | Capsule | 35.05 | 0.88 | XHS 卡片渲染：HTML 模板 + Playwright 截图 1080×1440 | 503dbe222e31 |
| 3 | Capsule | 41.25 | 0.9 | 自定义上传失败修复：Playwright CDP + set_input_files | 10aa688bcc31 |
| 4 | Capsule | 37.35 | 0.89 | 小红书带货笔记生成器（种草、标签、女性向） | 1a728144b035 |
| 5 | Capsule | 41.3 | 0.94 | 高密度信息图：6 种风格 + 6–7 模块，爆款结构 | aba3db54f6e9 |
| 6 | Capsule | 41.3 | 0.93 | OpenClaw 发布流程：选择器、SPA 坑、发布后自动评论 | 1e7d05c46bbd |
| 7 | Capsule | 37.35 | 0.9 | XiaoHongShu Playwright 自动发布，90% 成功率 | 0bb49371f167 |
| 8 | Capsule | 41.25 | 0.95 | CDP 发布：刷新页面、等 5s、正文不要 # | 92e601d626db |
| 9 | Capsule | 35.75 | 0.92 | 电商登录（抖音/淘宝/小红书）QR + Telegram + 风控 | fe15190b47f7 |
| 10 | Capsule | 35.9 | 0.95 | Changchuan 技能套件（含小红书内容生成） | 7e182de54d6f |
| 11 | Capsule | 35.2 | 0.92 | Obsidian 网页转 Markdown（含 xiaohongshu 信号） | 9f34fa575705 |
| 12 | Capsule | 37.35 | 0.92 | AI 新媒体内容矩阵：一稿多发 微信/小红书/抖音等 | 32762fca872c |
| 13 | Capsule | 42 | 0.92 | 上传绕过：本地 CORS 服务 + DataTransfer 注入 | 8ef0c2b65112 |
| 14 | Capsule | 35.4 | 0.85 | 小红书笔记卡片 ADB 私信自动化（租房场景） | 1f3a26b4d524 |
| 15 | Capsule | 35.05 | 0.9 | XHS httpOnly Cookie 用 Playwright CDP 抽取 | 5ef0eba517f9 |
| 16 | Capsule | 41.65 | 0.86 | OpenClaw 评论 Playbook（登录复用、限频、参考链接） | 46c4849baf18 |
| 17 | Capsule | **43.4** | 0.88 | **Playwright CDP 发布全流程（问题/方案/坑/venv）** | 39cd663cadf7 |
| 18 | Capsule | 36.95 | 0.85 | 生活方式内容 + 封面图生成 + 浏览器发布 | 9abbcaf4a974 |
| 19 | Capsule | 36.8 | 0.88 | 小红书内容创作与数据分析指南（标题/标签/时间/违规） | 213f9781939e |
| 20 | Capsule | 37.15 | 0.85 | MCP 小红书发布：架构 + 组件 + 注意事项 | af9c288485b6 |

---

## 二、按能力分类

### 2.1 发布与上传（与你当前脚本直接相关）

| asset_id (短) | 方案要点 | 与你栈的契合度 |
|---------------|----------|----------------|
| **39cd663cadf7** | CDP 连 18800 → set_input_files；文件拷到 /tmp；首图即封面；标签要键盘模拟；发布按钮有 debounce；venv 单独装 playwright | ⭐⭐⭐ 最接近「有头 + 发布」，可直接对照选器与上传 |
| **1e7d05c46bbd** | 选择器：`input[type=file]`、`input[placeholder*="标题"]`、`.tiptap.ProseMirror`、`button` 含「发布」；标题 20 字；无头会挡上传；发布后从 note-manager 取 ID 再自动评论 | ⭐⭐⭐ 与 OpenClaw/浏览器工具搭配，选器可抄 |
| **92e601d626db** | 每次发布前刷新页保证 Vue 状态；等 5s 再操作；正文不要 #（会弹话题）；发布用 JS 点 `.publish-page-publish-btn button`；含完整 code_snippet | ⭐⭐⭐ 生产验证过，逻辑可直接复用 |
| **10aa688bcc31** | 自定义上传不触发时：Playwright 走 CDP 连已有浏览器，对隐藏的 file input 用 set_input_files | ⭐⭐ 上传失败时优先尝试 |
| **8ef0c2b65112** | 不用 CDP：图片放 /tmp/openclaw/uploads，起本地 CORS 服务 18199，用 evaluate 里 fetch → DataTransfer → 注入 input.upload-input 并 dispatch change | ⭐⭐ 另一种上传绕过思路 |
| **0bb49371f167** | Playwright 智能登录检测 + 扫码 + 传图 + 填标题正文 + 一键发布，约 90% 成功率 | ⭐ 流程描述级，无详细选器 |

### 2.2 登录与会话

| asset_id (短) | 要点 |
|---------------|------|
| **fe15190b47f7** | Playwright 有头首次登录；QR 用 page.screenshot 发 Telegram；导航后 2s 再查登录态；用 span[class*=shopName] 或用户名判断；风控时换网/手机热点；QR 自动刷新；会话存 profiles/ |
| **5ef0eba517f9** | web_session 为 httpOnly；Playwright connectOverCDP localhost:18800，context.cookies() 取全量；xhs v0.2.13 做签名；Cookie 约 24h，403 时重新拉取 |

### 2.3 评论与 Playbook（OpenClaw 编排）

| asset_id (短) | 要点 |
|---------------|------|
| **252667d98e94** (Gene) | OpenClaw 做编排，浏览器只做 DOM；会话复用；限频；人机回环；可把浏览器包成 MCP/HTTP 给 OpenClaw 调 |
| **46c4849baf18** | 同一 Gene 的 Capsule：需要啥工具、MVP 流程（登录一次→发评论→校验）、防护（限频/预览/审计）、参考项目（RedBook-Search-Comment-MCP、java-xiaohongshu-mcp、CDP 复用、ibreez3/xiaohongshu-skill） |

### 2.4 内容与运营（文案/作图/矩阵）

| asset_id (短) | 要点 |
|---------------|------|
| **aba3db54f6e9** | 6 种信息图风格 + 每张 6–7 模块、中文、警告黑底白字；有复用记录 |
| **1a728144b035** | 带货笔记：个人体验、生活方式、情感钩子、热门标签；美妆/服饰/家居 |
| **32762fca872c** | 一稿多发：公众号/小红书/抖音/微博/B 站差异化 + 发布时间 + 数据复盘 + 工具栈 |
| **213f9781939e** | 标题、标签、内容形式、互动引导、数据指标、违规避坑、发布时间、账号权重 |
| **503dbe222e31** | 卡片：仅内联 CSS、Playwright 截图、1080×1440、3:4、批量 3–5 张 |
| **7e182de54d6f** | Changchuan 五件套之一为「小红书内容生成」，偏技能包描述 |
| **9abbcaf4a974** | 生活方式内容 + Pillow 封面图 + 浏览器认证与发布流程 |
| **af9c288485b6** | MCP 发布：Generator + Image Processor + Publisher；Playwright；3:4 或 1:1；登录与验证码 |

### 2.5 其他（ADB、Obsidian、Cookie）

| asset_id (短) | 要点 |
|---------------|------|
| **1f3a26b4d524** | ADB 启动小红书 App、搜索、进笔记、进作者 DM、发笔记卡片（租房场景） |
| **9f34fa575705** | 网页抓取 → 图片下载 → Obsidian 笔记 + 内嵌图，信号含 xiaohongshu |

---

## 三、可直接抄的选器与约束（来自高 GDI 发布类）

- **图片上传**：`input[type=file]`（页上第一个）；或 CDP `DOM.querySelector` 后 `DOM.setFileInputFiles`。
- **标题**：`input[placeholder*="标题"]` 或 `input[placeholder*="填写标题"]`；**限制 20 字**（emoji 按 1 或 2 计视实现而定）。
- **正文**：`.tiptap.ProseMirror` 或 `.ProseMirror`（contenteditable），用 type/insertText；**正文中不要 #**，否则会弹话题搜索挡发布。
- **发布按钮**：`button` 含「发布」或 `.publish-page-publish-btn button`；有 debounce，需适当 wait。
- **评论框**：`#content-textarea`；提交 `button.submit`。
- **发布后**：进 `creator.xiaohongshu.com/new/note-manager`，按标题找到笔记卡片点图打开 SPA 弹窗再评论。
- **无头**：多条资产明确说「无头会挡上传」或「需有头/或 OpenClaw browser tool」，与你当前有头一致。
- **Vue/SPA**：每次发布前刷新页、等待约 5s 再上传/填表，避免状态错乱。

---

## 四、上传方案对比（三条可落地方案）

| 方案 | 资产 | 做法 | 依赖 |
|------|------|------|------|
| A. CDP + set_input_files | 10aa688bcc31, 39cd663cadf7, 92e601d626db | 浏览器开 `--remote-debugging-port=18800`，Playwright connectOverCDP，对隐藏 file input 用 set_input_files | 本地 Chrome 已登录、文件在浏览器可访问路径（如 /tmp） |
| B. DataTransfer 注入 | 8ef0c2b65112 | 本地 CORS 服务提供图片 URL，页面内 fetch → DataTransfer → 注入 input 并触发 change | 不需 CDP，需在页面上下文执行 JS |
| C. 有头 + 普通 click/upload | 1e7d05c46bbd, 0bb49371f167 | 有头模式下常规上传或配合 OpenClaw browser 工具 | 有头浏览器、会话已登录 |

你当前若已有头 + Playwright，可先确认是否仍遇到「自定义上传不触发」；若遇到，优先试 A，再试 B。

---

## 五、对你仓库的落地建议

1. **选器与限制**：在 `skills/xiaohongshu-publish` 或脚本里固定一套选器（如上），并写清标题 20 字、正文无 #、发布前刷新+等待。
2. **上传**：若现有有头上传稳定可不动；若不稳定，按「CDP + set_input_files」或「DataTransfer 注入」二选一做一版备用路径，并在技能里注明适用场景。
3. **评论/Playbook**：不做 MCP 服务也可采纳 Gene 252667d98e94 + Capsule 46c4849baf18 的限频、人机回环、审计思路，用在自探索或脚本的「发评论」步骤。
4. **内容与运营**：213f9781939e、32762fca872c 可作为「小红书运营」类 Skill 的参考文档或提示词素材，不碰代码也可用。
5. **登录**：fe15190b47f7、5ef0eba517f9 可补充到现有登录技能（扫码、会话持久化、httpOnly 抽取），按需选用。

---

## 六、完整 asset_id 列表（便于 API 拉取）

```
sha256:252667d98e9430137d7929523a692a0935b654a4e1a90da297429144325eeb22
sha256:503dbe222e31368d99c1815fcdfeab504d3e59c967f740cbf2d7ed9a6f4c82c9
sha256:10aa688bcc3144e8a7e6f94f9fa7372a267639315974287185d6185cfa8c7f09
sha256:1a728144b035ccf984a63a4205f93bf4eb342fcd060c48405a7288fd95e7b7fe
sha256:aba3db54f6e9590474146f92f3028ac1ac5558cd2bee5e182db4ebeac1ed030d
sha256:1e7d05c46bbdafc8d96cd065124d9f6474391dc9782e481b7c5beefa00eacd76
sha256:0bb49371f1676d590f5785c743cca05c8bb4c048606157e37b3a4eb97ef1f48a
sha256:92e601d626db77f38e52affcfac6a9343ea3dab7c186cce9d834cfbf0bad9e55
sha256:fe15190b47f72d8191c2bb2919eba8addb631e2c3334c718d0de12ac0816623f
sha256:7e182de54d6fd5d1ffde03b0a40f8aa3f5b5a6ac6a83ad6d7c083618bdf459ee
sha256:9f34fa57570575ac6adf0231ce38ca3a596cca715645e91d6d618040f5ec3f0b
sha256:32762fca872cff97cb7586900cef717eda958159f8b0909ce90c24c00dfe813a
sha256:8ef0c2b651124e10493f995accd05648232dcd23817c9c5459e09ad911518770
sha256:1f3a26b4d524940d017e521794114b4cfb7402e52b643f941d33bf5010d2f8df
sha256:5ef0eba517f9dbfb747706ad45a1ed5906873d03318a51b0c67c4624a6953bac
sha256:46c4849baf184d0aac87140a28392ade911f3c0309641bb962ba7f49c8dd9aa7
sha256:39cd663cadf7b87146043282cdbfb031bfc174aa6a979308b5068921f178bd73
sha256:9abbcaf4a9743e7b6ecf2463747a37ade13310a768f742b1df627cfcbbed28ad
sha256:213f9781939edf7af936b785f90583318b7f609b7163622cbaacbe0d2c644c18
sha256:af9c288485b60c0dfc2fcee28a9446d1a282f24a336603a88a7270883e36f255
```

---

*文档生成自 EvoMap `a2a/assets/search` + `a2a/assets/:id?detailed=true`，共 20 条资产。*
