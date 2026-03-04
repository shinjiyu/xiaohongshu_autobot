---
name: gemini-api-image-generation
description: 单纯通过 Google Gemini API 进行绘图的通用技能。默认使用 Banana2（gemini-3-pro-image-preview）；使用前须由用户提供 API Key（.env 中 GEMINI_API_KEY）。涵盖 Key 获取提示、请求格式、响应解析、校验与 404 回退。
---

# Gemini API 绘图（通用）

通过 `generativelanguage.googleapis.com` 的 `generateContent` 接口生成图片，支持纯文本 prompt 或「参考图 + 文本」组合。

## 何时使用

- 需要**仅用 Gemini API** 生成图片（文生图或图+文生图）
- 不涉及具体业务路由（如 ID 图/生活图 subagent）、不依赖浏览器/Playwright
- 编写或审查调用 Gemini 生图的脚本、工具或子流程时

## 1. API Key：使用前必须由用户提供

使用本技能进行绘图前，**必须**确保已有可用的 Gemini API Key，且由**用户提供**，不得在代码或对话中编造 Key。

- **推荐做法**：在项目根目录创建或编辑 `.env`，写入一行 `GEMINI_API_KEY=你的密钥`（不要提交到版本库）。
- **若未配置**：在首次调用生图或脚本前，**主动提示用户**：
  - 说明需要 Google Gemini API Key（用于 `generativelanguage.googleapis.com` 图像生成）；
  - 请用户将 Key 填入项目根目录 `.env` 的 `GEMINI_API_KEY=`，或通过安全方式提供；
  - 若用户尚未申请，可提示前往 [Google AI Studio](https://aistudio.google.com/) 或 Google Cloud 创建 API Key。
- **读取方式**：脚本/流程从 `.env` 读取（如 `require('fs').readFileSync('.env','utf8').match(/GEMINI_API_KEY=(.+)/)?.[1]?.trim()`），或从环境变量 `process.env.GEMINI_API_KEY` 读取；**禁止**在技能说明或示例中写真实 Key。

## 2. API 配置（端点与模型）

| 项 | 说明 |
|----|------|
| **端点** | `https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent` |
| **认证** | URL 参数 `?key={API_KEY}` 或 Header `x-goog-api-key: {API_KEY}` |
| **默认模型** | **Banana2**：`gemini-3-pro-image-preview`（质量更高，默认使用） |
| **备选模型** | `gemini-2.5-flash-image`（速度快）、`gemini-2.0-flash-exp-image-generation` |

若需改用 Flash 而非 Banana2，可在 `.env` 中设置 `IMAGE_API=flash`（或非 `banana2` 的值），脚本据此选择 `gemini-2.5-flash-image`；未设置或 `IMAGE_API=banana2` 时使用 `gemini-3-pro-image-preview`。

## 3. 请求格式

- **Method**: `POST`
- **Headers**: `Content-Type: application/json`
- **Body**: 见下。

### 文生图（无参考图）

```javascript
const body = {
  contents: [{ parts: [{ text: '<prompt>' }] }],
  generationConfig: { responseModalities: ['TEXT', 'IMAGE'] }
};
```

### 图 + 文生图（带参考图）

```javascript
// 参考图：base64 + MIME
const refPart = {
  inline_data: { mime_type: 'image/png', data: '<base64_ref_image>' }
};
// 多张参考图可放多个 part，文本放最后
const body = {
  contents: [{
    parts: [
      refPart,                    // 或 refPart1, refPart2, ...
      { text: '<prompt>' }
    ]
  }],
  generationConfig: { responseModalities: ['TEXT', 'IMAGE'] }
};

const resp = await fetch(`${API_URL}?key=${API_KEY}`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body)
});
```

- 支持多张参考图：在 `parts` 中依次放多个 `inline_data`，再放一个 `text`。
- 图片 MIME 常用：`image/png`、`image/jpeg`。

## 4. 响应解析与保存

1. 解析 JSON：`const data = await resp.json();`
2. 取图片 part：`data.candidates?.[0]?.content?.parts` 中找到带 `inlineData` 的项（或 `inline_data`，依 API 实际字段名）。
3. 解码：`const buf = Buffer.from(imgPart.inlineData.data, 'base64');`
4. 校验 magic bytes 再写入，避免写到非图片内容：
   - PNG：`buf[0]===0x89 && buf[1]===0x50`（或 hex `89504e47`）
   - JPEG：`buf[0]===0xFF && buf[1]===0xD8`（或 `ffd8ff`）
5. 写入目标路径，必要时 `fs.mkdirSync(path.dirname(savePath), { recursive: true });` 再 `fs.writeFileSync(savePath, buf);`
6. 可选：用 `file` 命令或脚本二次验证文件类型。

若响应中无 `inlineData`，检查 `candidates[0].content.parts` 中的 `text` 或 `finishReason`，便于排查安全/策略拒绝等情况。

## 5. 模型 404 时的 Fallback（PAT-031）

若调用返回 **404**（模型名错误或已下线），**不要**对同一模型名盲目重试，应按以下顺序处理：

1. **ListModels** 查询可用模型：  
   `GET https://generativelanguage.googleapis.com/v1beta/models?key={API_KEY}`
2. 从响应 `models[]` 中筛选 `supportedGenerationMethods` 含 `generateContent` 且名称含 `image` 的模型。
3. 按推荐顺序重试：优先 `gemini-3-pro-image-preview`（Banana2），其次 `gemini-2.5-flash-image`、`gemini-2.0-flash-exp-image-generation`，再选列表中其它可用 image 模型。
4. 若仍无可用模型，中止并返回失败。

## 6. 最小可用示例（Node）

```javascript
// 使用前需确保用户已在 .env 中配置 GEMINI_API_KEY
const API_KEY = process.env.GEMINI_API_KEY || require('fs').readFileSync('.env','utf8').match(/GEMINI_API_KEY=(.+)/)?.[1]?.trim();
if (!API_KEY) throw new Error('Missing GEMINI_API_KEY. Add it to .env or set env var.');
// 默认 Banana2
const useBanana2 = process.env.IMAGE_API !== 'flash';
const MODEL = useBanana2 ? 'gemini-3-pro-image-preview' : 'gemini-2.5-flash-image';
const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

const resp = await fetch(`${API_URL}?key=${API_KEY}`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    contents: [{ parts: [{ text: 'A single red apple on white background, watercolor.' }] }],
    generationConfig: { responseModalities: ['TEXT', 'IMAGE'] }
  })
});
const data = await resp.json();
const imgPart = data.candidates?.[0]?.content?.parts?.find(p => p.inlineData);
const buf = Buffer.from(imgPart.inlineData.data, 'base64');
require('fs').writeFileSync('out.png', buf);
```

## 7. 与本项目其它资源的边界

- **本 Skill**：只负责「如何用 Gemini API 画图」——配置、请求、响应、校验、404 处理。
- **xiaohongshu-publish**（发布技能）：当用户仅提供文字、需要「文字生图」再发笔记时，发布流程会先调用本 Skill 生成图片并保存到本地，再将图片路径与文案交给 `xhs_publish_image_text.mjs` 发布图文。
- **fantasy-creature-prompt-engineering**：幻想生物 prompt 结构与风格，生图时若涉及非人类体型可叠加使用。
- **lifestyle-image-generation-lessons**：生活图参考图策略、视角、禁止文字等，生生活图时可叠加使用。
- **creature-image-generation-preference**（规则）：生物图生成方式偏好、subagent 路由、禁止浏览器等；本 Skill 不涉及路由与禁令，仅提供 API 层能力。
