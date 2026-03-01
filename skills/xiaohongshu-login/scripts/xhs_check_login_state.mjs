#!/usr/bin/env node
/**
 * 检查 xhs_storage_state.json 中是否同时具备主站与创作者站登录态
 * 用法: node skills/xiaohongshu-login/scripts/xhs_check_login_state.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..', '..');
const STORAGE_STATE_FILE = path.join(ROOT, 'temp_assets', 'xhs_storage_state.json');

function main() {
  if (!fs.existsSync(STORAGE_STATE_FILE)) {
    console.log('❌ 未找到登录态文件: temp_assets/xhs_storage_state.json');
    console.log('   请先运行: node skills/xiaohongshu-login/scripts/xhs_login.mjs');
    process.exit(1);
  }

  const raw = fs.readFileSync(STORAGE_STATE_FILE, 'utf8');
  let data;
  try {
    data = JSON.parse(raw);
  } catch (e) {
    console.log('❌ 登录态文件不是有效 JSON');
    process.exit(1);
  }

  const cookies = data.cookies || [];
  const origins = data.origins || [];

  // 按域名统计 cookie
  const byDomain = {};
  for (const c of cookies) {
    const d = c.domain || '';
    byDomain[d] = (byDomain[d] || 0) + 1;
  }

  // 主站：www.xiaohongshu.com 或 .xiaohongshu.com 上存在会话类 cookie
  const mainSiteCookieNames = ['web_session', 'id_token', 'a1', 'webId'];
  const hasMainCookies = cookies.some(
    (c) =>
      (c.domain === 'www.xiaohongshu.com' || c.domain === '.xiaohongshu.com') &&
      mainSiteCookieNames.includes(c.name)
  );
  const mainOrigin = origins.find((o) => o.origin === 'https://www.xiaohongshu.com');
  const hasMainLocalStorage = mainOrigin && (mainOrigin.localStorage || []).length > 0;

  // 创作者站：creator 相关 cookie 或 creator 的 origin
  const creatorCookieNames = [
    'access-token-creator.xiaohongshu.com',
    'x-user-id-creator.xiaohongshu.com',
    'galaxy_creator_session_id',
    'customer-sso-sid',
  ];
  const hasCreatorCookies = cookies.some(
    (c) =>
      c.domain === 'creator.xiaohongshu.com' ||
      (c.domain === '.xiaohongshu.com' && creatorCookieNames.includes(c.name))
  );
  const creatorOrigin = origins.find((o) => o.origin === 'https://creator.xiaohongshu.com');
  const hasCreatorLocalStorage =
    creatorOrigin &&
    (creatorOrigin.localStorage || []).some(
      (e) => e.name === 'USER_INFO' || e.name === 'USER_INFO_FOR_BIZ'
    );

  console.log('════════════════════════════════════════════════════════════');
  console.log('  登录态检查: temp_assets/xhs_storage_state.json');
  console.log('════════════════════════════════════════════════════════════\n');

  console.log('【主站】www.xiaohongshu.com（看回复/发评论）');
  console.log('  Cookie:  ', hasMainCookies ? '✅ 有会话类 (web_session/id_token/a1/webId)' : '❌ 未发现');
  console.log('  localStorage: ', hasMainLocalStorage ? '✅ 有' : '❌ 无');
  const mainOk = hasMainCookies || hasMainLocalStorage;
  console.log('  结论:   ', mainOk ? '✅ 具备主站登录态' : '❌ 缺少主站登录态');
  console.log('');

  console.log('【创作者站】creator.xiaohongshu.com（发布）');
  console.log('  Cookie:  ', hasCreatorCookies ? '✅ 有创作者相关' : '❌ 未发现');
  console.log('  localStorage: ', hasCreatorLocalStorage ? '✅ 有 USER_INFO' : '❌ 无');
  const creatorOk = hasCreatorCookies || hasCreatorLocalStorage;
  console.log('  结论:   ', creatorOk ? '✅ 具备创作者站登录态' : '❌ 缺少创作者站登录态');
  console.log('');

  console.log('────────────────────────────────────────────────────────────');
  if (mainOk && creatorOk) {
    console.log('✅ 双站登录态均存在，可用于发布、读评论、创作数据。');
  } else {
    console.log('⚠️ 有缺失。请重新运行: node skills/xiaohongshu-login/scripts/xhs_login.mjs');
    if (!mainOk) console.log('   - 主站：第一次弹窗完成主站登录后关闭窗口');
    if (!creatorOk) console.log('   - 创作者站：第二次弹窗完成创作者站登录后关闭窗口');
  }
  console.log('════════════════════════════════════════════════════════════\n');
}

main();
