#!/usr/bin/env node
/**
 * 探索「写长文」完整流程：写长文 → 文字配图 → 填标题正文 → 生成图片 → 下一步 → 发布页（不点发布）。
 * 每步截图 + 简短 DOM，输出到 temp_assets/explore_steps/ 与 FLOW_REPORT.md。
 * 用法: node skills/xiaohongshu-publish/scripts/xhs_explore_write_longform_full.mjs [--no-wait]
 */
import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..', '..');
const STORAGE_STATE_FILE = path.join(ROOT, 'temp_assets', 'xhs_storage_state.json');
const STEPS_DIR = path.join(ROOT, 'temp_assets', 'explore_steps');
const PUBLISH_URL = 'https://creator.xiaohongshu.com/publish/publish';

const TEST_TITLE = 'OpenClaw 探索写长文';
const TEST_CONTENT = '这是一次写长文流程探索，从写长文入口到发布页为止。';

function captureStepDom(page) {
  return page.evaluate(() => {
    const inputs = Array.from(document.querySelectorAll('input, textarea')).map((el) => ({
      tag: el.tagName.toLowerCase(),
      type: (el.type || '').slice(0, 20),
      placeholder: (el.getAttribute('placeholder') || '').slice(0, 60),
    }));
    const buttons = Array.from(document.querySelectorAll('button, [role="button"], a[class*="button"]'))
      .map((el) => (el.textContent || '').trim())
      .filter((t) => t.length > 0 && t.length < 50);
    const editors = Array.from(document.querySelectorAll('[contenteditable="true"], [class*="ProseMirror"], [class*="editor"], [class*="Editor"]')).map((el) => ({
      tag: el.tagName.toLowerCase(),
      className: (el.className || '').slice(0, 100),
      role: (el.getAttribute('role') || '').slice(0, 20),
    }));
    return { inputs, buttons: [...new Set(buttons)].slice(0, 40), editors };
  });
}

async function main() {
  console.log('════════════════════════════════════════════════════════════');
  console.log('  写长文完整探索：从入口到发布页（不点发布）');
  console.log('════════════════════════════════════════════════════════════\n');

  fs.mkdirSync(STEPS_DIR, { recursive: true });
  const steps = [];
  const report = { exploredAt: new Date().toISOString(), steps: [], success: true };

  const useStorage = fs.existsSync(STORAGE_STATE_FILE);
  let context;
  let browser = null;
  if (useStorage) {
    browser = await chromium.launch({ channel: 'chrome', headless: false, args: ['--disable-blink-features=AutomationControlled'] });
    context = await browser.newContext({ storageState: STORAGE_STATE_FILE, viewport: { width: 1280, height: 900 } });
  } else {
    context = await chromium.launchPersistentContext(path.join(ROOT, '.playwright-xhs-profile'), {
      channel: 'chrome',
      headless: false,
      viewport: { width: 1280, height: 900 },
      args: ['--disable-blink-features=AutomationControlled'],
    });
  }
  const page = context.pages()[0] || await context.newPage();

  await page.goto(PUBLISH_URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(4000);
  if (page.url().includes('login') || page.url().includes('passport')) {
    console.log('未登录，请先保存登录态');
    await context.close().catch(() => {});
    if (browser) await browser.close().catch(() => {});
    process.exit(1);
  }

  let stepIndex = 0;
  const saveStep = async (name, dom) => {
    stepIndex++;
    const prefix = `step_${String(stepIndex).padStart(2, '0')}_${name.replace(/\s+/g, '_')}`;
    const pngPath = path.join(STEPS_DIR, `${prefix}.png`);
    const jsonPath = path.join(STEPS_DIR, `${prefix}.json`);
    await page.screenshot({ path: pngPath, fullPage: true });
    if (dom) fs.writeFileSync(jsonPath, JSON.stringify(dom, null, 2), 'utf8');
    steps.push({ step: stepIndex, name, screenshot: pngPath, domPath: dom ? jsonPath : null });
    report.steps.push({ step: stepIndex, name, screenshot: path.basename(pngPath) });
    console.log(`  ✅ Step ${stepIndex}: ${name} → ${path.basename(pngPath)}`);
  };

  // Step 1: 点顶栏「写长文」tab（与 上传视频、上传图文 并列，不要点到 上传图文）
  console.log('\n→ Step 1: 点击顶栏「写长文」tab（上传视频 | 上传图文 | 写长文）');
  try {
    const clicked = await page.evaluate(() => {
      const candidates = document.querySelectorAll('a, span, div[class*="tab"], [role="tab"]');
      for (const el of candidates) {
        const t = (el.textContent || '').trim();
        if (t !== '写长文') continue;
        if (el.children.length > 0) continue;
        const parent = el.parentElement;
        if (parent && (parent.textContent || '').trim() !== '写长文') continue;
        el.click();
        return true;
      }
      for (const el of candidates) {
        const t = (el.textContent || '').trim();
        if (t === '写长文') {
          el.click();
          return true;
        }
      }
      return false;
    });
    if (!clicked) {
      await page.getByRole('tab', { name: '写长文' }).click({ timeout: 5000 });
    }
    await page.waitForTimeout(4500);
  } catch (e) {
    console.log('  ⚠️', e.message);
    report.success = false;
  }
  const step1Dom = await captureStepDom(page);
  await saveStep('写长文_tab', step1Dom);
  if (step1Dom.buttons.includes('上传图片') && step1Dom.buttons.includes('文字配图')) {
    console.log('  ⚠️ 当前仍为上传图文内容，改用顶栏 tab 栏中「写长文」项');
    const fixed = await page.evaluate(() => {
      const all = document.querySelectorAll('*');
      for (const el of all) {
        const text = (el.textContent || '').trim();
        if (text !== '写长文') continue;
        const prev = el.previousElementSibling;
        const next = el.nextElementSibling;
        const prevText = (prev && prev.textContent || '').trim();
        const nextText = (next && next.textContent || '').trim();
        if (prevText.includes('上传图文') || nextText.includes('草稿箱') || prevText.includes('上传视频')) {
          el.click();
          return true;
        }
      }
      const fallbacks = document.querySelectorAll('a, span, div');
      for (const el of fallbacks) {
        if ((el.textContent || '').trim() === '写长文' && el.offsetParent !== null) {
          el.click();
          return true;
        }
      }
      return false;
    });
    if (fixed) {
      await page.waitForTimeout(4500);
      const step1Again = await captureStepDom(page);
      await page.screenshot({ path: path.join(STEPS_DIR, 'step_01_写长文_tab.png'), fullPage: true });
      fs.writeFileSync(path.join(STEPS_DIR, 'step_01_写长文_tab.json'), JSON.stringify(step1Again, null, 2), 'utf8');
      if (!step1Again.buttons.includes('上传图片') || !step1Again.buttons.includes('文字配图')) {
        console.log('  ✅ 已切到写长文');
      }
    }
  }

  // Step 2: 写长文页内 — 若有「新的创作」则点，若有「文字配图」则点（上传图文下才有）
  const step2Dom = await captureStepDom(page);
  const hasNewCreate = step2Dom.buttons.some((b) => b.includes('新的创作'));
  const hasTextPeitu = step2Dom.buttons.some((b) => b.includes('文字配图'));
  console.log('\n→ Step 2: 写长文页内入口');
  if (hasNewCreate) {
    console.log('  点击「新的创作」');
    try {
      await page.locator('button:has-text("新的创作"), [role="button"]:has-text("新的创作"), span:has-text("新的创作"), div:has-text("新的创作")').first().click({ timeout: 6000 });
      await page.waitForTimeout(8000);
      const afterNew = await captureStepDom(page);
      if (afterNew.editors.length > 0 || afterNew.buttons.some((b) => /正文|写|生成|下一步/.test(b))) {
        console.log('  已进入编辑/下一步流程');
      }
    } catch (e) {
      console.log('  ⚠️', e.message);
    }
  } else if (hasTextPeitu) {
    console.log('  点击「文字配图」');
    try {
      await page.locator('span:text-is("文字配图"), div:text-is("文字配图"), button:has-text("文字配图")').first().click({ timeout: 6000 });
      await page.waitForTimeout(4000);
    } catch (e) {
      console.log('  ⚠️', e.message);
    }
  } else {
    console.log('  无「新的创作」/「文字配图」，仅截图当前写长文页');
  }
  await saveStep('写长文页内', await captureStepDom(page));

  // Step 3: 若有标题/正文编辑器则填写
  console.log('\n→ Step 3: 填写标题与正文（若有）');
  try {
    const titleSel = page.locator('input[placeholder*="标题"], input[placeholder*="填写标题"], input[type="text"][maxlength]').first();
    if (await titleSel.isVisible().catch(() => false)) {
      await titleSel.fill(TEST_TITLE.substring(0, 20));
      await page.waitForTimeout(500);
    }
    const bodySel = page.locator('.tiptap.ProseMirror, [contenteditable="true"][role="textbox"]').first();
    if (await bodySel.isVisible().catch(() => false)) {
      await bodySel.click();
      await page.waitForTimeout(300);
      await page.keyboard.type(TEST_CONTENT, { delay: 15 });
      await page.waitForTimeout(1500);
    } else {
      console.log('  未发现正文编辑器，跳过填写');
    }
  } catch (e) {
    console.log('  ⚠️', e.message);
  }
  await saveStep('填标题正文', await captureStepDom(page));

  // Step 4: 若有「生成图片」则点，否则尝试「下一步」
  console.log('\n→ Step 4: 生成图片 / 下一步');
  try {
    const genBtn = page.locator('span.edit-text-button-text:has-text("生成图片"), [class*="edit-text-button"]:has-text("生成图片"), button:has-text("生成图片")').first();
    if (await genBtn.isVisible().catch(() => false)) {
      await genBtn.scrollIntoViewIfNeeded();
      await genBtn.click({ force: true, timeout: 3000 });
      await page.waitForTimeout(6000);
    } else {
      const nextBtn = page.getByRole('button', { name: '下一步' });
      if (await nextBtn.isVisible().catch(() => false)) {
        await nextBtn.click({ timeout: 3000 });
        await page.waitForTimeout(4000);
      } else {
        console.log('  未找到生成图片/下一步，仅截图');
      }
    }
  } catch (e) {
    console.log('  ⚠️', e.message);
  }
  await saveStep('生成图片或下一步后', await captureStepDom(page));

  // Step 5: 若有「下一步」则点，进入发布页
  console.log('\n→ Step 5: 点击「下一步」进入发布页');
  try {
    const nextBtn = page.getByRole('button', { name: '下一步' });
    if (await nextBtn.isVisible().catch(() => false)) {
      await nextBtn.click({ timeout: 3000 });
      await page.waitForTimeout(4000);
    } else {
      console.log('  未找到「下一步」，当前可能已是发布页或写长文中间页');
    }
  } catch (e) {
    console.log('  ⚠️', e.message);
  }
  await saveStep('发布页', await captureStepDom(page));

  // Step 6: 发布页填标题（可选）、不点发布
  console.log('\n→ Step 6: 发布页填标题（不点发布）');
  try {
    const titleInput = page.locator('input[placeholder*="填写标题会有更多赞哦"], input[placeholder*="填写标题"], input[placeholder*="标题"]').first();
    await titleInput.waitFor({ state: 'visible', timeout: 3000 });
    await titleInput.fill(TEST_TITLE.substring(0, 30));
    await page.waitForTimeout(1000);
  } catch (_) {}
  await saveStep('发布页已填标题', await captureStepDom(page));

  const reportPath = path.join(STEPS_DIR, 'FLOW_REPORT.md');
  const reportJsonPath = path.join(ROOT, 'temp_assets', 'xhs_write_longform_full_flow.json');
  fs.writeFileSync(reportJsonPath, JSON.stringify({ ...report, stepsDetail: steps }, null, 2), 'utf8');

  const md = [
    '# 写长文完整探索',
    '',
    '**入口**：顶栏与「上传图文」并列的 **写长文** tab（不是上传图文下的文字配图）。',
    '',
    `探索时间: ${report.exploredAt}`,
    '',
    '## 步骤',
    ...report.steps.map((s) => `- **Step ${s.step}**: ${s.name} — \`${s.screenshot}\``),
    '',
    '## 输出',
    `- 截图目录: \`${STEPS_DIR}\``,
    `- 流程 JSON: \`${reportJsonPath}\``,
    '',
    '不点击「发布」，仅探索到发布页为止。',
  ].join('\n');
  fs.writeFileSync(reportPath, md, 'utf8');

  console.log('\n════════════════════════════════════════════════════════════');
  console.log('  探索完成（未点击发布）');
  console.log('  截图:', STEPS_DIR);
  console.log('  报告:', reportPath);
  console.log('  流程:', reportJsonPath);
  console.log('════════════════════════════════════════════════════════════\n');

  const noWait = process.argv.includes('--no-wait');
  if (!noWait) {
    console.log('浏览器保持打开 10 秒，或 --no-wait 立即关闭。');
    await page.waitForTimeout(10000);
  }
  await context.close().catch(() => {});
  if (browser) await browser.close().catch(() => {});
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
