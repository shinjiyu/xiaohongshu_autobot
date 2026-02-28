---
name: lifestyle-image-generation-lessons
description: 生活图批量生成与迭代中沉淀的技巧：ID 必传、强视角、Banana2 模型、器官数量约束、禁止图中文字。在重画/迭代生活图或排查「与 ID 不一致」「科学水彩风丢失」时使用。
---

# 生活图生成技巧归纳（本批实践）

以下来自夜光脊藤鱼、渡带导航鳗、盐晶红树蟒等生物的迭代与重画过程。

## 1. 参考图：ID 必传，禁止为求「区分」而省略

- **问题**：为让多张生活图「视角不同」，曾改为不传 ID、仅用 prompt，导致与 ID 造型不一致、科学水彩风丢失。
- **正确做法**：**始终将本生物 ID 卡作为参考图传入**；通过「强视角指令」区分各张，而不是省略 ID。
- **Prompt 强化**：在每条生活图 prompt 开头可加「Use the reference image for exact creature anatomy and style.」结尾加「same style as reference」，强化与 ID 一致性与科学水彩风格。

## 2. 强视角指令（与 ID 明显不同）

- 每张生活图**必须**与 ID 卡视角明显不同（ID 多为正侧面全身，生活图禁止再采用同一构图）。
- 在 prompt **最前**写清本图视角，例如：
  - `ONLY dorsal or from-above view`
  - `ONLY dynamic strike`
  - `ONLY close-up`
  - `ONLY front or three-quarter from front`
  - `CRITICAL: FROM ABOVE view only`
  - `ONLY view from BELOW — looking UP at belly/jaw`
  - `ONLY top-down view — camera directly ABOVE`
  - `ONLY diagonal composition`
- 可加一句「Do NOT draw the same side-profile / full-body as the reference ID card; reference is for creature appearance only, not camera angle.」

## 3. 模型与 API

- **Banana2**：与 Gemini 同端点、同 `GEMINI_API_KEY`，仅换模型 ID。`.env` 中 `IMAGE_API=banana2` 时使用 `gemini-3-pro-image-preview`（Nano Banana 2），否则 `gemini-2.5-flash-image`。
- 生图脚本/子代理应先读 `IMAGE_API`，再选模型；端点均为 `https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`。

## 4. 器官/结构数量约束（当设定为「仅 N 个」时）

- 若生物设定为「头侧仅一对」「共 2 个」等，需在 prompt 中**显式写清数量**，避免模型画成两对/四个。
- 示例（渡带导航鳗）：  
  `CRITICAL — Organ count: Use the reference ID image. This eel has EXACTLY TWO golden spiral compass organs total: one on left, one on right. Never draw four spirals or two pairs.`  
  结尾再强调：「Again: exactly 2 spiral organs total, match ID card.»

## 5. 图中禁止文字

- 每条 prompt 必须包含：  
  `No text, letters, or labels in the image. 图中禁止出现任何文字、字母或标签。`  
  若场景易出现数字/标签（如迁徙路线图），可加「No text, numbers, or labels」「No signatures, labels, or artist marks」。

## 6. 批次后必做

- 保存到 `docs/creatures/creatures/<creature_id>/images/lifestyle/` 指定路径。
- 在项目根执行 `node scripts/update_images_index.mjs` 更新 `docs/creatures/images/index.json`。

## 7. 反查「与 ID 不一致 / 科学水彩风丢失」时

- 先确认**是否传了 ID 参考**；若曾为视角区分而改为「不传 ID」，应改回「ID 必传 + 强视角」。
- 检查 prompt 是否含「Use the reference image for exact creature anatomy and style」与「Watercolor scientific illustration, same style as reference」。

---

**参考**  
- 规则：`rules/creature-image-generation-preference.mdc`  
- 子代理：`creature-lifestyle-growth-image-generator`（ID 必传、视角多样、归档规范）  
- 本批存档：`temp_assets/three_creatures_batch_saved.md`
