#!/usr/bin/env node
/**
 * 测试：创作者平台登录态能否用于「用户端」（看/回评论在用户端，创作者后台无评论区）
 * 用法: node scripts/xhs_comments_test.mjs [--account=id]
 *
 * 1) 创作者平台 → 确认发布端已登录
 * 2) 用户端 www.xiaohongshu.com → 看同一 token 是否已登录（看评论、回复在笔记详情页下方）
 * 3) 笔记管理页 → 仅作入口参考；实际读评论用 xhs_read_comments.mjs 在用户端打开笔记详情
 */
import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const args = Object.fromEntries(
  process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
    const [k, v] = a.replace(/^--/, '').split('=');
    return [k, v ?? 'true'];
  })
);
const ACCOUNT = (args.account || '').trim() || null;
const PROFILE_DIR = path.join(ROOT, '.playwright-xhs-profile' + (ACCOUNT ? `-${ACCOUNT}` : ''));
const STORAGE_STATE_FILE = path.join(ROOT, 'temp_assets', 'xhs_storage_state' + (ACCOUNT ? `_${ACCOUNT}` : '') + '.json');

async function main() {
  console.log('════════════════════════════════════════════════════════════');
  console.log('  XHS 评论/用户端登录态测试');
  console.log('  Profile:', PROFILE_DIR);
  console.log('  若报 profile 已被占用，请先关闭之前 --login-only 打开的浏览器。');
  console.log('════════════════════════════════════════════════════════════\n');

  let context;
  let browser = null;
  if (fs.existsSync(STORAGE_STATE_FILE)) {
    console.log('🚀 使用已保存的登录态文件…');
    browser = await chromium.launch({ channel: 'chrome', headless: false, args: ['--disable-blink-features=AutomationControlled'] });
    context = await browser.newContext({
      storageState: STORAGE_STATE_FILE,
      viewport: { width: 1280, height: 900 },
    });
  } else {
    console.log('🚀 使用持久化 profile…');
    context = await chromium.launchPersistentContext(PROFILE_DIR, {
      channel: 'chrome',
      headless: false,
      viewport: { width: 1280, height: 900 },
      args: ['--disable-blink-features=AutomationControlled'],
    });
  }

  const page = context.pages()[0] || await context.newPage();

  // 1) 创作者平台 - 发布页
  console.log('1) 打开创作者平台（发布页）…');
  await page.goto('https://creator.xiaohongshu.com/publish/publish', { waitUntil: 'domcontentloaded', timeout: 20000 });
  await page.waitForTimeout(3000);
  const creatorUrl = page.url();
  const creatorOk = !creatorUrl.includes('login') && !creatorUrl.includes('passport');
  console.log('   创作者平台:', creatorOk ? '✅ 已登录' : '❌ 未登录 / 被重定向');
  console.log('   URL:', creatorUrl);

  // 2) 用户端 www.xiaohongshu.com
  console.log('\n2) 打开用户端（www.xiaohongshu.com）…');
  const userPage = await context.newPage();
  await userPage.goto('https://www.xiaohongshu.com/', { waitUntil: 'domcontentloaded', timeout: 20000 });
  await userPage.waitForTimeout(4000);
  const userUrl = userPage.url();
  const userHtml = await userPage.content().catch(() => '');
  const hasLoginLink = /登录|登 录|log.?in/i.test(userHtml) && /href.*passport|login/i.test(userHtml);
  const hasUserArea = /个人|我的|消息|avatar|user/i.test(userHtml);
  const userOk = userUrl.includes('xiaohongshu.com') && !userUrl.includes('passport') && (hasUserArea || !hasLoginLink);
  console.log('   用户端:', userOk ? '✅ 疑似已登录（可看页面是否有头像/我的）' : '❓ 未登录或需人工确认');
  console.log('   URL:', userUrl);

  // 3) 创作者平台 - 笔记管理（仅列笔记；看/回评论在用户端笔记详情页）
  console.log('\n3) 打开创作者平台 - 笔记管理（后台无评论区，看评论请用用户端笔记详情页）…');
  await page.goto('https://creator.xiaohongshu.com/creator/notemanage?roleType=creator', { waitUntil: 'domcontentloaded', timeout: 20000 });
  await page.waitForTimeout(3000);
  const noteUrl = page.url();
  const noteOk = !noteUrl.includes('login') && !noteUrl.includes('passport');
  console.log('   笔记管理:', noteOk ? '✅ 可访问' : '❌ 被重定向');
  console.log('   URL:', noteUrl);

  console.log('\n════════════════════════════════════════════════════════════');
  console.log('总结: 创作者 token 在用户端', userOk ? '可用' : '需在浏览器里人工确认');
  console.log('看/回评论：在用户端打开笔记详情页 www.xiaohongshu.com/explore/<笔记id>，评论区在笔记下方。');
  console.log('读评论脚本: node scripts/xhs_read_comments.mjs [--note=笔记id]');
  console.log('════════════════════════════════════════════════════════════\n');

  await new Promise((resolve) => process.on('SIGINT', resolve));
  await context.close().catch(() => {});
  if (browser) await browser.close().catch(() => {});
}

main().catch((e) => {
  console.error('❌', e.message);
  process.exit(1);
});
