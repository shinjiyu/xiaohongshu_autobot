#!/usr/bin/env node
/**
 * 小红书双站登录工作流（弹出两次浏览器，以手动关闭窗口为完成）
 *
 * 需要两个网站的登录态：
 * - 主站 www.xiaohongshu.com — 看回复、发评论
 * - 创作者站 creator.xiaohongshu.com — 发布
 *
 * 交互流程：
 * 1) 第一次弹出浏览器：打开主站探索页 → 完成主站登录后 **手动关闭浏览器窗口** → 脚本保存主站登录态
 * 2) 第二次弹出浏览器：打开创作者站（已带入主站登录态）→ 完成创作者站登录后 **手动关闭浏览器窗口** → 脚本保存双站登录态并退出
 *
 * 用法: node skills/xiaohongshu-login/scripts/xhs_login.mjs
 * 输出: temp_assets/xhs_storage_state.json
 */
import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..', '..');
const STORAGE_STATE_FILE = path.join(ROOT, 'temp_assets', 'xhs_storage_state.json');

const SITE_MAIN_EXPLORE = 'https://www.xiaohongshu.com/explore';
const SITE_CREATOR = 'https://creator.xiaohongshu.com/publish/publish';

const CLOSE_TIMEOUT_MS = 600000; // 单次最多等 10 分钟

const launchOpts = {
  channel: 'chrome',
  headless: false,
  args: ['--disable-blink-features=AutomationControlled'],
};
const contextOpts = {
  viewport: { width: 1280, height: 900 },
};

async function main() {
  console.log('════════════════════════════════════════════════════════════');
  console.log('  小红书双站登录（以关闭浏览器窗口为完成）');
  console.log('  主站: www.xiaohongshu.com（看回复/发评论）');
  console.log('  创作者站: creator.xiaohongshu.com（发布）');
  console.log('════════════════════════════════════════════════════════════\n');

  fs.mkdirSync(path.dirname(STORAGE_STATE_FILE), { recursive: true });

  // ── 第一次：主站 ──
  console.log('【步骤 1/2】主站登录');
  console.log('  即将弹出浏览器，打开主站探索页。');
  console.log('  → 请完成主站登录后，直接关闭浏览器窗口。\n');

  let browser = await chromium.launch(launchOpts);
  let context = await browser.newContext(contextOpts);
  const page1 = await context.newPage();
  await page1.goto(SITE_MAIN_EXPLORE, { waitUntil: 'load', timeout: 30000 });
  await page1.waitForTimeout(1000);

  await page1.waitForEvent('close', { timeout: CLOSE_TIMEOUT_MS }).catch(() => {
    console.log('  ⏱️ 等待关闭超时。');
  });
  await context.storageState({ path: STORAGE_STATE_FILE });
  await context.close().catch(() => {});
  await browser.close().catch(() => {});

  console.log('  ✅ 已保存主站登录态。\n');

  // ── 第二次：创作者站 ──
  console.log('【步骤 2/2】创作者站登录');
  console.log('  即将再次弹出浏览器，打开创作者站（已带入主站登录态）。');
  console.log('  → 请完成创作者站登录后，直接关闭浏览器窗口。\n');

  browser = await chromium.launch(launchOpts);
  context = await browser.newContext({
    ...contextOpts,
    storageState: STORAGE_STATE_FILE,
  });
  const page2 = await context.newPage();
  await page2.goto(SITE_CREATOR, { waitUntil: 'domcontentloaded', timeout: 20000 });
  await page2.waitForTimeout(1000);

  await page2.waitForEvent('close', { timeout: CLOSE_TIMEOUT_MS }).catch(() => {
    console.log('  ⏱️ 等待关闭超时。');
  });
  await context.storageState({ path: STORAGE_STATE_FILE });
  await context.close().catch(() => {});
  await browser.close().catch(() => {});

  console.log('  ✅ 已保存双站登录态。');
  console.log('\n✅ 登录态已写入: ' + STORAGE_STATE_FILE);
  console.log('   发布、读评论、创作数据等脚本将共用此登录态。\n');
}

main().catch((e) => {
  console.error('❌', e.message);
  process.exit(1);
});
