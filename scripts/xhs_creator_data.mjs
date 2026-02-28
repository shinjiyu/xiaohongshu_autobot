#!/usr/bin/env node
/**
 * 创作者平台 — 拉取创作数据（数据中心 / 数据分析）
 * 入口：https://creator.xiaohongshu.com/statistics/data-analysis
 * 输出：temp_assets/xhs_creator_data.json（请求/响应片段 + 页面数据摘要）
 * 用法: node scripts/xhs_creator_data.mjs [--account=id]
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
const OUT_FILE = path.join(ROOT, 'temp_assets', 'xhs_creator_data.json');

const CREATOR_DATA_URL = 'https://creator.xiaohongshu.com/statistics/data-analysis';

async function main() {
  console.log('════════════════════════════════════════════════════════════');
  console.log('  XHS 创作者平台 — 拉取创作数据');
  console.log('  入口:', CREATOR_DATA_URL);
  console.log('════════════════════════════════════════════════════════════\n');

  const capture = {
    url: null,
    title: null,
    requests: [],
    responses: [],
    dataRelatedResponses: [],
    domSummary: null,
    conclusion: null,
  };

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
        console.log('❌ Profile 占用。请关闭已打开的 Chrome 或删除 .playwright-xhs-profile/SingletonLock 后重试。');
      } else throw e;
      process.exit(1);
    }
  }

  const page = context.pages()[0] || await context.newPage();

  page.on('request', (req) => {
    const u = req.url();
    if (/creator\.xiaohongshu|api\.xiaohongshu|statistics|data|analytics/i.test(u)) {
      capture.requests.push({ url: u, method: req.method() });
    }
  });
  page.on('response', async (res) => {
    const u = res.url();
    if (!/creator\.xiaohongshu|api\.|statistics|data|analytics/i.test(u)) return;
    try {
      const ct = res.headers()['content-type'] || '';
      if (ct.includes('json')) {
        const body = await res.text().catch(() => '');
        if (body.length > 0 && body.length < 200000) {
          const isData = /data|stat|overview|dashboard|metric|note|content|fans|exposure|click/i.test(u) ||
            (body.length < 100000 && /"data"|"list"|"total"|"count"|浏览量|点赞|评论|曝光/i.test(body));
          capture.responses.push({
            url: u,
            status: res.status(),
            bodyLength: body.length,
            dataRelated: isData,
          });
          if (isData) {
            try {
              const json = JSON.parse(body);
              capture.dataRelatedResponses.push({
                url: u,
                status: res.status(),
                dataPreview: typeof json?.data !== 'undefined' ? JSON.stringify(json.data).slice(0, 8000) : body.slice(0, 8000),
              });
            } catch (_) {
              capture.dataRelatedResponses.push({ url: u, status: res.status(), dataPreview: body.slice(0, 8000) });
            }
          }
        }
      }
    } catch (_) {}
  });

  console.log('1) 打开创作者平台（发布页确认登录）…');
  await page.goto('https://creator.xiaohongshu.com/publish/publish', { waitUntil: 'domcontentloaded', timeout: 20000 });
  await page.waitForTimeout(3000);

  if (page.url().includes('login') || page.url().includes('passport')) {
    console.log('❌ 创作者平台未登录。请先运行 node scripts/publish_xhs.mjs --login-only 完成登录。');
    capture.conclusion = { success: false, reason: 'not_logged_in' };
    fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
    fs.writeFileSync(OUT_FILE, JSON.stringify(capture, null, 2), 'utf8');
    await context.close().catch(() => {});
    if (browser) await browser.close().catch(() => {});
    process.exit(1);
  }

  console.log('2) 进入数据分析页…');
  await page.goto(CREATOR_DATA_URL, { waitUntil: 'domcontentloaded', timeout: 20000 });
  await page.waitForTimeout(5000);

  capture.url = page.url();
  capture.title = await page.title().catch(() => '');

  if (page.url().includes('login') || page.url().includes('passport')) {
    console.log('   数据分析页被重定向到登录，可能需认证创作者权限。');
    capture.conclusion = { success: false, reason: 'data_page_redirect_to_login' };
  } else {
    console.log('3) 抓取页面数据摘要（数字、卡片、表格）…');
    capture.domSummary = await page.evaluate(() => {
      const numbers = [];
      document.querySelectorAll('[class*="number"],[class*="count"],[class*="stat"],[class*="data"],[class*="metric"]').forEach((el) => {
        const t = (el.textContent || '').trim().replace(/\s+/g, ' ');
        if (/^\d+([.,]\d+)?[%万亿]?$/.test(t) || (t.length < 30 && /\d+/.test(t))) numbers.push(t);
      });
      const cards = [];
      document.querySelectorAll('[class*="card"],[class*="Card"]').forEach((el, i) => {
        if (i > 20) return;
        const t = (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 200);
        if (t.length > 3) cards.push(t);
      });
      const mainText = (document.body?.innerText || '').replace(/\s+/g, '\n').trim().slice(0, 4000);
      return {
        numberSamples: [...new Set(numbers)].slice(0, 40),
        cardSamples: cards.slice(0, 15),
        mainTextSample: mainText.slice(0, 2500),
      };
    });
    capture.conclusion = {
      success: true,
      dataApiCount: capture.dataRelatedResponses.length,
      hint: capture.dataRelatedResponses.length
        ? '已捕获与数据相关的 API 响应，见 dataRelatedResponses'
        : '未捕获到明显的数据 API，可查看 responses 与 domSummary',
    };
  }

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(capture, null, 2), 'utf8');

  console.log('\n已写入:', OUT_FILE);
  console.log('当前 URL:', capture.url);
  console.log('请求数:', capture.requests.length);
  console.log('响应数:', capture.responses.length);
  console.log('数据相关响应数:', capture.dataRelatedResponses.length);
  if (capture.dataRelatedResponses.length) {
    capture.dataRelatedResponses.slice(0, 5).forEach((r, i) => console.log(' ', i + 1, r.url.slice(0, 90)));
  }
  if (capture.domSummary) {
    console.log('页面数字样本:', capture.domSummary.numberSamples?.length ?? 0);
    if (capture.domSummary.numberSamples?.length) {
      console.log('   ', capture.domSummary.numberSamples.slice(0, 15).join(', '));
    }
  }
  console.log('\n结论:', capture.conclusion?.hint || capture.conclusion?.reason);

  console.log('\n浏览器 8 秒后关闭。');
  await page.waitForTimeout(8000);
  await context.close().catch(() => {});
  if (browser) await browser.close().catch(() => {});
}

main().catch((e) => {
  console.error('❌', e.message);
  process.exit(1);
});
