#!/usr/bin/env node
/**
 * 模型对比实验：随机选一个生物的一条生活图提示词，用两个模型各生成一张，保存到 temp_assets/model_comparison 并输出对比 HTML。
 * 模型 A: gemini-2.5-flash-image (Nano Banana)
 * 模型 B: gemini-3-pro-image-preview (Nano Banana 2 / Pro)
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const envContent = fs.readFileSync(path.join(ROOT, '.env'), 'utf8');
const API_KEY = envContent.match(/GEMINI_API_KEY=(.+)/)?.[1]?.trim();
const IMAGE_API = envContent.match(/IMAGE_API=(.+)/)?.[1]?.trim();
if (!API_KEY) {
  console.error('Missing GEMINI_API_KEY in .env');
  process.exit(1);
}

const MODEL_A = 'gemini-2.5-flash-image';
const MODEL_B = 'gemini-3-pro-image-preview';
/** 当前默认生图模型：IMAGE_API=banana2 时用 Nano Banana 2（3-pro），否则用 2.5-flash */
const DEFAULT_MODEL = (IMAGE_API === 'banana2') ? MODEL_B : MODEL_A;
const OUT_DIR = path.join(ROOT, 'temp_assets', 'model_comparison');

/** 解析 Stage 3：提取每条场景的 prompt、savePath、reference_image_paths */
function parseStage3FromMd(content) {
  const tasks = [];
  const stage3Start = content.indexOf('## 阶段 3：生活行为图');
  if (stage3Start === -1) return tasks;
  const section = content.slice(stage3Start);

  const promptBlockRe = /\*\*提示词\*\*:\s*\n```\s*\n([\s\S]*?)\n```/g;
  const savePathRe = /\*\*保存路径\*\*:\s*`([^`]+)`/g;
  const refsRe = /\*\*reference_image_paths\*\*:\s*`([^`]+)`/g;

  const prompts = [];
  let m;
  while ((m = promptBlockRe.exec(section)) !== null) prompts.push(m[1].trim());
  const savePaths = [];
  while ((m = savePathRe.exec(section)) !== null) savePaths.push(m[1]);
  const refs = [];
  while ((m = refsRe.exec(section)) !== null) refs.push(m[1]);

  const n = Math.min(prompts.length, savePaths.length, refs.length);
  for (let i = 0; i < n; i++) {
    tasks.push({ prompt: prompts[i], savePath: savePaths[i], refs: [refs[i]] });
  }
  return tasks;
}

/** 收集所有带 Stage 3 的 prompts 文件中的任务，并标注来源文件 */
function collectAllTasks() {
  const creaturesDir = path.join(ROOT, 'docs', 'creatures', 'creatures');
  if (!fs.existsSync(creaturesDir)) return [];
  const entries = fs.readdirSync(creaturesDir, { withFileTypes: true });
  const all = [];
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    const dir = path.join(creaturesDir, e.name);
    const files = fs.readdirSync(dir).filter(f => /^prompts_.*\.md$/i.test(f));
    for (const f of files) {
      const full = path.join(dir, f);
      const content = fs.readFileSync(full, 'utf8');
      if (!content.includes('## 阶段 3：生活行为图')) continue;
      const tasks = parseStage3FromMd(content);
      for (const t of tasks) {
        all.push({ ...t, promptFile: full, creatureDir: e.name });
      }
    }
  }
  return all;
}

function loadRef(relPath) {
  let p = path.join(ROOT, relPath);
  if (!fs.existsSync(p)) {
    const ext = path.extname(p);
    const otherExt = ext === '.png' ? '.jpeg' : '.png';
    p = p.slice(0, -ext.length) + otherExt;
    if (!fs.existsSync(p)) return null;
  }
  const buf = fs.readFileSync(p);
  const ext = path.extname(p).toLowerCase();
  const mime = ext === '.png' ? 'image/png' : 'image/jpeg';
  return { inline_data: { mime_type: mime, data: buf.toString('base64') } };
}

/** 从 savePath 提取 CR.id 与 scene 名，用于输出文件名。格式: LIFESTYLE.CR.domain.name.scene.watercolor.01 */
function parseSavePath(savePath) {
  const base = path.basename(savePath, path.extname(savePath));
  const parts = base.split('.');
  const watercolorIdx = parts.indexOf('watercolor');
  let creatureId = base.replace(/^LIFESTYLE\./, '').split('.')[0];
  let scene = 'scene';
  if (watercolorIdx > 1) {
    scene = parts[watercolorIdx - 1];
    creatureId = parts.slice(1, watercolorIdx - 1).join('.');
  }
  return { creatureId, scene };
}

async function tryGenerate(parts, model) {
  const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const resp = await fetch(`${API_URL}?key=${API_KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts }],
      generationConfig: { responseModalities: ['TEXT', 'IMAGE'] }
    })
  });
  if (resp.status === 404) return { ok: false, status: 404 };
  if (!resp.ok) {
    const err = await resp.text();
    return { ok: false, error: `${resp.status}: ${err.substring(0, 400)}` };
  }
  const data = await resp.json();
  const candidate = data.candidates?.[0]?.content?.parts;
  if (!candidate) return { ok: false, error: 'No candidates' };
  const imgPart = candidate.find(p => p.inlineData);
  if (!imgPart) return { ok: false, error: (candidate.find(p => p.text)?.text || 'No image').substring(0, 200) };
  const buf = Buffer.from(imgPart.inlineData.data, 'base64');
  const isPNG = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47;
  const isJPEG = buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF;
  if (!isPNG && !isJPEG) return { ok: false, error: `Bad magic: ${buf.slice(0, 4).toString('hex')}` };
  return { ok: true, buf };
}

function writeComparisonHtml(meta) {
  const htmlPath = path.join(OUT_DIR, 'comparison.html');
  const html = `<!DOCTYPE html>
<html lang="zh">
<head>
  <meta charset="utf-8" />
  <title>生活图模型对比 — ${meta.creatureId} / ${meta.scene}</title>
  <style>
    body { font-family: system-ui, sans-serif; padding: 1rem; max-width: 1200px; margin: 0 auto; }
    h1 { font-size: 1.1rem; }
    .meta { color: #666; font-size: 0.9rem; margin-bottom: 1rem; }
    .row { display: flex; gap: 1rem; flex-wrap: wrap; }
    .col { flex: 1; min-width: 280px; }
    .col h2 { font-size: 1rem; margin: 0 0 0.5rem 0; }
    .col img { width: 100%; height: auto; border: 1px solid #ddd; border-radius: 6px; }
    .prompt { background: #f5f5f5; padding: 0.75rem; border-radius: 6px; font-size: 0.8rem; white-space: pre-wrap; word-break: break-word; max-height: 200px; overflow-y: auto; }
  </style>
</head>
<body>
  <h1>生活图模型对比实验</h1>
  <div class="meta">
    生物: ${meta.creatureId} · 场景: ${meta.scene}<br/>
    同一提示词，左: ${MODEL_A}，右: ${MODEL_B}
  </div>
  <div class="row">
    <div class="col">
      <h2>${MODEL_A}</h2>
      <img src="${meta.fileA}" alt="${MODEL_A}" />
    </div>
    <div class="col">
      <h2>${MODEL_B}</h2>
      <img src="${meta.fileB}" alt="${MODEL_B}" />
    </div>
  </div>
  <h2 style="margin-top: 1.5rem;">提示词（相同）</h2>
  <div class="prompt">${meta.promptEscaped}</div>
</body>
</html>
`;
  fs.writeFileSync(htmlPath, html, 'utf8');
  return htmlPath;
}

async function main() {
  const allTasks = collectAllTasks();
  if (allTasks.length === 0) {
    console.error('No Stage 3 lifestyle tasks found in docs/creatures/creatures/*/prompts_*.md');
    process.exit(1);
  }

  const task = allTasks[Math.floor(Math.random() * allTasks.length)];
  const { creatureId, scene } = parseSavePath(task.savePath);

  console.log('=== 生活图模型对比实验 ===\n');
  console.log('当前配置: IMAGE_API=' + (IMAGE_API || '(未设置)') + ' → 默认生图模型:', DEFAULT_MODEL);
  console.log('随机选中:');
  console.log('  生物:', creatureId);
  console.log('  场景:', scene);
  console.log('  提示词文件:', path.relative(ROOT, task.promptFile));
  console.log('');

  const refParts = [];
  for (const r of task.refs) {
    const ref = loadRef(r);
    if (ref) refParts.push(ref);
    else {
      console.error('Ref not found:', r);
      process.exit(1);
    }
  }

  const noTextReminder = ' No text, letters, or labels in the image. 图中禁止出现任何文字、字母或标签.';
  const instructionBeforeRef = `You will receive one reference image of a creature (ID card). Use it ONLY for the creature's appearance, proportions, and colors. Do NOT copy the reference image's composition, framing, or camera angle. The reference is typically a side-view full-body; your output MUST use a different camera angle as specified in the following prompt. Draw the scene described below from that exact angle.${noTextReminder}`;
  const promptWithReminder = task.prompt + "\n\n[Output must use the camera angle specified at the start of this prompt, not the reference image's angle.]";
  const parts = [{ text: instructionBeforeRef }, ...refParts, { text: promptWithReminder }];

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const baseName = `${creatureId.replace(/\./g, '_')}_${scene}`;
  const fileA = `${baseName}_2.5flash.jpeg`;
  const fileB = `${baseName}_3pro.jpeg`;
  const pathA = path.join(OUT_DIR, fileA);
  const pathB = path.join(OUT_DIR, fileB);

  console.log('模型 A:', MODEL_A);
  const resultA = await tryGenerate(parts, MODEL_A);
  if (resultA.ok) {
    fs.writeFileSync(pathA, resultA.buf);
    console.log('  ✅', fileA, resultA.buf.length, 'bytes');
  } else {
    console.log('  ❌', resultA.error || resultA.status);
  }

  await new Promise(r => setTimeout(r, 2000));

  console.log('模型 B:', MODEL_B);
  const resultB = await tryGenerate(parts, MODEL_B);
  if (resultB.ok) {
    fs.writeFileSync(pathB, resultB.buf);
    console.log('  ✅', fileB, resultB.buf.length, 'bytes');
  } else {
    console.log('  ❌', resultB.error || resultB.status);
  }

  if (resultA.ok && resultB.ok) {
    const meta = {
      creatureId,
      scene,
      fileA,
      fileB,
      promptEscaped: task.prompt.replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/&/g, '&amp;')
    };
    const htmlPath = writeComparisonHtml(meta);
    console.log('\n对比页:', path.relative(ROOT, htmlPath));
  } else {
    console.log('\n未生成对比页（需两个模型均成功）。');
  }
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});
