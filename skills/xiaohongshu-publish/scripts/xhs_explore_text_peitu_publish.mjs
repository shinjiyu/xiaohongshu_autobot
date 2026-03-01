#!/usr/bin/env node
/**
 * 自主探索「上传图文 → 文字配图」发布流程：每步截图 + 采集当前页输入框/按钮/关键文案，
 * 输出到 temp_assets/explore_steps/，便于分析每屏要填什么、要点什么，最终打通发布。
 * 用法: node skills/xiaohongshu-publish/scripts/xhs_explore_text_peitu_publish.mjs
 */
import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..', '..');
const STORAGE_STATE_FILE = path.join(ROOT, 'temp_assets', 'xhs_storage_state.json');
const PUBLISH_URL = 'https://creator.xiaohongshu.com/publish/publish';
const OUT_DIR = path.join(ROOT, 'temp_assets', 'explore_steps');

function dumpDom() {
  const inputs = Array.from(document.querySelectorAll('input, textarea')).map((el) => ({
    tag: el.tagName.toLowerCase(),
    type: (el.getAttribute('type') || 'text').toLowerCase(),
    placeholder: (el.getAttribute('placeholder') || '').slice(0, 120),
    name: (el.getAttribute('name') || '').slice(0, 80),
    accept: (el.getAttribute('accept') || '').slice(0, 100),
    id: (el.getAttribute('id') || '').slice(0, 60),
  }));
  const buttons = Array.from(document.querySelectorAll('button, [role="button"]')).map((el) => ({
    text: (el.textContent || '').trim().slice(0, 50),
    tag: el.tagName.toLowerCase(),
  })).filter((b) => b.text.length > 0);
  const links = Array.from(document.querySelectorAll('a')).map((el) => ({
    text: (el.textContent || '').trim().slice(0, 50),
    href: (el.getAttribute('href') || '').slice(0, 80),
  })).filter((l) => l.text.length > 0 && l.text.length < 40);
  const keyText = [];
  const walk = (el, re) => {
    if (!el || keyText.length > 100) return;
    if (el.nodeType === Node.ELEMENT_NODE) {
      const t = (el.textContent || '').trim();
      if (re.test(t) && t.length < 60 && el.children.length === 0) {
        keyText.push({ tag: el.tagName.toLowerCase(), text: t.slice(0, 60), className: (el.className || '').slice(0, 80) });
      }
      for (const c of el.children) walk(c, re);
    }
  };
  walk(document.body, /生成|发布|封面|配图|上传|标题|正文|填写|发布笔记/);
  const fileInputs = Array.from(document.querySelectorAll('input[type="file"]')).map((el) => ({
    accept: (el.getAttribute('accept') || '').slice(0, 100),
    multiple: el.hasAttribute('multiple'),
  }));
  const contentEditables = Array.from(document.querySelectorAll('[contenteditable="true"]')).map((el) => ({
    className: (el.className || '').slice(0, 100),
    role: el.getAttribute('role') || '',
  }));
  return { inputs, buttons, links, keyText, fileInputs, contentEditables };
}

async function captureStep(page, stepName, note = '') {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const prefix = path.join(OUT_DIR, stepName);
  await page.screenshot({ path: `${prefix}.png`, fullPage: true });
  const dom = await page.evaluate(dumpDom);
  const report = { step: stepName, note, url: page.url(), ...dom, capturedAt: new Date().toISOString() };
  fs.writeFileSync(`${prefix}.json`, JSON.stringify(report, null, 2), 'utf8');
  console.log(`  [${stepName}] 截图 + DOM 已保存`);
  return report;
}

async function main() {
  console.log('════════════════════════════════════════════════════════════');
  console.log('  自主探索：上传图文 → 文字配图 发布流程');
  console.log('  每步截图与 DOM 输出到 temp_assets/explore_steps/');
  console.log('════════════════════════════════════════════════════════════\n');

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const useStorage = fs.existsSync(STORAGE_STATE_FILE);
  let browser = null;
  let context;

  if (useStorage) {
    browser = await chromium.launch({ channel: 'chrome', headless: false, args: ['--disable-blink-features=AutomationControlled'] });
    context = await browser.newContext({ storageState: STORAGE_STATE_FILE, viewport: { width: 1400, height: 1100 } });
  } else {
    context = await chromium.launchPersistentContext(path.join(ROOT, '.playwright-xhs-profile'), {
      channel: 'chrome', headless: false, viewport: { width: 1400, height: 1100 }, args: ['--disable-blink-features=AutomationControlled'],
    });
  }

  const page = context.pages()[0] || await context.newPage();

  await page.goto(PUBLISH_URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(4000);
  if (page.url().includes('login') || page.url().includes('passport')) {
    console.log('未登录，请先执行登录后重试');
    await context.close().catch(() => {});
    if (browser) await browser.close().catch(() => {});
    process.exit(1);
  }

  await captureStep(page, 'step_00_landing', '发布页首屏');

  console.log('\n→ 点击「上传图文」');
  const uploadTab = page.locator('span:text-is("上传图文"), div:text-is("上传图文"), a:text-is("上传图文"), [class*="tab"]:has-text("上传图文")').first();
  await uploadTab.click({ timeout: 8000 });
  await page.waitForTimeout(4000);
  await captureStep(page, 'step_01_upload_tab', '已切到上传图文');

  console.log('\n→ 点击「文字配图」');
  const textTab = page.locator('span:text-is("文字配图"), div:text-is("文字配图"), button:has-text("文字配图"), [role="button"]:has-text("文字配图")').first();
  await textTab.click({ timeout: 6000 });
  await page.waitForTimeout(5000);
  await captureStep(page, 'step_02_text_peitu', '已切到文字配图');

  const TEST_TITLE = '【探索】上传图文-文字配图';
  const TEST_BODY = '这是探索脚本自动填入的正文，用于分析当前页有哪些输入与按钮。';

  console.log('\n→ 尝试填写标题');
  let titleFilled = false;
  for (const sel of ['input[placeholder*="标题"]', 'input[placeholder*="填写"]', '.c-input_inner input', 'input[maxlength]']) {
    try {
      const el = page.locator(sel).first();
      await el.waitFor({ state: 'visible', timeout: 2000 });
      await el.fill('');
      await el.fill(TEST_TITLE.slice(0, 30));
      titleFilled = true;
      console.log('  标题已填:', sel);
      break;
    } catch (_) {}
  }
  if (!titleFilled) console.log('  未找到标题框');
  await page.waitForTimeout(500);

  console.log('\n→ 尝试填写正文');
  let bodyFilled = false;
  for (const sel of ['.tiptap.ProseMirror', '[contenteditable="true"]', '.ql-editor', '[role="textbox"]']) {
    try {
      const el = page.locator(sel).first();
      await el.waitFor({ state: 'visible', timeout: 3000 });
      await el.click();
      await page.keyboard.press('Control+a');
      await page.keyboard.type(TEST_BODY, { delay: 8 });
      bodyFilled = true;
      console.log('  正文已填:', sel);
      break;
    } catch (_) {}
  }
  if (!bodyFilled) console.log('  未找到正文框');
  await page.waitForTimeout(2000);
  await captureStep(page, 'step_03_after_fill', '填完标题+正文后');

  console.log('\n→ 点击「生成图片」（须先填正文，按钮才可点；DOM 为 span.edit-text-button-text）');
  try {
    const genBtn = page.locator('span.edit-text-button-text:has-text("生成图片")').first();
    await genBtn.waitFor({ state: 'visible', timeout: 5000 });
    await genBtn.scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    await genBtn.click({ force: true, timeout: 3000 });
    await page.waitForTimeout(8000);
    console.log('  已点击生成图片');
  } catch (e1) {
    try {
      const genParent = page.locator('[class*="edit-text-button"]').filter({ hasText: '生成图片' }).first();
      await genParent.click({ force: true, timeout: 3000 });
      await page.waitForTimeout(8000);
      console.log('  已点击生成图片(父元素)');
    } catch (e2) {
      console.log('  点击生成图片失败:', e2.message);
    }
  }
  await captureStep(page, 'step_04_after_generate_image', '点击生成图片后');

  console.log('\n→ 点击「下一步」');
  try {
    const nextBtn = page.getByRole('button', { name: '下一步' });
    await nextBtn.waitFor({ state: 'visible', timeout: 5000 });
    await nextBtn.click({ timeout: 3000 });
    await page.waitForTimeout(5000);
    console.log('  已点击下一步');
  } catch (e) {
    console.log('  未找到或未点击下一步:', e.message);
  }
  await captureStep(page, 'step_05_after_next', '点击下一步后');

  console.log('\n→ 查找发布按钮并滚动到可见');
  try {
    const publishBtn = page.locator('button:has-text("发布"), button:has-text("发布笔记"), [role="button"]:has-text("发布")').first();
    await publishBtn.scrollIntoViewIfNeeded({ timeout: 5000 });
    await page.waitForTimeout(1000);
  } catch (_) {
    await page.evaluate(() => { window.scrollTo(0, document.body.scrollHeight); document.documentElement.scrollTop = document.documentElement.scrollHeight; });
    await page.mouse.wheel(0, 600);
    await page.waitForTimeout(1000);
  }
  await captureStep(page, 'step_06_before_publish', '发布前最后一屏');

  const summaryPath = path.join(OUT_DIR, 'summary.json');
  const summary = {
    steps: ['step_00_landing', 'step_01_upload_tab', 'step_02_text_peitu', 'step_03_after_fill', 'step_04_after_generate_image', 'step_05_after_next', 'step_06_before_publish'],
    outDir: OUT_DIR,
    capturedAt: new Date().toISOString(),
  };
  fs.writeFileSync(summaryPath, JSON.stringify(summary, null, 2), 'utf8');
  console.log('\n探索完成。输出目录:', OUT_DIR);
  console.log('请查看各 step_*.png 与 step_*.json，据此分析每步需填什么、点什么。');
  await context.close().catch(() => {});
  if (browser) await browser.close().catch(() => {});
}

main().catch((e) => { console.error(e); process.exit(1); });
