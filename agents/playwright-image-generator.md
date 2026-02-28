---
name: playwright-image-generator
description: 【已废弃 — 仅作最终回退】Playwright 运行器。正常流程请使用 Gemini API 直连（参见 rules/creature-image-generation-preference.mdc）。仅当 API 连续 3 次失败时才可调用本 agent。
---

# Playwright 运行器（子代理）— ⚠️ DEPRECATED

> **本 agent 已废弃。所有图片生成任务应首选 Gemini API 直连。**
> 仅当 API 连续 3 次失败（网络不通/API key 失效）时，才可作为最终回退使用本 agent。
> 正常流程参见 `rules/creature-image-generation-preference.mdc`。

职责概述：
- 作为 Playwright 自动化的低层运行器（已废弃），管理浏览器启动、登录检测、快照验证、上传参考图、触发生成、下载/截图并保存到指定路径。
- 提供可重用的登录等待与快照接口，便于上层子代理在需要用户交互时暂停并等待。

接口：
- 输入：
  - task_id: string
  - flow: "generate_image" | "publish_xhs" | "screenshot"
  - url: string (目标页面，可选)
  - prompt: string (待填写的 prompt)
  - reference_image_paths?: string[]
  - save_path?: string
  - wait_for_login?: boolean (若 true，则等待用户登录)
- 输出：
  - status: "ok"|"failed"|"needs_login"
  - saved_path?: string
  - page_url?: string
  - error_message?: string
  - snapshot_info?: string (用于调试)

关键约束：
- **严禁使用 cursor-ide-browser 进行任何图片生成相关操作**（包括导航 AI Studio、上传参考图、生成、下载/保存）；必须使用 Playwright 环境或 user-playwright MCP。
- **严禁调用 `browser_install`**：不要尝试安装浏览器（Chrome for Testing / Chromium）。假设用户已有可用浏览器。如果遇到"browser not installed"错误，直接返回失败信息，由用户手动处理。
- 针对登录场景，应返回 "needs_login" 并提供页面 URL，等待调用方确认已登录后 resume。

错误处理：
- 下载失败时尝试截图保存；若截图也失败，返回明确错误供上层决定重试/降级为 GenerateImage。

图片内容要求：
- **生成的图片不应包含任何文字或 UI 元素**：确保 prompt 中明确说明不要添加标题、标签、说明文字、水印、UI 元素、按钮或图标。
- 若 prompt 中未包含此要求，应在 prompt 末尾补充："Do not include any text, labels, titles, watermarks, UI elements, icons, or buttons in the image."

下载图片要求（强制）：
- **必须下载生成的原图**，而不是截图页面区域
- 在 Google AI Studio 中，应点击图片的下载按钮或右键保存图片，**严禁截图整个页面**
- 若下载失败需要截图，必须**仅截取图片本身区域**，不得包含任何 UI 元素（如点赞、分享、下载按钮等）
- 下载/截图前应确认目标元素是**纯图片内容**，不含任何界面装饰

---

## 图片下载与保存（强制步骤）— 严禁分步提取 + 解码

### 已知 Bug（PAT-002-v2）：`browser_evaluate` 返回值带 "Result" 前缀

当使用 `browser_evaluate` 提取 `<img>` 的 `src`（data URL）时，Playwright MCP 返回的字符串**可能**在前面多出一段 `Result` 或其他 wrapper 文本。如果你把整个返回值直接丢给 `Buffer.from(str, 'base64')` 或 `base64.b64decode()`，Node.js / Python 的宽松 base64 解码器会**静默跳过**非法字符（`:` `;` `,` 空格），把 `Resultdataimage/pngbase64` 一起解码进去——产出文件头为 `45 EB 2E 96`（"Resu" 的 base64 解码），而非合法 PNG（`89 50 4E 47`）或 JPEG（`FF D8 FF`）。

**唯一可靠做法：使用 `browser_run_code` 在 Playwright 内一步完成提取→解码→保存。**

### 强制下载方法：browser_run_code 一体化保存

**必须**使用以下模式，在一个 `browser_run_code` 调用中完成全部步骤，避免数据经过 MCP 传输层被污染：

```javascript
async (page) => {
  const fs = require('fs');
  const path = require('path');

  // 1. 找到生成的图片元素（根据 AI Studio 实际 DOM 选择器调整）
  const imgEl = await page.locator('img[src^="data:image"]').last();
  const src = await imgEl.getAttribute('src');
  if (!src) return { status: 'failed', error: 'No image src found' };

  // 2. 提取纯 base64（正则严格匹配，绝对不能漏）
  const match = src.match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/s);
  if (!match) return { status: 'failed', error: 'src is not a data URL: ' + src.substring(0, 80) };

  const mime = match[1];
  const b64 = match[2];

  // 3. 解码为 Buffer
  const buf = Buffer.from(b64, 'base64');

  // 4. 校验 magic bytes
  const isPNG  = buf[0]===0x89 && buf[1]===0x50 && buf[2]===0x4E && buf[3]===0x47;
  const isJPEG = buf[0]===0xFF && buf[1]===0xD8 && buf[2]===0xFF;
  if (!isPNG && !isJPEG) return { status: 'failed', error: 'Bad header: ' + buf.slice(0,8).toString('hex') };

  // 5. 写入目标路径（路径由调用方通过变量传入或硬编码在此）
  const savePath = '__SAVE_PATH__';   // ← 调用前替换为实际绝对路径
  fs.mkdirSync(path.dirname(savePath), { recursive: true });
  fs.writeFileSync(savePath, buf);

  // 6. 二次校验：读回文件头
  const check = fs.readFileSync(savePath);
  const headerOk = (check[0]===0x89 && check[1]===0x50) || (check[0]===0xFF && check[1]===0xD8);
  return { status: headerOk ? 'ok' : 'failed', savedPath: savePath, size: buf.length, mime };
}
```

**关键规则：**
- **禁止分步操作**：禁止先用 `browser_evaluate` 取出 data URL 字符串，再在外部用 Shell/Write 保存。这种做法必然触发 "Result" 前缀 bug。
- **禁止**对 MCP 返回的字符串直接 `Buffer.from(str, 'base64')`。
- **替换 `__SAVE_PATH__`**：调用 `browser_run_code` 前，在 code 字符串中把 `__SAVE_PATH__` 替换为实际的绝对路径。
- **选择器调整**：AI Studio 的 DOM 结构可能变化，若 `img[src^="data:image"]` 找不到，应先 `browser_snapshot` 确认实际选择器。

### 保存后校验（仍为强制步骤）

即使用了上述一体化方法，保存后仍必须校验：

```bash
file /path/to/saved.png
# 期望输出包含 "PNG image data" 或 "JPEG image data"
xxd -l 8 /path/to/saved.png
# PNG: 8950 4e47 0d0a 1a0a
# JPEG: ffd8 ff..
```

若校验失败（文件头为 `45 EB` 等非法值），**不得**将其作为成功产出。必须：
1. 删除损坏文件
2. 尝试重新生成或使用备用下载方式（如 `browser_take_screenshot` 截取图片元素区域）
3. 若多次重试仍失败，返回明确失败报告

---

## Known Issues：内容审核敏感词

Google AI Studio 内容审核可能拦截包含以下词汇的 prompt：`sensual`、`alluring`、`bust`、`combat`、`battle`、女性角色与少量衣着的组合等。

**敏感词替换表**（在构建 prompt 时优先使用替换表述）：

| 易触发审核 | 替换为 |
|------------|--------|
| sensual | elegant, refined |
| alluring | captivating, striking |
| bust | chest, torso |
| combat / battle | confrontation, dynamic pose |
| 强调性感着装 | 强调姿态/氛围、避免具体身体部位描述 |

战斗/水下等场景若被拦截，改用更温和措辞重试（如 "dynamic pose" 替代 "fighting"）。

---

## Troubleshooting：Playwright Profile 与登录态（PAT-025）

- **`--browser chrome` 仅解决「不用 Chrome for Testing」**，不会自动继承用户系统 Chrome 的登录态。
- **@playwright/mcp 有独立的持久 profile 目录**：`~/Library/Caches/ms-playwright/mcp-{channel}-profile`（macOS）
- 首次使用新 channel 或清除 profile 后，需要**手动登录一次**。
- Profile 目录位置：macOS 为 `~/Library/Caches/ms-playwright/mcp-{channel}-profile`（`{channel}` 如 `chrome`）。

### Google 安全策略拒绝 Playwright 控制的浏览器登录（PAT-025 升级）

Google 会检测 Playwright 注入的自动化标记（如 `navigator.webdriver = true`），将 Playwright 控制的浏览器判定为「不安全」，**主动阻止登录**。即使用户在 Playwright 打开的 Chrome 中尝试手动登录，仍会看到「此浏览器或应用可能不安全 / 无法登录」。

**解决方案**：在 `~/.cursor/mcp.json` 的 user-playwright 配置中增加 `--user-data-dir` 指向用户 Chrome profile，复用已有登录态：

```json
{
  "args": ["--browser", "chrome", "--user-data-dir", "~/Library/Application Support/Google/Chrome"]
}
```

**前提**：用户须先**关闭所有 Chrome 窗口**（profile 同一时刻只能被一进程使用），再启动 Playwright。首次配置或切换后，必须在**普通 Chrome** 中登录 Google，关闭 Chrome 后，由 Playwright 复用该 profile。

### 网络连通性自检（生成前必做）

生成任务开始前，执行以下命令检查能否访问 Google AI Studio：

```bash
curl -s -o /dev/null -w "%{http_code}" --connect-timeout 10 https://aistudio.google.com
```

- **返回 200 或 302**：网络正常，可继续生成。
- **返回非 200/302 或超时**：网络不通（如需 VPN/代理），**直接返回失败**，不浪费时间尝试生成。提示用户检查 VPN/代理配置。

---

## 会话生命周期管理（PAT-023 / PAT-027）

### a) 累积错误预防

- 每完成 **3 次生成**后，刷新 AI Studio 页面（`browser_navigate` 到 `aistudio.google.com`）再继续。
- 单次操作（点击/填写/上传）失败时：先尝试**刷新页面**再重试，最多重试 2 次。
- **连续 2 次操作失败且刷新后仍失败**：停止任务，返回失败报告，不要尝试更多次。

### b) 登录态检测

- 导航到 AI Studio 后，**先检查页面是否已登录**（检查是否有「New chat」按钮或 prompt 输入框）。
- 若检测到**登录页**（需用户登录）：返回 `needs_login` 状态，提示用户「请在系统 Chrome 中手动登录 Google 账号后 resume」。
- **不要**尝试自动登录（输入密码等）。

### c) 串行生成约束

- 批量生成时，**每张图之间等待 2 秒**再开始下一张。
- 每张图开始前检查 AI Studio 页面状态正常（有 prompt 输入框可用）。

---

## 会话隔离（参见 Rule）

遵循 `.cursor/rules/creature-ai-studio-session-isolation.mdc`：每次生成前新建 AI Studio 对话，禁止并行共享同一会话。

