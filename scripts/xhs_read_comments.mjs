#!/usr/bin/env node
/**
 * 阅读小红书「评论」— 用户端笔记详情页（创作者后台没有评论区）
 *
 * 读评论方式（探索结论）：
 * 1) 优先用评论 API：edith.xiaohongshu.com/api/sns/web/v2/comment/page?note_id=xxx&xsec_token=...
 *    需从「我」页点入笔记或带 token 的 URL 才能稳定打开详情；直接 /explore/xxx 可能 404。
 * 2) 备选：DOM 抽取（comments-el、[class*="comment"] 等）。
 *
 * 用法:
 *   node scripts/xhs_read_comments.mjs --note=笔记id   # 自动：首页→我→该笔记→抓评论 API + DOM
 *   node scripts/xhs_read_comments.mjs                 # 打开首页，你手动点进笔记后按回车再抽评论
 *   node scripts/xhs_read_comments.mjs --account=id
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
const NOTE_ID = (args.note || '').trim() || null;
const PROFILE_DIR = path.join(ROOT, '.playwright-xhs-profile' + (ACCOUNT ? `-${ACCOUNT}` : ''));
const STORAGE_STATE_FILE = path.join(ROOT, 'temp_assets', 'xhs_storage_state' + (ACCOUNT ? `_${ACCOUNT}` : '') + '.json');
const MY_PAGE_FILE = path.join(ROOT, 'temp_assets', 'xhs_my_page.json');

function getFirstNoteIdFromMyPage() {
  if (NOTE_ID) return NOTE_ID;
  if (!fs.existsSync(MY_PAGE_FILE)) return null;
  const data = JSON.parse(fs.readFileSync(MY_PAGE_FILE, 'utf8'));
  const href = data.noteLinks?.[0]?.href;
  const m = href && href.match(/\/explore\/([a-f0-9]+)/i);
  return m ? m[1] : null;
}

/** @param apiData - 评论 API 返回的 data 对象：{ comments: [], has_more, ... } */
function parseCommentItems(apiData) {
  const list = apiData?.comments;
  if (!Array.isArray(list)) return [];
  return list.map((c) => {
    if (typeof c === 'string') return { content: c, user: null };
    const content = c.content ?? c.desc ?? c.text ?? c.msg ?? '';
    const user = c.user ?? c.nickname ?? null;
    const name = user && (typeof user === 'string' ? user : user.nickname ?? user.nick_name);
    return { content: String(content).trim(), user: name || null };
  });
}

async function main() {
  console.log('════════════════════════════════════════════════════════════');
  console.log('  XHS 阅读评论（用户端笔记详情页）');
  console.log('  说明：创作者后台无评论区，看/回评论在 www.xiaohongshu.com 笔记页下方');
  console.log('════════════════════════════════════════════════════════════\n');

  const noteIdToOpen = getFirstNoteIdFromMyPage() || NOTE_ID;
  let capturedCommentPayload = null;

  let context;
  let browser = null;
  if (fs.existsSync(STORAGE_STATE_FILE)) {
    console.log('🚀 使用已保存的登录态…');
    browser = await chromium.launch({ channel: 'chrome', headless: false, args: ['--disable-blink-features=AutomationControlled'] });
    context = await browser.newContext({
      storageState: STORAGE_STATE_FILE,
      viewport: { width: 1280, height: 900 },
    });
  } else {
    console.log('🚀 使用持久化 profile…');
    try {
      context = await chromium.launchPersistentContext(PROFILE_DIR, {
        channel: 'chrome',
        headless: false,
        viewport: { width: 1280, height: 900 },
        args: ['--disable-blink-features=AutomationControlled'],
      });
    } catch (e) {
      if (e.message && (e.message.includes('ProcessSingleton') || e.message.includes('profile'))) {
        console.log('❌ Profile 正在被其他 Chrome 使用（与 .cursor/skills/xiaohongshu-publish 故障排除一致）。');
        console.log('   处理：关闭已打开的 Chrome 后重试；或删除 .playwright-xhs-profile/SingletonLock 等锁文件后重试。登录模式勿强杀进程，用 Ctrl+C 退出。');
      } else {
        throw e;
      }
      process.exit(1);
    }
  }

  const page = context.pages()[0] || await context.newPage();

  page.on('response', async (res) => {
    const u = res.url();
    if (!/edith\.xiaohongshu\.com\/api\/sns\/web\/v2\/comment\/page/i.test(u)) return;
    try {
      const body = await res.text().catch(() => '');
      if (body.length > 0 && body.length < 500000) {
        const json = JSON.parse(body);
        if (json && json.data && Array.isArray(json.data.comments)) capturedCommentPayload = json.data;
      }
    } catch (_) {}
  });

  if (noteIdToOpen) {
    console.log('1) 打开用户端并进入「我」…');
    await page.goto('https://www.xiaohongshu.com/', { waitUntil: 'domcontentloaded', timeout: 20000 });
    await page.waitForTimeout(2500);
    for (const sel of [page.getByRole('link', { name: '我' }), page.locator('a:has-text("我")').first()]) {
      try {
        await sel.click({ timeout: 5000 });
        break;
      } catch (_) {}
    }
    await page.waitForTimeout(3000);

    console.log('2) 进入笔记详情（从「我」页链接，带 xsec_token）…');
    await page.evaluate(() => window.scrollTo(0, 400));
    await page.waitForTimeout(1000);
    const noteUrl = await page.evaluate((nid) => {
      const a = document.querySelector(`a[href*="/user/profile/"][href*="/${nid}"]`) || document.querySelector('a[href*="/explore/"]');
      return a ? a.getAttribute('href') : null;
    }, noteIdToOpen);
    if (noteUrl) {
      const full = noteUrl.startsWith('http') ? noteUrl : 'https://www.xiaohongshu.com' + noteUrl;
      await page.goto(full, { waitUntil: 'domcontentloaded', timeout: 15000 });
    } else {
      await page.goto(`https://www.xiaohongshu.com/explore/${noteIdToOpen}`, { waitUntil: 'domcontentloaded', timeout: 15000 });
    }
    await page.waitForTimeout(4000);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(2500);
  } else {
    console.log('1) 打开用户端首页…');
    await page.goto('https://www.xiaohongshu.com/', { waitUntil: 'domcontentloaded', timeout: 20000 });
    await page.waitForTimeout(4000);
    console.log('\n请在此浏览器中：进入「我的」→ 点进一篇笔记。进入笔记详情后，在终端按回车。\n');
    await new Promise((r) => process.stdin.once('data', r));
    await page.waitForTimeout(2000);
  }

  if (page.url().includes('login') || page.url().includes('passport')) {
    console.log('❌ 用户端未登录。请先在用户端登录或使用已登录 profile。');
    await context.close().catch(() => {});
    if (browser) await browser.close().catch(() => {});
    process.exit(1);
  }

  const fromApi = parseCommentItems(capturedCommentPayload);
  if (fromApi.length > 0) {
    console.log('\n--- 评论（来自 API，前 80 条）---\n');
    fromApi.slice(0, 80).forEach((c, i) => {
      const who = c.user ? ` [${c.user}]` : '';
      console.log(`[${i + 1}]${who} ${c.content}`);
    });
    console.log('\n--- 结束 ---\n');
  } else {
    console.log('3) 从页面 DOM 抽取评论（API 未抓到或该笔记无评论）…');
    const fromDom = await page.evaluate(() => {
      const out = [];
      const seen = new Set();
      const sel = [
        '.comments-el [class*="content"]',
        '[class*="comment"] [class*="content"]',
        '[class*="comment"] [class*="desc"]',
        '[class*="comment"] [class*="text"]',
        '[class*="note-comment"]',
        '[class*="comment-item"]',
        '[class*="reply"] [class*="content"]',
        'section[class*="comment"] p',
        '[class*="CommentItem"]',
      ];
      for (const s of sel) {
        try {
          document.querySelectorAll(s).forEach((el) => {
            const t = (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 400);
            if (t.length > 2 && !seen.has(t) && !/这是一片荒地|点击评论|暂无评论/i.test(t)) {
              seen.add(t);
              out.push(t);
            }
          });
        } catch (_) {}
      }
      return out.slice(0, 80);
    });
    if (fromDom.length > 0) {
      console.log('\n--- 当前页评论区（DOM，前 80 条）---\n');
      fromDom.forEach((c, i) => console.log(`[${i + 1}] ${c}`));
      console.log('\n--- 结束 ---\n');
    } else {
      if (capturedCommentPayload && Array.isArray(capturedCommentPayload?.comments) && capturedCommentPayload.comments.length === 0) {
        console.log('   该笔记暂无评论（API 已返回空列表）。');
      } else {
        console.log('   未解析到评论（可能未在笔记详情页，或页面结构已变）。');
      }
      console.log('   笔记详情建议从「我」页点入，或使用 --note=笔记id（且先跑一次 xhs_explore_comments_step.mjs 生成 xhs_my_page.json）。');
    }
  }

  console.log('浏览器保持打开。按 Ctrl+C 退出。\n');
  await new Promise((resolve) => process.on('SIGINT', resolve));
  await context.close().catch(() => {});
  if (browser) await browser.close().catch(() => {});
}

main().catch((e) => {
  console.error('❌', e.message);
  process.exit(1);
});
