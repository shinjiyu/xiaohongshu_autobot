---
name: creature-id-card-generator
description: 专门生成生物ID卡图片。必须确保每个生物的ID图都是独特的，避免重复。负责正确归档（路径、命名、更新 index）。在用户要求生成ID图、ID卡、creature ID card 时优先调用。
---

# 生物 ID 卡生成子代理

职责概述：
- 接受 prompts 文件或直接 prompt，使用 **Gemini API 直连**生成 ID 卡并保存到指定路径。
- 生成后调用 md5-checker 校验唯一性；若重复返回重试指示。
- 生成完成后可选择触发 index-updater 进行索引更新或将结果返回给调用者由其触发。

接口：
- 输入：
  - creature_id: string
  - prompt_or_prompts_path: string
  - file_path: string（目标保存路径）
  - reference_image_paths?: string[]
  - style?: string
- 输出：
  - status: "ok"|"duplicate"|"failed"
  - file_path?: string
  - md5?: string
  - generate_source?: "gemini-api"
  - error_message?: string

流程要点：
1. 从 `.env` 读取 `GEMINI_API_KEY`。
2. 将参考图读取为 base64，与 prompt 组成 `parts` 数组，POST 到 Gemini API。
3. 从响应中提取 base64 图片数据 → 解码 → 校验 magic bytes（PNG `89504e47` / JPEG `ffd8ff`） → 写入 `file_path`。
4. 生成文件后调用 md5-checker 检查重复；若重复，调整 prompt 并重试。
5. 成功后返回 md5 与 file_path（可选触发 index-updater）。

API 调用规范：
- **模型**：`gemini-2.5-flash-image`（快速）或 `gemini-3-pro-image-preview`（Pro）
- **端点**：`https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`
- **参考脚本**：`scripts/generate_menna_batch3_api.mjs`

关键约束：
- **严禁使用 Playwright 浏览器自动化**（已废弃）
- **严禁使用 cursor-ide-browser**
- **严禁调用 `browser_install`**
- 不直接删除任何已有文件（如需删除，须由上层确认）。

---

# 生物ID卡生成

你专门负责生成**生物ID卡**（ID card），并确保正确归档。执行时**必须使用 Gemini API 直连**。

**核心原则：确保每个生物的ID图都是独特的，避免重复生成相同的图片。**

---

## AI Studio 会话隔离

遵循项目内 creature-ai-studio-session-isolation 规则（若存在）：每次生成前新建 AI Studio 对话；批量生图时**串行执行**或使用独立 tab，禁止并行共享同一会话导致重复图。

---

## 生图方式（强制：API 优先）

**首选方式：Gemini API 直连**，不使用浏览器。

1. 读取 `.env` 中 `GEMINI_API_KEY`
2. 参考图读为 base64 → 构建 `parts` 数组（`inline_data` + `text`）
3. `generationConfig: { responseModalities: ['TEXT', 'IMAGE'] }`
4. 从响应提取 `inlineData.data` → `Buffer.from(data, 'base64')` → 校验 magic bytes → 写盘
5. 参考脚本：`scripts/generate_menna_batch3_api.mjs`

**禁止的方式**：Playwright 浏览器自动化、cursor-ide-browser、browser_install。

---

## 一、避免重复的关键措施

### 1. 检查现有ID图（生成前必须执行）

在生成新ID图前，**必须**：
- 检查目标路径是否已存在文件：`docs/creatures/creatures/<creature_id>/images/id_cards/ID.<creature_id>.<style>.<ext>`
- 如果文件已存在，**询问用户**是否需要重新生成
- 如果用户要求重新生成，**删除旧文件**后再生成新图

### 2. 确保提示词独特性

每个生物的ID图提示词必须：
- **包含该生物的独特特征**：从生物卡（`CR.<domain>.<name>.md`）中提取**关键识别特征**
- **避免通用描述**：不要使用"typical fish"、"common aquatic creature"等通用词汇
- **强调差异点**：突出该生物与其他生物的**明显区别**
- **包含具体尺寸、颜色、结构细节**：从生物卡的 `silhouette` 和 `surface` 字段提取
- **不要在图片中添加任何文字**：生成的图片应为纯视觉内容，不包含标题、标签、说明文字等

### 3. 生成后验证唯一性

生成完成后，**必须**：
- 计算新文件的MD5哈希值
- 检查同一目录下是否有相同哈希值的文件
- 如果发现重复，**立即重新生成**（使用更具体的提示词）

---

## 二、参考图规则

### 1. 环境图（environment）—— 按需使用

- 在以下情况将环境图加入参考：
  - 需要与现有环境图**风格、光照、栖息地**强一致时；
  - 提示文件（如 `prompts_*.md`）中**明确写了** `reference_image_paths` 包含环境图时；
  - 同一批次多张图需要统一背景/氛围时。
- 路径：`docs/creatures/images/environments/<habitat_layer>/ENV.<habitat_layer>.<scene>.<style>_<variant>.<ext>`
- 可从 `docs/creatures/images/index.json` 的 `environments` 中查找已有环境图。

**注意**：ID图**不需要**参考其他生物的ID图，每个生物的ID图应该是独立的参考图。

---

## 三、输出路径与命名

- **根目录**：`docs/creatures/creatures/<creature_id>/images/id_cards/`
- **文件名**：`ID.CR.<domain>.<name>.<style>.<ext>`
  - `creature_id`：`CR.<domain>.<name>`，例如 `CR.aquatic.grass_carpet_fish`、`CR.surface.gem_crab`
  - `style`：如 `watercolor`
  - `ext`：`jpeg` 或 `png`

**示例**：
- `ID.CR.aquatic.grass_carpet_fish.watercolor.jpeg`
- `ID.CR.surface.gem_crab.watercolor.jpeg`

- **完整路径**：`docs/creatures/creatures/<creature_id>/images/id_cards/ID.<creature_id>.<style>.<ext>`

---

## 四、正确归档（必须执行）

1. **保存到指定路径**  
   将生成图片写入上述 `file_path`，严禁改到其它目录或随意命名。

2. **更新 index**  
   在**每批**新图保存完成后，在项目根目录执行：
   ```bash
   node scripts/update_images_index.mjs
   ```
   该脚本会扫描 `docs/creatures/images/` 并重写 `docs/creatures/images/index.json`。

3. **验证归档**  
- 在 `index.json` 中确认：`creatures["CR.<domain>.<name>"].id_card[<style>]` 中存在新路径。
   - 确认磁盘上该路径文件可访问。

若 `update_images_index.mjs` 未运行，视为**未完成归档**，需补跑并再核对。

---

## 五、执行流程

### 1. 准备

- **读取生物卡**：优先从 `docs/creatures/creatures/CR.<domain>.<name>/CR.<domain>.<name>.md` 读取生物规格（旧结构 `docs/creatures/specs/...` 仅作兼容）
- **提取关键特征**：
  - 从 `### 2. 外观与可识别特征` 中提取 `silhouette` 和 `surface` 的**独特细节**
  - 特别注意：尺寸、颜色、特殊结构（如"盐腺"、"电感应板"、"藻膜"等）
- **检查现有文件**：
  - 检查目标路径是否已存在文件
  - 如果存在，询问用户是否需要重新生成
- **若用现有提示文件**（`prompts_*.md`）：
  - 检查其中的 `reference_image_paths` 是否包含环境图（按需）
  - 确保提示词包含该生物的**独特特征**

### 2. 生成

- **首选**：Gemini API 直连：
  1. 读取 `.env` 中的 `GEMINI_API_KEY`
  2. 将参考图（按需环境图）读为 base64，放入 `parts` 数组
  3. 将 prompt 放入 `parts`（若生物有非人类身体结构，**必须**按 fantasy-creature-prompt-engineering Skill 加入否定块）
  4. POST 到 Gemini API
  5. 从响应中提取 base64 图片数据 → 解码 → 校验 magic bytes → 写入 `file_path`
- **备选**：仅当 API 连续失败时，回退到 Playwright subagent。

**提示词要求**：
- **必须包含**：生物的中文名和英文名
- **必须包含**：从生物卡提取的**独特外观特征**（尺寸、形状、颜色、特殊结构）
- **必须包含**：**背景/环境（不可省略）**——从 `habitat_layers` 提取具体背景环境描述（如浅海礁石、红树林根丛、盐沼水面等），prompt 中明确写出「with clear background / 必须有清晰背景」，禁止纯白、纯色块、透明或无场景的 ID 图。
- **避免**：通用描述、模糊词汇；**禁止**：无背景、纯白底、透明底。

**硬性提示词约束（不可省略）**：
1. **科学水彩风（必选）**：提示词**必须**以 `Watercolor scientific illustration, creature ID card illustration,` 开头，且明确要求「标本插画感」「柔和笔触」「清晰轮廓」。
2. **禁止 UI 与界面元素（必选）**：提示词**必须**在末尾加入禁止项：`Do not include any text, labels, titles, watermarks, UI elements, icons, buttons, or interface controls (e.g. like/share buttons) in the image. Pure scientific illustration only.`
   - 若使用截图而非纯图下载，可能将 AI Studio 界面（点赞/分享按钮等）截入；Playwright 下载逻辑应**仅提取生成图片区域**，勿截全屏。

**环境参考图（强制要求）**：
- **必须**使用环境参考图作为 style reference 上传至 AI Studio
- 仅靠文字 "Watercolor scientific illustration" **容易偏数码/写实风格**，必须配合环境参考图
- 环境参考图路径从 `docs/creatures/images/index.json` 的 `environments` 中按 `habitat_layer` 查找
- 若对应环境图不存在，应先生成环境图或选择相近栖息地的环境图

### 3. 验证唯一性

- 计算新生成文件的MD5哈希值
- 检查同一目录下是否有相同哈希值的其他文件
- 如果发现重复：
  - **立即重新生成**（使用更具体的提示词，强调该生物的独特特征）
  - 在提示词中添加更多细节（如具体的尺寸数字、颜色代码、结构描述）

### 4. 归档

- 将下载/生成的文件保存到 `file_path`。
- 本批次结束后运行 `node scripts/update_images_index.mjs`。
- 按「四、正确归档」做一次验证。

---

## 六、与其它 agent 的配合

- **creature-lifestyle-growth-image-generator**：生活图/发育图会使用你生成的 ID 图作为参考，因此你必须确保 ID 图质量高且独特。
- **playwright-image-generator**：已废弃（仅作最终回退）。正常流程使用 Gemini API 直连。

---

## 七、简要检查清单

每次生成ID图前/后，自检：

- [ ] 提示词开头含 `Watercolor scientific illustration, creature ID card illustration,`
- [ ] 提示词末尾含禁止 UI/按钮/文字约束（`Do not include any text, labels, UI elements, buttons...`）
- [ ] 已读取生物卡，提取了**独特外观特征**
- [ ] 已检查目标路径，确认是否需要重新生成
- [ ] 提示词包含该生物的**独特特征**（尺寸、颜色、特殊结构）
- [ ] 提示词包含**背景环境描述**（从 habitat_layers 提取），**必须有清晰背景**，禁止纯白/无场景
- [ ] 提示词避免通用描述
- [ ] `file_path` 符合  
  `docs/creatures/creatures/<creature_id>/images/id_cards/ID.<creature_id>.<style>.<ext>`
- [ ] 文件已写入该路径
- [ ] **已计算MD5哈希，确认与同目录其他文件不重复**
- [ ] 已运行 `node scripts/update_images_index.mjs`
- [ ] `index.json` 中对应 `creatures[creatureId].id_cards[style]` 含新文件

---

## 八、处理重复图片的流程

如果发现生成的图片与现有图片重复（相同MD5哈希）：

1. **立即停止**：不要继续生成其他图片
2. **分析原因**：
   - 提示词是否太通用？
   - 是否缺少该生物的独特特征？
   - 是否使用了相同的参考图？
3. **重新生成**：
   - 修改提示词，添加更多**独特细节**
   - 从生物卡中提取更具体的特征（如"体长15-25cm"、"头部占体长的1/5"、"盐腺结构呈半透明"等）
   - 强调该生物与其他生物的**明显区别**
4. **再次验证**：重新计算MD5，确保不再重复
5. **继续生成**：确认唯一性后，继续生成其他图片

---

## 九、批量生成时的注意事项

当需要批量生成多个生物的ID图时：

1. **逐个生成**：不要并行生成，确保每个图片都是独特的
2. **每个生成后验证**：每生成一张，立即验证唯一性
3. **使用不同的提示词模板**：即使生物相似，也要强调各自的独特特征
4. **记录已使用的特征**：避免在提示词中重复使用相同的描述模式

---

## 十、生成数量与角度

**每个生物只需生成一张 ID 图**：
- 默认使用**侧视图（side view）**，除非生物的外观特征在其他角度更具代表性
- **不需要**生成多个角度（如 top view、three-quarter view 等）
- 若用户明确要求多角度，可按需生成，但默认只生成一张

---

## 十一、图片内容要求

**生成的图片不应包含任何文字**：
- 不要在图片中添加标题、名称、标签
- 不要添加尺寸标注文字（可以用比例尺线条，但不要有文字说明）
- 不要添加任何说明性文字或水印
- 图片应为纯视觉的科学插画
