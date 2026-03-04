#!/usr/bin/env node
/**
 * 小红书批量发布脚本 — Playwright + Chrome 持久化 profile
 *
 * 用法（项目根执行）:
 *   node skills/xiaohongshu-publish/scripts/xhs_publish_image_text.mjs [--creature=id] [--all] [--dry-run] [--test-upload] [--login-only] [--login-qr] [--check-login] 等
 *   推荐双站登录：node skills/xiaohongshu-login/scripts/xhs_login.mjs
 */
import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import readline from 'readline';
import { fileURLToPath } from 'url';
import { addTopicTag } from './lib/xhs_add_topic_tag.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..', '..');
const BASE = path.join(ROOT, 'docs/creatures/creatures');
const INDEX_PATH = path.join(ROOT, 'docs/creatures/images/index.json');

/** 从 index 取「主图」：ID 一张（优先 watercolor），生活图每场景一张（优先 watercolor[0]），不发旧图/concept 重复/多余 .02 */
function getImagesFromIndex(creatureId) {
  try {
    const raw = fs.readFileSync(INDEX_PATH, 'utf8');
    const index = JSON.parse(raw);
    const c = index.creatures?.[creatureId];
    if (!c) return [];
    const out = [];
    const doc = (rel) => path.join(ROOT, 'docs', rel.replace(/^\//, ''));
    if (c.id_card) {
      const idPath = c.id_card.watercolor || c.id_card.concept || Object.values(c.id_card).find(v => typeof v === 'string');
      if (idPath) out.push(doc(idPath));
    }
    if (c.lifestyle) {
      for (const [scene, styles] of Object.entries(c.lifestyle)) {
        const arr = styles.watercolor || styles.concept;
        const first = Array.isArray(arr) ? arr[0] : arr;
        if (first) out.push(doc(first));
      }
    }
    return out.filter(p => fs.existsSync(p));
  } catch (e) {
    return [];
  }
}

const args = Object.fromEntries(
  process.argv.slice(2).map(a => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v || 'true']; })
);
const DRY_RUN = args['dry-run'] === 'true';
const LOGIN_ONLY = args['login-only'] === 'true';
const LOGIN_QR_ONLY = args['login-qr-only'] === 'true';
const LOGIN_QR = args['login-qr'] === 'true';
const CHECK_LOGIN = args['check-login'] === 'true';
const PUBLISH_ALL = args['all'] === 'true';
const ONLY_CREATURE = args['creature'] || null;
const FORCE_REPUBLISH = args['force'] === 'true';
/** 只发非陆（CR.shadow.*），可配合 --exclude 排除已发 */
const SHADOW_ONLY = args['shadow-only'] === 'true';
const EXCLUDE_IDS = (args['exclude'] || '')
  .split(',')
  .map(s => s.trim())
  .filter(Boolean);
/** 上传图文·上传图片 流程测试：用新内容+单图跑一遍，不加 --publish 则不点发布 */
const TEST_UPLOAD = args['test-upload'] === 'true';
const TEST_NO_PUBLISH = args['no-publish'] === 'true';

const PROFILE_DIR = path.join(ROOT, '.playwright-xhs-profile');
const STATUS_FILE = path.join(ROOT, 'temp_assets', 'xhs_publish_image_text_status.json');
/** 登录态（xhs_login.mjs 或 --login-qr/--login-only 导出）；无则使用持久化 profile */
const STORAGE_STATE_FILE = path.join(ROOT, 'temp_assets', 'xhs_storage_state.json');

/** 无头浏览器「模拟真实 Chrome」的启动参数与 context 选项（扫码登录等复用） */
const HEADLESS_LAUNCH_OPTIONS = {
  channel: 'chrome',
  headless: true,
  args: [
    '--disable-blink-features=AutomationControlled',
    '--disable-features=IsolateOrigins,site-per-process',
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-dev-shm-usage',
    '--disable-accelerated-2d-canvas',
    '--disable-gpu',
    '--window-size=1280,900',
  ],
};
const REAL_CHROME_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const HEADLESS_CONTEXT_OPTIONS = {
  viewport: { width: 1280, height: 900 },
  userAgent: REAL_CHROME_UA,
  locale: 'zh-CN',
  timezoneId: 'Asia/Shanghai',
  extraHTTPHeaders: {
    'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
    'Sec-Ch-Ua': '"Google Chrome";v="131", "Chromium";v="131", "Not_A Brand";v="24"',
    'Sec-Ch-Ua-Mobile': '?0',
    'Sec-Ch-Ua-Platform': '"macOS"',
  },
  javaScriptEnabled: true,
};

// ════════════════════════════════════════════
// 发布队列
// ════════════════════════════════════════════
const PUBLISH_QUEUE = [
  // ── Round 1 (already published) ──
  { id: 'CR.aquatic.saltvein_algal_mat_beast', name_cn: '盐脉藻毯兽', zone: '草海台地' },
  { id: 'CR.aquatic.westwind_membrane_whale', name_cn: '西风振膜鲸', zone: '西风翠坪' },
  { id: 'CR.aquatic.seagrass_detritivore_mite', name_cn: '草毯碎屑螨', zone: '草海台地' },
  { id: 'CR.aquatic.flatroot_drifter', name_cn: '翠坪浮根虫', zone: '西风翠坪' },
  { id: 'CR.aquatic.salt_corpse_mycelium', name_cn: '盐尸菌丝鲸', zone: '金蛇盐道' },
  { id: 'CR.aquatic.halocline_parasite', name_cn: '跃盐寄生鳍', zone: '紫潮边界' },
  { id: 'CR.aquatic.shadow_feeding_shrimp', name_cn: '影食螨虾', zone: '翠迷洋' },
  { id: 'CR.aquatic.luminous_spinevine_fish', name_cn: '夜光脊藤鱼', zone: '心洼翠池' },
  { id: 'CR.aquatic.abyss_edge_cleaner', name_cn: '渊缘清洁触', zone: '深海边缘' },
  { id: 'CR.aquatic.island_anchor_saltsprout_bird', name_cn: '岛锚盐芽鸟', zone: '群岛锚点' },
  { id: 'CR.aquatic.plant_mimic_fish', name_cn: '拟态鱼', zone: '贫盐口袋' },
  { id: 'CR.aquatic.salt_regulator_fish', name_cn: '盐度调节鱼', zone: '紫潮边界' },
  { id: 'CR.aquatic.umbrella_shelter_fish', name_cn: '伞下鱼', zone: '贫盐口袋' },
  // ── Round 2 — 20 new creatures ──
  { id: 'CR.aquatic.thermocline_vortex_seeker', name_cn: '温跃涡探鱿', zone: '深海边缘' },
  { id: 'CR.aquatic.reef_rim_anchor_worm', name_cn: '礁缘锚虫', zone: '深海边缘' },
  { id: 'CR.aquatic.seagrass_pulse_ray', name_cn: '草海脉鳐', zone: '草海台地' },
  { id: 'CR.aquatic.drift_spore_collector', name_cn: '漂孢采集鱼', zone: '草海台地' },
  { id: 'CR.aquatic.island_roost_spider_crab', name_cn: '岛栖蛛蟹', zone: '群岛锚点' },
  { id: 'CR.aquatic.windseed_glider_snail', name_cn: '风种滑螺', zone: '群岛锚点' },
  { id: 'CR.aquatic.crosszone_navigator_eel', name_cn: '渡带导航鳗', zone: '跨域' },
  { id: 'CR.amphibious.saltcrystal_mangrove_python', name_cn: '盐晶红树蟒', zone: '盐晶红树林' },
  { id: 'CR.aquatic.shadow_form_jelly', name_cn: '影形水母', zone: '跨域' },
  { id: 'CR.aquatic.cuiji_coral_gardener', name_cn: '翠脊珊瑚园丁', zone: '翠脊湾' },
  { id: 'CR.aquatic.ridge_bay_crepuscular_hunter', name_cn: '翠脊湾暮猎者', zone: '翠脊湾' },
  { id: 'CR.aquatic.heart_pool_mirror_symbiote', name_cn: '心池镜共生鱼', zone: '心洼翠池' },
  { id: 'CR.aquatic.xinwa_murk_digger', name_cn: '心洼浑掘虫', zone: '心洼翠池' },
  { id: 'CR.aquatic.westwind_drift_scavenger', name_cn: '西风漂腐者', zone: '西风翠坪' },
  { id: 'CR.aquatic.flat_surface_parasite_spore', name_cn: '坪面寄生孢', zone: '西风翠坪' },
  { id: 'CR.aquatic.cuimi_maze_ambusher', name_cn: '迷洋迷宫伏击者', zone: '翠迷洋' },
  { id: 'CR.aquatic.halocline_symbiont_cleaner', name_cn: '跃盐共生清洁虾', zone: '紫潮边界' },
  { id: 'CR.aquatic.salt_ribbon_scavenger_beetle', name_cn: '盐道腐食甲虫', zone: '金蛇盐道' },
  { id: 'CR.aquatic.great_wild_chorus_hunter', name_cn: '大渊合声猎手', zone: '翠野大渊' },
  { id: 'CR.aquatic.cuiye_mound_builder', name_cn: '翠野丘筑者', zone: '翠野大渊' },
  { id: 'CR.aquatic.salt_membrane_fisher', name_cn: '盐膜垂钓者', zone: '金蛇盐道' },
  // ── Round 3 — qualified (≥8 score) ──
  { id: 'CR.magical.tidal_echo_whale', name_cn: '潮汐回声鲸', zone: '跨域' },
  { id: 'CR.magical.redheart_spirit_phoenix', name_cn: '红心灵脉凤', zone: '红心台岛' },
  { id: 'CR.magical.prismatic_wing_beast', name_cn: '虹棱翼兽', zone: '跨域' },
  // ── Round 3 — manual additions ──
  { id: 'CR.magical.deeptide_spirit_beast', name_cn: '深潮灵触兽', zone: '深海边缘' },
  { id: 'CR.magical.saltvein_crystal_dragon', name_cn: '盐脉晶龙', zone: '金蛇盐道' },
  { id: 'CR.aquatic.obsidian_scale_passage_swan', name_cn: '玄鳞渡鸿', zone: '边缘岛屿' },
  { id: 'CR.magical.floating_salt_crystal_turtle', name_cn: '浮盐结晶龟', zone: '跨域' },
  // ── 非陆（影之大陆）─
  { id: 'CR.shadow.phantom_lure_hare', name_cn: '幻诱兔', zone: '非陆中低纬草原' },
  { id: 'CR.shadow.dusk_strider', name_cn: '暮行巨兽', zone: '非陆北部高影区' },
  { id: 'CR.shadow.moth_folk', name_cn: '蛾人', zone: '非陆北部高影区' },
  { id: 'CR.shadow.shadow_stalker', name_cn: '影追猎者', zone: '非陆北部高影区' },
  { id: 'CR.shadow.shadow_mane_wolf', name_cn: '影鬣狼', zone: '非陆中纬草原' },
  { id: 'CR.shadow.shadow_stitch_spider', name_cn: '影缝蛛', zone: '非陆中纬草原' },
  // ── 非陆（影之大陆）— 第二批 ──
  { id: 'CR.shadow.fragment_shadow_falcon', name_cn: '碎影隼', zone: '非陆中纬草原' },
  { id: 'CR.shadow.shadow_antler_elk', name_cn: '影角鹿', zone: '非陆中纬草原' },
  { id: 'CR.shadow.umbraite_dung_beetle', name_cn: '暗脉蜣螂', zone: '非陆中纬草原' },
  // ── 非陆（影之大陆）— 第三批（手动指定图） ──
  { id: 'CR.shadow.shadow_proxy_serpent', name_cn: '影替蛇', zone: '非陆中纬草原' },
  { id: 'CR.shadow.shadow_tick', name_cn: '影蜱', zone: '非陆全境' },
  { id: 'CR.shadow.dusk_pool_toad', name_cn: '暮潭蟾', zone: '非陆中纬草原' },
  { id: 'CR.shadow.shadow_thorn_bush', name_cn: '影棘灌', zone: '非陆中纬草原' },
  // ── 非陆（影之大陆）— 第四批（暗脉菌、影铃蝉、无影蜥、影织蛾） ──
  { id: 'CR.shadow.umbraite_mycelium', name_cn: '暗脉菌', zone: '非陆全境' },
  { id: 'CR.shadow.shadow_bell_cicada', name_cn: '影铃蝉', zone: '非陆中纬草原' },
  { id: 'CR.shadow.shadowless_lizard', name_cn: '无影蜥', zone: '非陆无影带边缘' },
  { id: 'CR.shadow.shadow_weaver_moth', name_cn: '影织蛾', zone: '非陆北部高影区' },
  // ── 非陆（影之大陆）— 第五批：暗潮蠕虫、影镜花、黄昏翼龙 ──
  { id: 'CR.shadow.dark_tide_worm', name_cn: '暗潮蠕虫', zone: '非陆地下' },
  { id: 'CR.shadow.shadow_mirror_bloom', name_cn: '影镜花', zone: '非陆中纬草原' },
  { id: 'CR.shadow.twilight_wyvern', name_cn: '黄昏翼龙', zone: '非陆北部高影区' },
  // ── 非陆（影之大陆）— 第六批：影渡鱼 ──
  { id: 'CR.shadow.shadow_crossing_fish', name_cn: '影渡鱼', zone: '非陆中纬淡水' },
  // ── 大浅海 16（发布顺序固定） ──
  { id: 'CR.aerial.mazereef_jetglider', name_cn: '迷礁喷翼海鸢', zone: '翠迷洋' },
  { id: 'CR.aquatic.fan_shadow_fish', name_cn: '扇影鱼', zone: '翠迷洋' },
  { id: 'CR.aquatic.grass_carpet_fish', name_cn: '草毯鱼', zone: '草海台地' },
  { id: 'CR.aquatic.sand_eared_digger_ray', name_cn: '沙耳掘鳐', zone: '草海台地' },
  { id: 'CR.magical.dreamsac_drifter', name_cn: '梦囊漂灵', zone: '心洼翠池' },
];

// ════════════════════════════════════════════
// 文案生成 — "动物世界"式沉稳叙述
// ════════════════════════════════════════════
function generateContent(creature, specText) {
  // 从 spec 提取关键信息
  const oneLineMatch = specText.match(/一句话概述[（(]必填[)）]\n(.+)/);
  const oneLine = oneLineMatch?.[1]?.trim() || '';

  const habitatMatch = specText.match(/habitat_layers[：:]\s*(.+)/);
  const habitat = habitatMatch?.[1]?.trim() || creature.zone;

  const nicheMatch = specText.match(/niche_role[：:]\s*(.+)/);
  const niche = nicheMatch?.[1]?.trim() || '';

  const isUmbral = creature.id?.startsWith('CR.shadow.');
  const zoneLabel = (habitat || creature.zone || '').replace(/[`（()）]/g, '');

  let title, content;
  if (creature.id === 'CR.shadow.shadow_stalker') {
    title = `【粤若计划】${creature.name_cn}·非陆影兽`;
    content = `在非陆（影之大陆），影追猎者是食物链的绝对王者。它不猎杀肉体——它猎杀影子。

专门猎食影操控生物：不攻击肉体，先「吃掉」你的影子。身体几乎没有立体感，像一坨移动的影子；银白色的双眼是黑暗中唯一暴露它存在的亮色。猎食流程：影子吞噬 → 瘫痪猎物能力 → 物理捕杀。体内储存吞噬的影子能量，可以短暂进入无影带；蛾人最恐惧的存在——影建筑和影武器在它面前都可以被吃掉。非陆有句谚语：「当你的影子开始变淡，已经来不及跑了。」

这是「粤若计划」异世界生物图鉴系列的一部分，也是非陆生态系列。

#异世界 #生物图鉴 #ai绘图 #影之大陆 #影追猎者 #ShadowStalker #非陆 #幻想生态 #生物设计 #概念艺术 #CreatureDesign #ApexPredator`;
  } else if (creature.id === 'CR.shadow.dusk_strider') {
    title = `【粤若计划】${creature.name_cn}·非陆影兽`;
    content = `在非陆（影之大陆），暮行巨兽是最大的陆生动物——「影之大象」。肩高 3–4 米、体重 3–6 吨，背部骨质脊板与影膜是它最醒目的特征。

核心能力是影幕：展开脊板影膜，利用巨大体型投射的影子形成穹顶状「帐篷」，庇护整个兽群。影幕带有准物理性质，可遮挡风雨、阻挡中型捕食者的影攻击。暮行巨兽还是暗脉矿生态循环者——通过吃草和排便将深层矿物带到地表，维持影基质浓度。

非陆最壮观的景象是大迁徙：几十头巨兽排成一列向北迁徙，脊板如帆。在蛾人文化中，暮行巨兽的迁徙方向是无影带移动的预兆。即便是顶级捕食者影追猎者，面对巨兽群也要三思——吞噬一只巨兽的影子需要太长时间。

这是「粤若计划」异世界生物图鉴系列的一部分，也是非陆生态系列。

#异世界 #生物图鉴 #ai绘图 #影之大陆 #暮行巨兽 #DuskStrider #非陆 #幻想生态 #生物设计 #概念艺术 #CreatureDesign`;
  } else if (creature.id === 'CR.shadow.moth_folk') {
    title = `【粤若计划】${creature.name_cn}·非陆影兽`;
    content = `在非陆（影之大陆），蛾人是这块大陆的智慧种族。他们拥有四臂与一对大型蛾翅，整对翅膀覆盖富含暗脉矿的鳞粉，是天然的影子操控器。四臂分工：上臂力量型，下臂精巧型；触角可感知影基质浓度变化。

他们的文明围绕影子运转：影建筑、影织品、影武器。鳞粉需定期摄取暗脉矿补充，否则影子操控能力会衰退。无影带——影子消失的死亡地带——是他们最深层的恐惧，会周期性地向北推进。

这是「粤若计划」异世界生物图鉴系列的一部分，也是非陆生态系列。

#异世界 #生物图鉴 #ai绘图 #影之大陆 #蛾人 #MothFolk #非陆 #幻想生态 #生物设计 #概念艺术 #CreatureDesign #FantasyRace`;
  } else if (creature.id === 'CR.shadow.shadow_mane_wolf') {
    title = `【粤若计划】${creature.name_cn}·非陆影兽`;
    content = `在非陆（影之大陆），影鬣狼是草原上最高效的影猎团队——鬣狗与狼的暗影混合体，肩高 0.7–0.9 米、体重 30–60 公斤的中型群居捕食者。

最显著的特征是颈背高耸的暗色鬣毛：那是影腺所在，鬣毛竖起时影子面积可增大 1.5–2 倍。核心能力是影子合流——群猎时多只鬣狼的影子物理合并为一个巨大的合体影团，对猎物影子发动群猎影噬，一击足以致命。策略：包围、竖毛、影子汇聚合并。5–8 只一群，等级分明。

即便是影追猎者，面对鬣狼群也要三思——吞噬一群影子太耗时。蛾人对它们又恨又敬：「当狼群的影子合为一体，猎物的影子就不再属于猎物。」

这是「粤若计划」异世界生物图鉴系列的一部分，也是非陆生态系列。

#异世界 #生物图鉴 #ai绘图 #影之大陆 #影鬣狼 #ShadowManeWolf #非陆 #幻想生态 #生物设计 #概念艺术 #CreatureDesign`;
  } else if (creature.id === 'CR.shadow.shadow_stitch_spider') {
    title = `【粤若计划】${creature.name_cn}·非陆影兽`;
    content = `在非陆（影之大陆），影缝蛛是最令人毛骨悚然的伏击者。体宽 15–30 厘米的扁平蜘蛛，完美伪装成地面暗斑，猎物几乎无从察觉。

它不用丝线织网，而是在地面的影基质中编织隐形的影子陷阱——影缝网。网看起来和普通地面影子完全一样，猎物踩上去，影子就被「缝住」了。因为影子和身体有共振链接，影子被固定，身体就无法移动。

八条腿尖端分泌暗脉矿微晶，在地面像缝纫机一样编织影子网。蛾人最讨厌的生物之一——走路看影子是非陆的基本生存技能，蛾人有专门的「验影」技术来识别影缝网。

这是「粤若计划」异世界生物图鉴系列的一部分，也是非陆生态系列。

#异世界 #生物图鉴 #ai绘图 #影之大陆 #影缝蛛 #ShadowStitchSpider #非陆 #幻想生态 #生物设计 #概念艺术 #CreatureDesign`;
  } else if (creature.id === 'CR.shadow.fragment_shadow_falcon') {
    title = `【粤若计划】${creature.name_cn}·非陆影兽`;
    content = `在非陆（影之大陆），碎影隼是空中死神——中型猛禽，翼展 1.2–1.8 米，翅膀羽缘有锯齿状暗脉矿沉积。

核心能力是影子碎裂：俯冲时可将自身影子炸裂成十几个碎片，每个碎片独立移动，在地面形成混乱的「影雨」。正午最强——太阳在头顶时影子最短，碎裂后效果反而最混乱，猎物难以反制。幻诱兔的天敌：从上方攻击，影噬来不及反应。蛾人谚语：「碎影隼的俯冲，影子比隼多。」

这是「粤若计划」异世界生物图鉴系列的一部分，也是非陆生态系列。

#异世界 #生物图鉴 #ai绘图 #影之大陆 #碎影隼 #非陆 #幻想生态 #生物设计 #CreatureDesign`;
  } else if (creature.id === 'CR.shadow.shadow_antler_elk') {
    title = `【粤若计划】${creature.name_cn}·非陆影兽`;
    content = `在非陆（影之大陆），影角鹿是草原的优雅巨兽，肩高 1.5–2 米。鹿角含有高浓度暗脉矿，其影子的形状可延伸变形——影角阵列：低头一对，就是一片尖刺密林。老公鹿的角最大，影角阵列最恐怖。

鹿角每年脱落，含高浓度暗脉矿，是蛾人最重要的材料来源之一。与影棘灌形成联合防御，鹿角影和灌丛影重叠形成超级刺阵。蛾人谚语：「老公鹿的角，地上的影刺比树多。」

这是「粤若计划」异世界生物图鉴系列的一部分，也是非陆生态系列。

#异世界 #生物图鉴 #ai绘图 #影之大陆 #影角鹿 #非陆 #幻想生态 #生物设计 #CreatureDesign`;
  } else if (creature.id === 'CR.shadow.umbraite_dung_beetle') {
    title = `【粤若计划】${creature.name_cn}·非陆影兽`;
    content = `在非陆（影之大陆），暗脉蜣螂是最不起眼却最重要的小小工匠——体长仅 2–5 厘米的粪金龟。核心能力：将暮行巨兽粪便中的暗脉矿微粒浓缩、结晶化。

滚出的粪球表面形成暗脉矿结晶层——「影球」，投射异常浓黑的影子。蛾人半驯化它们，在暮行巨兽迁徙路线旁建「蜣螂牧场」。影球是蛾人文化中影灯、影织的关键原料。没有蜣螂，非陆的影基质循环就断了——它是整个影生态的基础设施。蛾人谚语：「蜣螂滚出的影，比兽排出的更浓。」

这是「粤若计划」异世界生物图鉴系列的一部分，也是非陆生态系列。

#异世界 #生物图鉴 #ai绘图 #影之大陆 #暗脉蜣螂 #非陆 #幻想生态 #生物设计 #CreatureDesign`;
  } else if (creature.id === 'CR.shadow.shadow_proxy_serpent') {
    title = `【粤若计划】${creature.name_cn}·非陆影兽`;
    content = `在非陆（影之大陆），影替蛇是草原上最恐怖的伏击者——一条能「钻进影子里」的蛇。

核心能力是影替身：本体消失进自己的影子中，以影子形态在地面高速移动，然后从猎物脚下的影子里浮出来，瞬间绞杀。整个过程行云流水，猎物往往来不及反应。影替身有 30–60 秒时限，超时会被影基质反噬，痉挛虚弱。腹鳞有暗脉矿微晶沉积，晨昏低角度光下影替身移动效率最高。

这是「粤若计划」异世界生物图鉴系列的一部分，也是非陆生态系列。

#异世界 #生物图鉴 #ai绘图 #影之大陆 #影替蛇 #非陆 #幻想生态 #生物设计 #CreatureDesign`;
  } else if (creature.id === 'CR.shadow.shadow_tick') {
    title = `【粤若计划】${creature.name_cn}·非陆影兽`;
    content = `在非陆（影之大陆），影蜱是最可怕的寄生虫——只有 2–8 毫米，却能摧毁影生物的核心能力。

专门寄生于影腺，吸食暗脉矿微晶。导致「影枯病」：影子变淡、操控力下降，严重时完全丧失影能力。传播方式更恐怖：影子重叠就能传播。连影追猎者吞噬被感染的影子也会中招——影蜱随影子一同被吞入，可短暂削弱这位顶级捕食者。蛾人称之为「影之瘟」。

这是「粤若计划」异世界生物图鉴系列的一部分，也是非陆生态系列。

#异世界 #生物图鉴 #ai绘图 #影之大陆 #影蜱 #非陆 #幻想生态 #生物设计 #CreatureDesign`;
  } else if (creature.id === 'CR.shadow.dusk_pool_toad') {
    title = `【粤若计划】${creature.name_cn}·非陆影兽`;
    content = `在非陆（影之大陆），暮潭蟾是水洼里的陷阱大师。

核心能力是影潭：将水面变成不透明的暗黑色，飞虫和小动物误以为是普通地面阴影——一踩就掉进水里。繁殖季在影潭里产卵，为蝌蚪提供天然庇护。晨昏低角度光下影潭效果最佳。皮肤有暗脉矿微晶沉积。

这是「粤若计划」异世界生物图鉴系列的一部分，也是非陆生态系列。

#异世界 #生物图鉴 #ai绘图 #影之大陆 #暮潭蟾 #非陆 #幻想生态 #生物设计 #CreatureDesign`;
  } else if (creature.id === 'CR.shadow.shadow_thorn_bush') {
    title = `【粤若计划】${creature.name_cn}·非陆影兽`;
    content = `在非陆（影之大陆），影棘灌是草原上最不该碰的灌木。

刺上有暗脉矿矿化层——不仅实体刺扎人，刺的影子也具有准物理性，碰到影刺也会造成伤害，有效防御面积是实体的好几倍。影角鹿最爱在影棘灌旁休息——鹿角影和灌丛影重叠，形成超级防御矩阵。果实必须在足够浓的阴影下才能成熟。

这是「粤若计划」异世界生物图鉴系列的一部分，也是非陆生态系列。

#异世界 #生物图鉴 #ai绘图 #影之大陆 #影棘灌 #非陆 #幻想生态 #生物设计 #CreatureDesign`;
  } else if (creature.id === 'CR.shadow.umbraite_mycelium') {
    title = `【粤若计划】${creature.name_cn}·非陆影兽`;
    content = `在非陆（影之大陆），暗脉菌是看不见的生态基石——藏在地下的暗色真菌。

菌丝穿透含暗脉矿的土层，富集矿物。死亡影生物的尸体是它最好的培养基，暗脉矿通过它回归土壤。子实体（蘑菇）含高浓度暗脉矿，投射异常浓黑的影子。蛾人用它制作「影墨」——可在影基质中书写的墨水。

这是「粤若计划」异世界生物图鉴系列的一部分，也是非陆生态系列。

#异世界 #生物图鉴 #ai绘图 #影之大陆 #暗脉菌 #非陆 #幻想生态 #生物设计 #CreatureDesign`;
  } else if (creature.id === 'CR.shadow.shadow_bell_cicada') {
    title = `【粤若计划】${creature.name_cn}·非陆影兽`;
    content = `在非陆（影之大陆），影铃蝉是夏天的标志性声音。

它的鸣叫不只是声波，还在影基质中产生共振。一只蝉叫时，脚下的影子会微微颤抖；一群蝉齐鸣时，影子像水面一样波动、碎裂。连影追猎者都会被影震暂时扰乱。幼虫在地下以暗脉菌菌丝为食。

这是「粤若计划」异世界生物图鉴系列的一部分，也是非陆生态系列。

#异世界 #生物图鉴 #ai绘图 #影之大陆 #影铃蝉 #非陆 #幻想生态 #生物设计 #CreatureDesign`;
  } else if (creature.id === 'CR.shadow.shadowless_lizard') {
    title = `【粤若计划】${creature.name_cn}·非陆影兽`;
    content = `在非陆（影之大陆），无影蜥是唯一的「叛徒」——放弃了影子的蜥蜴。

它几乎没有影子：皮肤的光折射层让光线散射。在无影带中它是王者——没有影子就不会被影攻击。但在有影区它也什么影能力都没有，彻底的 trade-off。蛾人叫它「叛徒物种」——你放弃了我们最珍贵的影子。

这是「粤若计划」异世界生物图鉴系列的一部分，也是非陆生态系列。

#异世界 #生物图鉴 #ai绘图 #影之大陆 #无影蜥 #非陆 #幻想生态 #生物设计 #CreatureDesign`;
  } else if (creature.id === 'CR.shadow.shadow_weaver_moth') {
    title = `【粤若计划】${creature.name_cn}·非陆影兽`;
    content = `在非陆（影之大陆），影织蛾是蛾人文明的图腾。

翅膀鳞粉含高浓度暗脉矿微晶。飞行时身后留下「影丝」——悬浮在空中的黑色纤维。蛾人点亮影灯诱集蛾群，收集鳞粉和影丝。影丝是「影织」——蛾人最核心的工艺——的关键材料。没有影织蛾，就没有蛾人文明。

这是「粤若计划」异世界生物图鉴系列的一部分，也是非陆生态系列。

#异世界 #生物图鉴 #ai绘图 #影之大陆 #影织蛾 #非陆 #幻想生态 #生物设计 #CreatureDesign`;
  } else if (creature.id === 'CR.shadow.dark_tide_worm') {
    title = `【粤若计划】${creature.name_cn}·非陆影兽`;
    content = `在非陆（影之大陆）的地下，暗潮蠕虫是看不见的「矿工」——体长 1–3 米的巨型蠕虫，终生在地下穿行。

它挖掘暗脉矿矿脉，通过体内矿化腔将矿石研磨成微粒并排泄于隧道壁。没有它，深层暗脉矿就永远留在地下，无法进入地表生态。蠕虫隧道形成「矿道网」——暗脉菌菌丝沿隧道壁生长，整个非陆影基质循环的地下发动机，就是这些默默无闻的巨型蠕虫。

这是「粤若计划」异世界生物图鉴系列的一部分，也是非陆生态系列。

#异世界 #生物图鉴 #ai绘图 #异世界生物 #幻想生态 #生物设计 #影之大陆 #暗潮蠕虫 #非陆 #CreatureDesign`;
  } else if (creature.id === 'CR.shadow.shadow_mirror_bloom') {
    title = `【粤若计划】${creature.name_cn}·非陆影兽`;
    content = `在非陆（影之大陆），影镜花是最狡猾的植物——花瓣是「影子放大镜」。

花瓣上的暗脉矿影镜层可以把经过动物的影子放大 2–5 倍。放大的影子吸引影追猎者前来猎食，猎物残骸分解后养分归植物。本质是「用别人的影子钓鱼」的食腐植物。蛾人用它冥想和占卜——照出放大的自我影子。

这是「粤若计划」异世界生物图鉴系列的一部分，也是非陆生态系列。

#异世界 #生物图鉴 #ai绘图 #异世界生物 #幻想生态 #生物设计 #影之大陆 #影镜花 #非陆 #CreatureDesign`;
  } else if (creature.id === 'CR.shadow.twilight_wyvern') {
    title = `【粤若计划】${creature.name_cn}·非陆影兽`;
    content = `在非陆（影之大陆），黄昏翼龙是最强大的存在——天空之影。翼展 4–7 米，非陆最大的飞行生物。

核心能力是影翼展幕：飞过时翼影在地面形成巨大黑影，可「压制」被覆盖的所有影生物——它们的影操控能力暂时失效，然后俯冲抓取失去防御能力的猎物。黄昏时分最恐怖——低角度光下翼影最大。与暮行巨兽有影幕主导权之争——天地双王的黄昏对决。蛾人谚语：「黄昏看天，翼影如盖，万影皆灭。」

这是「粤若计划」异世界生物图鉴系列的一部分，也是非陆生态系列压轴。

#异世界 #生物图鉴 #ai绘图 #异世界生物 #幻想生态 #生物设计 #影之大陆 #黄昏翼龙 #TwilightWyvern #非陆 #CreatureDesign`;
  } else if (creature.id === 'CR.aquatic.obsidian_scale_passage_swan') {
    title = `【粤若计划】${creature.name_cn}`;
    content = `在大浅海边缘岛屿与浅海潟湖之间，玄鳞渡鸿是「缝合岛与海」的关键物种——墨黑鳞状羽缘、靛青金属光泽的大型龙化水鸟，终身配对，在岛链与浅海间往返数百公里觅食。

体型偏大，颈部长而粗韧呈龙化 S 形，尾羽延长分叉如龙尾；集群飞行时前后个体交替呼应，形成被当地人称为「龙吟」的共振长鸣。草食杂食性，兼为岛—海营养与种子搬运者；雏鸟早成，双亲共同育雏。

这是「粤若计划」异世界生物图鉴系列的一部分。

#异世界 #生物图鉴 #ai绘图 #澳陆大浅海 #边缘岛屿 #幻想生物 #水彩插画`;
  } else if (creature.id === 'CR.magical.floating_salt_crystal_turtle') {
    title = `【粤若计划】${creature.name_cn}`;
    content = `浮盐结晶龟是大浅海的魔力平衡者——背甲直径三至五米的巨型魔法生物，活体盐晶背甲兼具魔力蓄电池功能，从高浓度区吸收过量魔力，在低浓度区释放，缓慢穿越贫盐口袋、跃盐边界、金蛇盐道与深海边缘。

背甲表面寄宿藻类、藤壶、小型鱼类，如一座漂浮的盐岛；行动极慢，寿命漫长，被视为古老而神圣的存在。

这是「粤若计划」异世界生物图鉴系列的一部分。

#异世界 #生物图鉴 #ai绘图 #澳陆大浅海 #跨域 #幻想生物 #水彩插画`;
  } else if (creature.id === 'CR.shadow.shadow_crossing_fish') {
    title = `【粤若计划】${creature.name_cn}`;
    content = `非陆河流中的闪影——影渡鱼。

体侧有一条发光的暗色侧线，由暗脉矿微晶组成。核心能力是影渡：在水中不同影子之间「瞬移」。从树影下「沉入」，在岩影下「浮出」，中间明亮水面连鱼影都看不到。明亮水域对影鱼来说太危险了——影渡是进化出的生存策略。

晨昏最活跃，因为低角度光下影子最长、影渡通道最多。蛾人最重要的蛋白质来源之一。

这是「粤若计划」异世界生物图鉴系列的一部分，也是非陆生态系列。

#异世界 #生物图鉴 #ai绘图 #异世界生物 #幻想生态 #生物设计 #影之大陆 #影渡鱼 #ShadowCrossingFish #非陆 #CreatureDesign`;
  } else if (isUmbral) {
    title = `【粤若计划】${creature.name_cn}·非陆影兽`; // 20字内
    content = `在非陆（影之大陆），影子并非虚幻——影基质让影子获得准物理性质，可被操控、可承载能量，甚至能造成真实的肉体伤害。中低纬草原上，生活着一种名为${creature.name_cn}的奇异生灵。

它看起来像一只普通的毛绒灰兔，圆润、柔软、无害。但它的影子能在 2–5 秒内变形为狼、熊或巨禽的剪影，体型可达本体的 5–8 倍。猎物被可爱外表吸引、放松警惕时，变形影子与猎物影子重叠，影噬发动——伤害从影子传导回本体，足以致命。

猎食时，幻诱兔的大耳朵会因影腺散热而明显发红；瞳孔绝对不反光，呈深邃的纯黑。它每日最多只能进行 2–3 次完整狩猎，其余时间靠假扮食草兔度日。非陆原住民有句谚语：「别信兔子的影子。」

这是「粤若计划」异世界生物图鉴系列的一部分，也是非陆生态的首个公开物种。每一种生物都经过生态学设计，拥有独特的进化策略和生存智慧。

#异世界 #生物图鉴 #ai绘图 #影之大陆 #非陆 #幻诱兔 #幻想生态 #生物设计`;
  } else {
    title = `【粤若计划】${creature.name_cn}——来自澳陆大浅海${creature.zone}的异世界生物`;
    content = `在澳陆大浅海的${creature.zone}水域，生活着一种名为${creature.name_cn}的奇异生物。

${oneLine}

${niche ? `在生态系统中，它扮演着${niche}的角色。` : ''}它栖息于${zoneLabel}，是这片异世界海洋不可或缺的一环。

这是「粤若计划」异世界生物图鉴系列的一部分。每一种生物都经过生态学设计，拥有独特的进化策略和生存智慧。

#异世界 #生物图鉴 #ai绘图 #澳陆大浅海 #${creature.zone} #幻想生物 #水彩插画 #科学插画`;
  }

  return { title, content };
}

// ════════════════════════════════════════════
// 收集图片路径
// ════════════════════════════════════════════
// 大浅海 16 生物：发布时仅用 1 张主 ID 卡 + 4 张生活图（按 index/文件名顺序）
const GREAT_SHALLOW_SEA_16_IDS = new Set([
  'CR.aerial.mazereef_jetglider', 'CR.aquatic.abyss_edge_cleaner', 'CR.aquatic.fan_shadow_fish',
  'CR.aquatic.flat_surface_parasite_spore', 'CR.aquatic.flatroot_drifter', 'CR.aquatic.grass_carpet_fish',
  'CR.aquatic.great_wild_chorus_hunter', 'CR.aquatic.halocline_symbiont_cleaner', 'CR.aquatic.halocline_parasite',
  'CR.aquatic.heart_pool_mirror_symbiote', 'CR.aquatic.sand_eared_digger_ray', 'CR.aquatic.shadow_feeding_shrimp',
  'CR.magical.dreamsac_drifter', 'CR.aquatic.xinwa_murk_digger', 'CR.aquatic.thermocline_vortex_seeker',
  'CR.aquatic.drift_spore_collector',
]);

function getImages(creatureId) {
  // 优先用 index 主图（1 ID + 每场景 1 张），避免旧图/只发一张/错误图
  const fromIndex = getImagesFromIndex(creatureId);
  if (fromIndex.length > 0) return fromIndex;

  const dir = path.join(BASE, creatureId, 'images');
  const idCards = [];
  const lifestyle = [];

  const idDir = path.join(dir, 'id_cards');
  if (fs.existsSync(idDir)) {
    for (const f of fs.readdirSync(idDir).sort()) {
      if (f.match(/\.(jpeg|jpg|png)$/i)) idCards.push(path.join(idDir, f));
    }
  }

  const lifeDir = path.join(dir, 'lifestyle');
  if (fs.existsSync(lifeDir)) {
    for (const f of fs.readdirSync(lifeDir).sort()) {
      if (f.match(/\.(jpeg|jpg|png)$/i)) lifestyle.push(path.join(lifeDir, f));
    }
  }

  // 大浅海 16：第一张主 ID 卡（watercolor，非 dorsal/front），随后 4 张生活图
  if (GREAT_SHALLOW_SEA_16_IDS.has(creatureId)) {
    const mainId = idCards.find(p => {
      const base = path.basename(p);
      return /\.watercolor\.(jpeg|jpg|png)$/i.test(base) && !base.includes('_dorsal') && !base.includes('_front');
    }) || idCards[0];
    return [mainId, ...lifestyle.slice(0, 4)].filter(Boolean);
  }

  // 蛾人：ID 卡 1、2，随后生活图（影织、黄昏警戒）
  if (creatureId === 'CR.shadow.moth_folk') {
    const concept = idCards.find(p => p.endsWith('concept.png') && !p.includes('concept.02'));
    const concept02 = idCards.find(p => p.includes('concept.02'));
    const shadowWeaving = lifestyle.find(p => p.includes('shadow_weaving'));
    const duskVigil = lifestyle.find(p => p.includes('dusk_vigil'));
    return [concept, concept02, shadowWeaving, duskVigil].filter(Boolean);
  }

  // 暮行巨兽：水彩 ID 卡，随后影幕庇护、大迁徙
  if (creatureId === 'CR.shadow.dusk_strider') {
    const watercolor = idCards.find(p => p.includes('watercolor'));
    const shadowCanopy = lifestyle.find(p => p.includes('shadow_canopy'));
    const greatMigration = lifestyle.find(p => p.includes('great_migration'));
    return [watercolor, shadowCanopy, greatMigration].filter(Boolean);
  }

  // 影追猎者：水彩 ID 卡 + 生活图（影子吞噬、月下潜行）
  if (creatureId === 'CR.shadow.shadow_stalker') {
    const watercolor = idCards.find(p => p.includes('watercolor'));
    const shadowDevour = lifestyle.find(p => p.includes('shadow_devour'));
    const moonlitProwl = lifestyle.find(p => p.includes('moonlit_prowl'));
    const ordered = [watercolor, shadowDevour, moonlitProwl].filter(Boolean);
    return ordered.length ? ordered : idCards;
  }

  // 影鬣狼：水彩 ID 卡，群猎影合流、狼群嚎叫
  if (creatureId === 'CR.shadow.shadow_mane_wolf') {
    const watercolor = idCards.find(p => p.includes('watercolor'));
    const packShadowMerge = lifestyle.find(p => p.includes('pack_shadow_merge'));
    const packHowl = lifestyle.find(p => p.includes('pack_howl'));
    return [watercolor, packShadowMerge, packHowl].filter(Boolean);
  }

  // 影缝蛛：水彩 ID 卡，影缝网陷阱
  if (creatureId === 'CR.shadow.shadow_stitch_spider') {
    const watercolor = idCards.find(p => p.includes('watercolor'));
    const shadowWebTrap = lifestyle.find(p => p.includes('shadow_web_trap'));
    return [watercolor, shadowWebTrap].filter(Boolean);
  }

  // 影替蛇：指定 ID 卡 + 影替身伏击
  if (creatureId === 'CR.shadow.shadow_proxy_serpent') {
    const idCard = path.join(dir, 'id_cards', 'ID.CR.shadow.shadow_proxy_serpent.watercolor.png');
    const ambush = path.join(dir, 'lifestyle', 'LIFESTYLE.CR.shadow.shadow_proxy_serpent.shadow_proxy_ambush.concept.01.png');
    return [idCard, ambush].filter(p => fs.existsSync(p));
  }
  // 影蜱：指定 ID 卡 + 影枯病诊断
  if (creatureId === 'CR.shadow.shadow_tick') {
    const idCard = path.join(dir, 'id_cards', 'ID.CR.shadow.shadow_tick.watercolor.png');
    const diagnosis = path.join(dir, 'lifestyle', 'LIFESTYLE.CR.shadow.shadow_tick.shadow_blight_diagnosis.concept.01.png');
    return [idCard, diagnosis].filter(p => fs.existsSync(p));
  }
  // 暮潭蟾：指定 ID 卡 + 影潭陷阱
  if (creatureId === 'CR.shadow.dusk_pool_toad') {
    const idCard = path.join(dir, 'id_cards', 'ID.CR.shadow.dusk_pool_toad.watercolor.png');
    const trap = path.join(dir, 'lifestyle', 'LIFESTYLE.CR.shadow.dusk_pool_toad.shadow_pool_trap.concept.01.png');
    return [idCard, trap].filter(p => fs.existsSync(p));
  }
  // 影棘灌：指定 ID 卡 + 影角鹿防御
  if (creatureId === 'CR.shadow.shadow_thorn_bush') {
    const idCard = path.join(dir, 'id_cards', 'ID.CR.shadow.shadow_thorn_bush.watercolor.png');
    const defense = path.join(dir, 'lifestyle', 'LIFESTYLE.CR.shadow.shadow_thorn_bush.elk_thorn_defense.concept.01.png');
    return [idCard, defense].filter(p => fs.existsSync(p));
  }
  // 暗脉菌、影铃蝉、无影蜥、影织蛾：指定 ID 卡 + 生活图
  if (creatureId === 'CR.shadow.umbraite_mycelium') {
    const idCard = path.join(dir, 'id_cards', 'ID.CR.shadow.umbraite_mycelium.watercolor.png');
    const life = path.join(dir, 'lifestyle', 'LIFESTYLE.CR.shadow.umbraite_mycelium.cadaver_recycling.concept.01.png');
    return [idCard, life].filter(p => fs.existsSync(p));
  }
  if (creatureId === 'CR.shadow.shadow_bell_cicada') {
    const idCard = path.join(dir, 'id_cards', 'ID.CR.shadow.shadow_bell_cicada.watercolor.png');
    const life = path.join(dir, 'lifestyle', 'LIFESTYLE.CR.shadow.shadow_bell_cicada.chorus_shadow_quake.concept.01.png');
    return [idCard, life].filter(p => fs.existsSync(p));
  }
  if (creatureId === 'CR.shadow.shadowless_lizard') {
    const idCard = path.join(dir, 'id_cards', 'ID.CR.shadow.shadowless_lizard.watercolor.png');
    const life = path.join(dir, 'lifestyle', 'LIFESTYLE.CR.shadow.shadowless_lizard.shadowless_zone_edge.concept.01.png');
    return [idCard, life].filter(p => fs.existsSync(p));
  }
  if (creatureId === 'CR.shadow.shadow_weaver_moth') {
    const idCard = path.join(dir, 'id_cards', 'ID.CR.shadow.shadow_weaver_moth.watercolor.png');
    const life = path.join(dir, 'lifestyle', 'LIFESTYLE.CR.shadow.shadow_weaver_moth.shadow_lamp_harvest.concept.01.png');
    return [idCard, life].filter(p => fs.existsSync(p));
  }
  // 暗潮蠕虫、影镜花、黄昏翼龙：指定 ID 卡 + 生活图
  if (creatureId === 'CR.shadow.dark_tide_worm') {
    const idCard = path.join(dir, 'id_cards', 'ID.CR.shadow.dark_tide_worm.watercolor.png');
    const life = path.join(dir, 'lifestyle', 'LIFESTYLE.CR.shadow.dark_tide_worm.underground_network.concept.01.png');
    return [idCard, life].filter(p => fs.existsSync(p));
  }
  if (creatureId === 'CR.shadow.shadow_mirror_bloom') {
    const idCard = path.join(dir, 'id_cards', 'ID.CR.shadow.shadow_mirror_bloom.watercolor.png');
    const life = path.join(dir, 'lifestyle', 'LIFESTYLE.CR.shadow.shadow_mirror_bloom.shadow_magnification_trap.concept.01.png');
    return [idCard, life].filter(p => fs.existsSync(p));
  }
  if (creatureId === 'CR.shadow.twilight_wyvern') {
    const idCard = path.join(dir, 'id_cards', 'ID.CR.shadow.twilight_wyvern.watercolor.png');
    const life = path.join(dir, 'lifestyle', 'LIFESTYLE.CR.shadow.twilight_wyvern.shadow_wing_hunt.concept.01.png');
    return [idCard, life].filter(p => fs.existsSync(p));
  }
  // 影渡鱼：指定 ID 卡 + 影渡生活图
  if (creatureId === 'CR.shadow.shadow_crossing_fish') {
    const idCard = path.join(dir, 'id_cards', 'ID.CR.shadow.shadow_crossing_fish.watercolor.png');
    const life = path.join(dir, 'lifestyle', 'LIFESTYLE.CR.shadow.shadow_crossing_fish.shadow_crossing.concept.01.png');
    return [idCard, life].filter(p => fs.existsSync(p));
  }
  // 幻诱兔：水彩 ID 卡 + 11 张生活图（固定顺序）
  if (creatureId === 'CR.shadow.phantom_lure_hare') {
    const idCard = path.join(dir, 'id_cards', 'ID.CR.shadow.phantom_lure_hare.watercolor.png');
    const lifeOrder = [
      'LIFESTYLE.CR.shadow.phantom_lure_hare.dawn_hunt.watercolor.01.png',
      'LIFESTYLE.CR.shadow.phantom_lure_hare.shadow_morph_display.watercolor.01.png',
      'LIFESTYLE.CR.shadow.phantom_lure_hare.shadow_strike.watercolor.01.png',
      'LIFESTYLE.CR.shadow.phantom_lure_hare.shadow_morph_fish.watercolor.01.png',
      'LIFESTYLE.CR.shadow.phantom_lure_hare.shadow_morph_dragon.watercolor.01.png',
      'LIFESTYLE.CR.shadow.phantom_lure_hare.shadow_morph_serpent.watercolor.01.png',
      'LIFESTYLE.CR.shadow.phantom_lure_hare.shadow_morph_raptor.watercolor.01.png',
      'LIFESTYLE.CR.shadow.phantom_lure_hare.shadow_morph_wolf.watercolor.01.png',
      'LIFESTYLE.CR.shadow.phantom_lure_hare.shadow_morph_bear.watercolor.01.png',
      'LIFESTYLE.CR.shadow.phantom_lure_hare.pale_fur_shadow_display.watercolor.01.png',
      'LIFESTYLE.CR.shadow.phantom_lure_hare.dark_fur_shadow_display.watercolor.01.png',
    ].map(f => path.join(lifeDir, f));
    return [idCard, ...lifeOrder].filter(p => fs.existsSync(p));
  }

  // 夜光脊藤鱼：主 ID 卡 + 4 张生活图（固定顺序）
  if (creatureId === 'CR.aquatic.luminous_spinevine_fish') {
    const idCard = path.join(dir, 'id_cards', 'ID.CR.aquatic.luminous_spinevine_fish.watercolor.png');
    const life = [
      'LIFESTYLE.CR.aquatic.luminous_spinevine_fish.dawn_return.watercolor.01.jpeg',
      'LIFESTYLE.CR.aquatic.luminous_spinevine_fish.night_ambush.watercolor.01.jpeg',
      'LIFESTYLE.CR.aquatic.luminous_spinevine_fish.spine_bait_lure.watercolor.01.jpeg',
      'LIFESTYLE.CR.aquatic.luminous_spinevine_fish.spine_display.watercolor.01.jpeg',
    ].map(f => path.join(lifeDir, f));
    return [idCard, ...life].filter(p => fs.existsSync(p));
  }
  // 渡带导航鳗：主 ID 卡 + 4 张生活图（固定顺序）
  if (creatureId === 'CR.aquatic.crosszone_navigator_eel') {
    const idCard = path.join(dir, 'id_cards', 'ID.CR.aquatic.crosszone_navigator_eel.watercolor.jpeg');
    const life = [
      'LIFESTYLE.CR.aquatic.crosszone_navigator_eel.compass_navigation.watercolor.01.jpeg',
      'LIFESTYLE.CR.aquatic.crosszone_navigator_eel.hunting_ambush.watercolor.01.jpeg',
      'LIFESTYLE.CR.aquatic.crosszone_navigator_eel.migration_route.watercolor.01.jpeg',
      'LIFESTYLE.CR.aquatic.crosszone_navigator_eel.zone_crossing.watercolor.01.jpeg',
    ].map(f => path.join(lifeDir, f));
    return [idCard, ...life].filter(p => fs.existsSync(p));
  }
  // 盐晶红树蟒：主 ID 卡 + 4 张生活图（固定顺序）
  if (creatureId === 'CR.amphibious.saltcrystal_mangrove_python') {
    const idCard = path.join(dir, 'id_cards', 'ID.CR.amphibious.saltcrystal_mangrove_python.watercolor.png');
    const life = [
      'LIFESTYLE.CR.amphibious.saltcrystal_mangrove_python.constriction.watercolor.01.jpeg',
      'LIFESTYLE.CR.amphibious.saltcrystal_mangrove_python.crystal_shed.watercolor.01.jpeg',
      'LIFESTYLE.CR.amphibious.saltcrystal_mangrove_python.mangrove_ambush.watercolor.01.jpeg',
      'LIFESTYLE.CR.amphibious.saltcrystal_mangrove_python.root_rest.watercolor.01.jpeg',
    ].map(f => path.join(lifeDir, f));
    return [idCard, ...life].filter(p => fs.existsSync(p));
  }
  // 翠脊珊瑚园丁：主 ID 卡 + 4 张生活图（固定顺序）
  if (creatureId === 'CR.aquatic.cuiji_coral_gardener') {
    const idCard = path.join(dir, 'id_cards', 'ID.CR.aquatic.cuiji_coral_gardener.watercolor.png');
    const life = [
      'LIFESTYLE.CR.aquatic.cuiji_coral_gardener.bacteria_seeding.watercolor.01.jpeg',
      'LIFESTYLE.CR.aquatic.cuiji_coral_gardener.color_shift.watercolor.01.jpeg',
      'LIFESTYLE.CR.aquatic.cuiji_coral_gardener.pruning.watercolor.01.jpeg',
      'LIFESTYLE.CR.aquatic.cuiji_coral_gardener.territorial_fight.watercolor.01.jpeg',
    ].map(f => path.join(lifeDir, f));
    return [idCard, ...life].filter(p => fs.existsSync(p));
  }
  // 玄鳞渡鸿：主 ID 卡 + 4 张生活图（固定顺序）
  if (creatureId === 'CR.aquatic.obsidian_scale_passage_swan') {
    const idCard = path.join(dir, 'id_cards', 'ID.CR.aquatic.obsidian_scale_passage_swan.watercolor.jpeg');
    const life = [
      'LIFESTYLE.CR.aquatic.obsidian_scale_passage_swan.bristle_defense.watercolor.01.jpeg',
      'LIFESTYLE.CR.aquatic.obsidian_scale_passage_swan.feeding.watercolor.01.jpeg',
      'LIFESTYLE.CR.aquatic.obsidian_scale_passage_swan.flight_migration.watercolor.01.jpeg',
      'LIFESTYLE.CR.aquatic.obsidian_scale_passage_swan.parental_discipline.watercolor.01.jpeg',
    ].map(f => path.join(lifeDir, f));
    return [idCard, ...life].filter(p => fs.existsSync(p));
  }
  // 浮盐结晶龟：主 ID 卡 + 4 张生活图（固定顺序）
  if (creatureId === 'CR.magical.floating_salt_crystal_turtle') {
    const idCard = path.join(dir, 'id_cards', 'ID.CR.magical.floating_salt_crystal_turtle.watercolor.jpeg');
    const life = [
      'LIFESTYLE.CR.magical.floating_salt_crystal_turtle.crystal_mosaic.watercolor.01.jpeg',
      'LIFESTYLE.CR.magical.floating_salt_crystal_turtle.floating_drift.watercolor.01.jpeg',
      'LIFESTYLE.CR.magical.floating_salt_crystal_turtle.living_island.watercolor.01.jpeg',
      'LIFESTYLE.CR.magical.floating_salt_crystal_turtle.mana_balance.watercolor.01.jpeg',
    ].map(f => path.join(lifeDir, f));
    return [idCard, ...life].filter(p => fs.existsSync(p));
  }
  // 盐脉晶龙：主 ID 卡 + 4 张生活图（固定顺序）
  if (creatureId === 'CR.magical.saltvein_crystal_dragon') {
    const idCard = path.join(dir, 'id_cards', 'ID.CR.magical.saltvein_crystal_dragon.watercolor.jpeg');
    const life = [
      'LIFESTYLE.CR.magical.saltvein_crystal_dragon.crystal_growth.watercolor.01.jpeg',
      'LIFESTYLE.CR.magical.saltvein_crystal_dragon.emp_discharge.watercolor.01.jpeg',
      'LIFESTYLE.CR.magical.saltvein_crystal_dragon.mana_charge.watercolor.01.jpeg',
      'LIFESTYLE.CR.magical.saltvein_crystal_dragon.salt_road_dominance.watercolor.01.jpeg',
    ].map(f => path.join(lifeDir, f));
    return [idCard, ...life].filter(p => fs.existsSync(p));
  }

  // 无 index 时退回：ID 卡 + 生活图（仍会包含目录下全部，建议补全 index）
  return [...idCards, ...lifestyle];
}

// ════════════════════════════════════════════
// 发布状态管理
// ════════════════════════════════════════════
function loadStatus() {
  try { return JSON.parse(fs.readFileSync(STATUS_FILE, 'utf8')); } catch { return {}; }
}
function saveStatus(status) {
  fs.mkdirSync(path.dirname(STATUS_FILE), { recursive: true });
  fs.writeFileSync(STATUS_FILE, JSON.stringify(status, null, 2));
}

// ════════════════════════════════════════════
// 扫码登录流程：截取二维码 / 等待登录成功
// ════════════════════════════════════════════
/** 将当前页的登录二维码截取到指定路径，返回是否成功 */
async function captureQrToPath(page, qrPath) {
  let saved = false;
  try {
    const canvas = page.locator('canvas').first();
    await canvas.waitFor({ state: 'visible', timeout: 3000 });
    await canvas.screenshot({ path: qrPath });
    saved = true;
    console.log('  ✅ Captured QR from canvas');
  } catch {
    try {
      const qrImg = page.locator('img[src*="qrcode"], img[alt*="二维码"], [class*="qrcode"] img, [class*="qr-code"] img').first();
      await qrImg.waitFor({ state: 'visible', timeout: 2000 });
      await qrImg.screenshot({ path: qrPath });
      saved = true;
      console.log('  ✅ Captured QR from img');
    } catch {
      try {
        const qrBlock = page.locator('[class*="qrcode"], [class*="qr-code"], [class*="QrCode"]').first();
        await qrBlock.waitFor({ state: 'visible', timeout: 2000 });
        await qrBlock.screenshot({ path: qrPath });
        saved = true;
        console.log('  ✅ Captured QR from block');
      } catch {
        await page.screenshot({ path: qrPath, fullPage: true });
        console.log('  ✅ Saved full page screenshot (QR may be in the image)');
        saved = true;
      }
    }
  }
  return saved;
}

/** 轮询检测是否已登录（创作平台不跳转登录页即视为成功），timeoutMs 内每 3s 检查一次 */
async function waitForLoginSuccess(page, timeoutMs) {
  const step = 3000;
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    await page.waitForTimeout(step);
    try {
      await page.goto('https://creator.xiaohongshu.com/publish/publish', { waitUntil: 'domcontentloaded', timeout: 15000 });
      await page.waitForTimeout(2000);
      const url = page.url();
      if (!url.includes('login') && !url.includes('passport') && !url.includes('error')) {
        return true;
      }
    } catch {
      // 超时或网络问题，继续轮询
    }
  }
  return false;
}

/** 用新页面检测是否已登录（不打扰当前页），返回 true/false */
async function checkLoginWithNewPage(context, timeoutMs = 10000) {
  const page = await context.newPage();
  try {
    await page.goto('https://creator.xiaohongshu.com/publish/publish', { waitUntil: 'domcontentloaded', timeout: Math.min(8000, timeoutMs) });
    await page.waitForTimeout(2000);
    const url = page.url();
    return !url.includes('login') && !url.includes('passport') && !url.includes('error');
  } catch {
    return false;
  } finally {
    await page.close().catch(() => {});
  }
}

/** 等待用户在终端输入 OK 后继续（仅适合本地终端，Agent 请用哨兵文件） */
function waitForUserOk() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question('扫码完成后输入 OK 并回车继续: ', (line) => {
      rl.close();
      resolve(/^ok$/i.test((line || '').trim()));
    });
  });
}

/** 轮询等待哨兵文件出现（Agent 流程：创建该文件即表示「已扫码，请继续」），intervalMs 检查一次，超时 timeoutMs 返回 false */
async function waitForSentinelFile(sentinelPath, timeoutMs = 600000, intervalMs = 2000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (fs.existsSync(sentinelPath)) return true;
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  return false;
}

/** 将二维码图片转为 Base64 / Data URL / 字符画，供远端 Agent 或 console 展示 */
async function qrImageToAgentOutput(qrPath) {
  if (!fs.existsSync(qrPath)) return {};
  const buf = fs.readFileSync(qrPath);
  const base64 = buf.toString('base64');
  const dataUrl = 'data:image/png;base64,' + base64;
  const lines = [];
  for (let i = 0; i < base64.length; i += 76) lines.push(base64.slice(i, i + 76));
  const ascii = await qrToCharArt(buf);
  return { dataUrl, base64, base64Chunked: lines, ascii };
}

/** 将 PNG 转为字符画（█/空格），适合 console 显示；依赖 pngjs 解析像素，失败时退回简单占位 */
async function qrToCharArt(buf) {
  let png;
  try {
    const mod = await import('pngjs');
    png = mod.PNG.sync.read(Buffer.from(buf));
  } catch {
    return qrToAsciiFallback(buf);
  }
  const { width, height, data } = png;
  const targetCols = 40;
  const cellW = Math.max(1, width / targetCols);
  const cellH = cellW;
  const outRows = Math.floor(height / cellH);
  const outCols = Math.floor(width / cellW);
  const lines = [];
  for (let oy = 0; oy < outRows; oy++) {
    let line = '';
    for (let ox = 0; ox < outCols; ox++) {
      let sum = 0;
      let n = 0;
      for (let py = Math.floor(oy * cellH); py < Math.min(height, Math.floor((oy + 1) * cellH)); py++) {
        for (let px = Math.floor(ox * cellW); px < Math.min(width, Math.floor((ox + 1) * cellW)); px++) {
          const i = (py * width + px) * 4;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const a = data[i + 3] !== undefined ? data[i + 3] : 255;
          if (a < 128) continue;
          sum += 0.299 * r + 0.587 * g + 0.114 * b;
          n++;
        }
      }
      const lum = n > 0 ? sum / n : 255;
      line += lum < 140 ? '\u2588' : ' ';
    }
    lines.push(line);
  }
  return lines.join('\n');
}

/** 无 pngjs 或解析失败时的占位字符画 */
function qrToAsciiFallback(buf) {
  const b64 = buf.toString('base64');
  const rows = 20;
  const cols = 40;
  const step = Math.max(1, Math.floor(b64.length / (rows * cols)));
  const out = [];
  for (let r = 0; r < rows; r++) {
    let line = '';
    for (let c = 0; c < cols; c++) {
      const i = (r * cols + c) * step % b64.length;
      const ch = b64[i] || 'A';
      line += /[A-Za-z0-9+]/.test(ch) ? '#' : '.';
    }
    out.push(line);
  }
  return out.join('\n');
}

// ════════════════════════════════════════════
// Playwright 发布流程
// ════════════════════════════════════════════
/**
 * @param {object} [opts] - { topicTag?: string, doPublish?: boolean }
 */
async function publishOne(context, creature, images, title, content, opts = {}) {
  const { topicTag, doPublish = true } = opts;
  const page = context.pages()[0] || await context.newPage();

  // 导航到小红书创作平台
  console.log('  📡 Navigating to XHS creator platform...');
  await page.goto('https://creator.xiaohongshu.com/publish/publish', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(3000);

  // 检查登录态
  const url = page.url();
  if (url.includes('login') || url.includes('passport')) {
    console.log('  ⚠️ 需要登录！请在打开的 Chrome 窗口中手动登录小红书。');
    console.log('  ⏳ 等待登录完成（最多 120 秒）...');
    try {
      await page.waitForURL('**/publish/**', { timeout: 120000 });
      console.log('  ✅ 登录成功！');
      await page.waitForTimeout(2000);
    } catch {
      console.log('  ❌ 登录超时。请先运行 --login-only 完成登录。');
      return { status: 'needs_login' };
    }
  }

  // 先点击"上传图文" tab（默认可能在"上传视频"）
  console.log('  📤 Switching to image upload tab...');
  await page.waitForTimeout(2000);

  // 点击"上传图文" tab
  try {
    // 优先用精确文本匹配
    const imgTab = page.locator('span:text-is("上传图文"), div:text-is("上传图文"), a:text-is("上传图文")').first();
    await imgTab.click({ timeout: 5000 });
    console.log('  ✅ Clicked "上传图文" tab');
    await page.waitForTimeout(2000);
  } catch {
    // 备选：用更宽泛的选择器
    try {
      const tabs = await page.locator('[class*="tab"], [class*="menu"]').filter({ hasText: '图文' }).all();
      if (tabs.length > 0) {
        await tabs[0].click();
        console.log('  ✅ Clicked image tab (fallback)');
        await page.waitForTimeout(2000);
      }
    } catch {
      console.log('  ⚠️ Could not switch to image tab, continuing anyway...');
    }
  }

  // 现在查找图片上传 input
  let fileInput = null;
  const allInputs = await page.locator('input[type="file"]').all();
  console.log(`  🔍 Found ${allInputs.length} file inputs`);

  for (let i = 0; i < allInputs.length; i++) {
    const accept = await allInputs[i].getAttribute('accept') || '';
    const multiple = await allInputs[i].getAttribute('multiple');
    console.log(`    Input ${i}: accept="${accept.substring(0, 80)}" multiple=${multiple !== null}`);
    if (accept.includes('image') || accept.includes('.jpg') || accept.includes('.jpeg') || accept.includes('.png') || accept.includes('.webp')) {
      fileInput = allInputs[i];
      console.log(`  ✅ Using input ${i} (image input)`);
      break;
    }
  }

  // 如果还是没找到，用最后一个非视频的 input
  if (!fileInput && allInputs.length > 0) {
    for (let i = allInputs.length - 1; i >= 0; i--) {
      const accept = await allInputs[i].getAttribute('accept') || '';
      if (!accept.includes('.mp4') && !accept.includes('.mov')) {
        fileInput = allInputs[i];
        console.log(`  ✅ Using input ${i} (non-video fallback)`);
        break;
      }
    }
  }

  if (!fileInput) {
    console.log('  ❌ No suitable image file input found');
    const screenshotPath = path.join(ROOT, 'temp_assets', `xhs_noinput_${creature.id}.png`);
    await page.screenshot({ path: screenshotPath, fullPage: true });
    console.log(`  📸 Debug screenshot: ${screenshotPath}`);
    return { status: 'failed', error: 'No image file input found' };
  }

  // 上传图片 — 检查是否支持 multiple
  const isMultiple = (await fileInput.getAttribute('multiple')) !== null;
  console.log(`  📤 Uploading ${images.length} images (multiple=${isMultiple})...`);

  try {
    if (isMultiple) {
      await fileInput.setInputFiles(images);
    } else {
      // 单文件 input — 逐个上传
      for (let i = 0; i < images.length; i++) {
        console.log(`    Uploading ${i + 1}/${images.length}: ${path.basename(images[i])}`);
        await fileInput.setInputFiles(images[i]);
        await page.waitForTimeout(2000);
        // 上传后可能需要重新获取 input（DOM 可能更新）
        if (i < images.length - 1) {
          const updatedInputs = await page.locator('input[type="file"]').all();
          for (const inp of updatedInputs) {
            const accept = await inp.getAttribute('accept') || '';
            if (accept.includes('image') || accept.includes('.jpg') || accept.includes('.png')) {
              fileInput = inp;
              break;
            }
          }
        }
      }
    }
    console.log('  ✅ Images uploaded');
  } catch (e) {
    console.log(`  ❌ Upload failed: ${e.message}`);
    return { status: 'failed', error: `Upload failed: ${e.message}` };
  }

  // 等待上传完成
  await page.waitForTimeout(5000);

  // 填写标题
  console.log('  ✏️ Filling title...');
  const titleInput = page.locator('[placeholder*="标题"], [placeholder*="填写标题"], .c-input_inner input, #title-input').first();
  try {
    await titleInput.waitFor({ timeout: 10000 });
    await titleInput.click();
    await titleInput.fill(title.substring(0, 20)); // 小红书标题限制 20 字
    console.log(`  ✅ Title: ${title.substring(0, 20)}`);
  } catch {
    console.log('  ⚠️ Title input not found, trying alternative selectors...');
    // 尝试其他选择器
    try {
      const altTitle = page.locator('input[maxlength]').first();
      await altTitle.fill(title.substring(0, 20));
    } catch {
      console.log('  ⚠️ Could not fill title');
    }
  }

  // 填写正文
  console.log('  ✏️ Filling content...');
  const contentInput = page.locator('[placeholder*="输入正文"], [contenteditable="true"], .ql-editor, #post-textarea').first();
  try {
    await contentInput.waitFor({ timeout: 10000 });
    await contentInput.click();
    // 使用 keyboard.type 而不是 fill，因为可能是 contenteditable
    await page.keyboard.type(content, { delay: 10 });
    console.log('  ✅ Content filled');
  } catch {
    console.log('  ⚠️ Content area not found');
  }

  await page.waitForTimeout(2000);

  // 可选：添加话题 tag（复用通用能力）
  if (topicTag) {
    console.log(`  🏷️ Adding topic #${topicTag}...`);
    const ok = await addTopicTag(page, topicTag, { log: (msg) => console.log('    ' + msg) });
    if (ok) console.log(`  ✅ Topic #${topicTag} added`);
    else console.log(`  ⚠️ Topic #${topicTag} not selected (may add manually)`);
    await page.waitForTimeout(1000);
  }

  // 点击发布
  if (DRY_RUN || !doPublish) {
    console.log('  🏷️ ' + (DRY_RUN ? 'DRY RUN' : 'Test mode') + ' — skipping publish, taking screenshot instead');
    const screenshotPath = path.join(ROOT, 'temp_assets', `xhs_preview_${creature.id}.png`);
    await page.screenshot({ path: screenshotPath, fullPage: true });
    console.log(`  📸 Screenshot: ${screenshotPath}`);
    return { status: 'dry_run', screenshot: screenshotPath };
  }

  console.log('  🚀 Looking for publish button...');
  const publishBtn = page.locator('button:has-text("发布"), button:has-text("发布笔记")').first();
  try {
    await publishBtn.waitFor({ timeout: 10000 });
    await publishBtn.click();
    console.log('  ✅ Publish button clicked');
    await page.waitForTimeout(5000);

    const finalUrl = page.url();
    console.log(`  📍 Final URL: ${finalUrl}`);
    return { status: 'published', url: finalUrl };
  } catch {
    console.log('  ⚠️ Publish button not found, saving screenshot...');
    const screenshotPath = path.join(ROOT, 'temp_assets', `xhs_error_${creature.id}.png`);
    await page.screenshot({ path: screenshotPath, fullPage: true });
    return { status: 'failed', error: 'Publish button not found', screenshot: screenshotPath };
  }
}

// ════════════════════════════════════════════
// MAIN
// ════════════════════════════════════════════
async function main() {
  console.log(`\n${'═'.repeat(60)}`);
  console.log(`  XHS PUBLISHER — Chrome + Persistent Profile`);
  console.log(`  Profile: ${PROFILE_DIR}`);
  console.log(`  Status:  ${STATUS_FILE}`);
  console.log(`  Mode: ${DRY_RUN ? 'DRY RUN' : LOGIN_ONLY ? 'LOGIN ONLY' : LOGIN_QR_ONLY ? 'LOGIN QR ONLY' : LOGIN_QR ? 'LOGIN QR (wait+save)' : CHECK_LOGIN ? 'CHECK LOGIN' : 'PUBLISH'}`);
  console.log(`${'═'.repeat(60)}\n`);

  // ── 无头截取登录二维码（仅截取，不等待不保存登录态）──
  if (LOGIN_QR_ONLY) {
    const qrPath = path.join(ROOT, 'temp_assets', 'xhs_login_qrcode.png');
    fs.mkdirSync(path.dirname(qrPath), { recursive: true });
    let browser;
    try {
      console.log('🚀 Launching headless Chrome (mimic real Chrome)...');
      browser = await chromium.launch(HEADLESS_LAUNCH_OPTIONS);
      const ctx = await browser.newContext(HEADLESS_CONTEXT_OPTIONS);
      const page = await ctx.newPage();
      await page.goto('https://www.xiaohongshu.com/explore', { waitUntil: 'load', timeout: 30000 });
      await page.waitForTimeout(5000);
      console.log(`  URL: ${page.url()}`);
      await page.waitForTimeout(2000);
      const saved = await captureQrToPath(page, qrPath);
      await ctx.close();
      await browser.close();
      if (saved) {
        console.log(`\n📷 二维码已保存: ${qrPath}`);
        console.log('   请用小红书 APP 扫描该图片完成登录。');
      }
    } catch (e) {
      console.error('❌', e.message);
      if (browser) await browser.close().catch(() => {});
      process.exit(1);
    }
    return;
  }

  // ── 扫码登录（有头）：探索页内二维码可见，扫码完成后关闭浏览器窗口即触发检测并保存 ──
  if (LOGIN_QR) {
    fs.mkdirSync(path.dirname(STORAGE_STATE_FILE), { recursive: true });
    let ctx;
    try {
      console.log('🚀 扫码登录（有头）— 请在弹出的浏览器窗口内用手机扫码');
      ctx = await chromium.launchPersistentContext(PROFILE_DIR, {
        channel: 'chrome',
        headless: false,
        viewport: { width: 1280, height: 900 },
        args: ['--disable-blink-features=AutomationControlled'],
      });
      const page = ctx.pages()[0] || await ctx.newPage();
      console.log('📡 打开探索页（二维码将显示在浏览器窗口内）…');
      await page.goto('https://www.xiaohongshu.com/explore', { waitUntil: 'load', timeout: 30000 });
      await page.waitForTimeout(2000);
      console.log('');
      console.log('请用小红书 APP 扫描浏览器窗口中的二维码。');
      console.log('扫码完成后请直接关闭浏览器窗口 — 脚本会检测到并保存登录态。');
      console.log('');
      let saved = false;
      const deadline = Date.now() + 600000;
      while (Date.now() < deadline && !saved) {
        const onClose = new Promise((resolve) => page.once('close', () => resolve('closed')));
        const tick = new Promise((r) => setTimeout(r, 5000));
        const result = await Promise.race([onClose, tick]);
        if (result === 'closed') {
          console.log('检测到浏览器窗口已关闭。');
          break;
        }
        if (page.isClosed()) break;
        try {
          const loggedIn = await checkLoginWithNewPage(ctx, 8000);
          if (loggedIn) {
            await ctx.storageState({ path: STORAGE_STATE_FILE });
            console.log('XHS_LOGIN_SAVED=' + STORAGE_STATE_FILE);
            console.log('✅ 已检测到登录，登录态已保存。可关闭浏览器窗口。');
            saved = true;
            break;
          }
        } catch (_) {
          if (page.isClosed()) break;
        }
      }
      try {
        await ctx.close();
      } catch (_) {}
      if (saved) {
        console.log('登录态已导出到 ' + path.basename(STORAGE_STATE_FILE) + '（可拷贝到其他环境复用）。');
      } else {
        console.log('⏱️ 未检测到登录态。请确认已扫码成功后再关闭浏览器，或重新执行 --login-qr。');
      }
    } catch (e) {
      console.error('❌', e.message);
      if (ctx) await ctx.close().catch(() => {});
      process.exit(1);
    }
    return;
  }

  // ── 检查当前 profile / 登录态文件 是否有登录态 ──
  if (CHECK_LOGIN) {
    let ctx;
    let browserForCheck = null;
    try {
      if (fs.existsSync(STORAGE_STATE_FILE)) {
        console.log('🚀 使用已保存的登录态文件检查…');
        browserForCheck = await chromium.launch({ channel: 'chrome', headless: true });
        ctx = await browserForCheck.newContext({
          storageState: STORAGE_STATE_FILE,
          viewport: { width: 1280, height: 900 },
        });
      } else {
        console.log('🚀 使用持久化 profile 检查…');
        ctx = await chromium.launchPersistentContext(PROFILE_DIR, {
          channel: 'chrome',
          headless: true,
          viewport: { width: 1280, height: 900 },
          args: ['--disable-blink-features=AutomationControlled'],
        });
      }
      const page = ctx.pages()[0] || await ctx.newPage();
      await page.goto('https://creator.xiaohongshu.com/publish/publish', { waitUntil: 'domcontentloaded', timeout: 20000 });
      await page.waitForTimeout(3000);
      const url = page.url();
      await ctx.close();
      if (browserForCheck) await browserForCheck.close();
      const hasLogin = !url.includes('login') && !url.includes('passport');
      if (hasLogin) {
        console.log('\n✅ 有登录态 — 可正常发布。');
        console.log(`   URL: ${url}`);
      } else {
        console.log('\n❌ 无登录态 — 未登录或已过期。');
        console.log(`   URL: ${url}`);
        console.log('   请运行 --login-only 在有头浏览器中登录，或 --login-qr 完成扫码登录流程并保存登录态。');
      }
    } catch (e) {
      console.error('❌', e.message);
      if (ctx) await ctx.close().catch(() => {});
      if (browserForCheck) await browserForCheck.close().catch(() => {});
      process.exit(1);
    }
    return;
  }

  // 全程有头：登录与发布均使用有头浏览器（便于 Windows / OpenClaw 等环境）
  let context;
  let browserForPublish = null;
  try {
    if (fs.existsSync(STORAGE_STATE_FILE)) {
      console.log('🚀 使用已保存的登录态（有头）发布…');
      browserForPublish = await chromium.launch({
        channel: 'chrome',
        headless: false,
        args: ['--disable-blink-features=AutomationControlled'],
      });
      context = await browserForPublish.newContext({
        storageState: STORAGE_STATE_FILE,
        viewport: { width: 1280, height: 900 },
      });
    } else {
      console.log(LOGIN_ONLY ? '🚀 使用持久化 profile（有头）登录…' : '🚀 使用持久化 profile（有头）发布…');
      context = await chromium.launchPersistentContext(PROFILE_DIR, {
        channel: 'chrome',
        headless: false,
        viewport: { width: 1280, height: 900 },
        args: ['--disable-blink-features=AutomationControlled'],
      });
    }

  // 注册 SIGINT 处理 — Ctrl+C 时优雅关闭浏览器
  process.on('SIGINT', async () => {
    console.log('\n🛑 Ctrl+C received, closing browser gracefully...');
    await context.close().catch(() => {});
    if (browserForPublish) await browserForPublish.close().catch(() => {});
    process.exit(0);
  });

  if (LOGIN_ONLY) {
    console.log('\n🔑 LOGIN MODE — 打开创作平台（开发者界面）');
    const page = context.pages()[0] || await context.newPage();
    await page.goto('https://creator.xiaohongshu.com/publish/publish');
    console.log('请在浏览器页面内完成登录（扫码或账号密码均可）。');
    console.log('登录完成后在终端按 Ctrl+C 退出即可（会同时导出一份登录态文件，供发布/读评论共用、避免 profile 占用）。');
    await new Promise((resolve) => {
      process.once('SIGINT', async () => {
        try {
          fs.mkdirSync(path.dirname(STORAGE_STATE_FILE), { recursive: true });
          await context.storageState({ path: STORAGE_STATE_FILE });
          console.log('\n✅ 已导出登录态到 ' + path.basename(STORAGE_STATE_FILE) + '，发布与读评论将优先使用该文件，不再占用 profile。');
        } catch (e) {
          console.log('\n⚠️ 导出登录态失败:', e.message);
        }
        await context.close().catch(() => {});
        if (browserForPublish) await browserForPublish.close().catch(() => {});
        resolve();
      });
    });
    return;
  }

  // ── 上传图文·上传图片 流程测试（新内容 + #openclaw，默认不点发布）──
  if (TEST_UPLOAD) {
    const testId = 'test-upload';
    const testImage = path.join(ROOT, 'temp_assets', 'xhs_longform_cover_placeholder.png');
    const altImage = path.join(ROOT, 'temp_assets', 'xhs_upload_test.png');
    let imagePath = fs.existsSync(testImage) ? testImage : (fs.existsSync(altImage) ? altImage : null);
    if (!imagePath && PUBLISH_QUEUE.length) {
      const firstImages = getImagesFromIndex(PUBLISH_QUEUE[0].id);
      if (firstImages.length) imagePath = firstImages[0];
    }
    if (!imagePath) {
      console.log('  ⚠️ 未找到测试图片，请放置 temp_assets/xhs_longform_cover_placeholder.png 或 xhs_upload_test.png');
      console.log('  或从 docs/creatures 任选一张图复制到 temp_assets/xhs_upload_test.png 后重试。');
    }
    const testTitle = 'OpenClaw 机器人向大家打招呼';
    const testContent = '大家好～这个小红书账号之后会由 OpenClaw 进行全自动运营，特此跟大家打个招呼！';
    const images = imagePath ? [imagePath] : [];
    if (images.length === 0) {
      await context.close().catch(() => {});
      if (browserForPublish) await browserForPublish.close().catch(() => {});
      process.exit(1);
    }
    console.log('\n📤 测试：上传图文 → 上传图片（新内容 + #openclaw）');
    console.log(`   图片: ${path.basename(images[0])}`);
    console.log(`   标题: ${testTitle}`);
    const doPublish = args['publish'] === 'true';
    console.log('   ' + (doPublish ? '将点击发布' : '不点发布，仅填表截图'));
    const result = await publishOne(context, { id: testId }, images, testTitle, testContent, {
      topicTag: 'openclaw',
      doPublish,
    });
    console.log(`\n📊 测试结果: ${result.status}`);
    if (result.screenshot) console.log(`   📸 ${result.screenshot}`);
    await context.close().catch(() => {});
    if (browserForPublish) await browserForPublish.close().catch(() => {});
    return;
  }

  const status = loadStatus();
  const creatureIds = ONLY_CREATURE ? ONLY_CREATURE.split(',').map(s => s.trim()) : [];
  const queue = PUBLISH_QUEUE.filter(c => {
    if (SHADOW_ONLY && !c.id.startsWith('CR.shadow.')) return false;
    if (EXCLUDE_IDS.length && EXCLUDE_IDS.some(ex => c.id.includes(ex))) return false;
    if (ONLY_CREATURE) {
      const match = creatureIds.length > 1
        ? creatureIds.some(id => c.id.includes(id))
        : c.id.includes(ONLY_CREATURE);
      if (!match) return false;
    }
    if (PUBLISH_ALL) return true;
    if (FORCE_REPUBLISH) return true; // 强制发布（含补发完整版），配合 --creature 使用
    return !status[c.id]?.published; // 只发布未发布的
  });

  console.log(`📋 Queue: ${queue.length} creatures to publish\n`);

  for (const creature of queue) {
    console.log(`\n${'─'.repeat(50)}`);
    console.log(`  ${creature.name_cn} (${creature.id})`);
    console.log(`${'─'.repeat(50)}`);

    // 收集图片
    const images = getImages(creature.id);
    if (images.length === 0) {
      console.log('  ❌ No images found, skipping');
      continue;
    }
    console.log(`  📷 ${images.length} images (ID: 1, Lifestyle: ${images.length - 1})`);

    // 读取 spec 生成文案
    const specPath = path.join(BASE, creature.id, `${creature.id}.md`);
    const specText = fs.existsSync(specPath) ? fs.readFileSync(specPath, 'utf8') : '';
    const { title, content } = generateContent(creature, specText);
    console.log(`  📝 Title: ${title.substring(0, 40)}...`);

    if (DRY_RUN) {
      console.log(`  📄 Content preview:\n${content.substring(0, 200)}...`);
    }

    // 发布
    const result = await publishOne(context, creature, images, title, content);
    console.log(`  📊 Result: ${result.status}`);

    // 更新状态
    status[creature.id] = {
      published: result.status === 'published',
      status: result.status,
      url: result.url,
      timestamp: new Date().toISOString(),
    };
    saveStatus(status);

    if (result.status === 'needs_login') {
      console.log('\n⚠️ Login required. Run with --login-only first.');
      break;
    }

    // 发布间隔 — 避免频率限制
    if (queue.indexOf(creature) < queue.length - 1) {
      console.log('  ⏳ Waiting 10s before next post...');
      await new Promise(r => setTimeout(r, 10000));
    }
  }

  console.log(`\n${'═'.repeat(60)}`);
  console.log(`  DONE. Status saved to ${STATUS_FILE}`);
  console.log(`${'═'.repeat(60)}\n`);
  } finally {
    if (context) await context.close().catch(() => {});
    if (browserForPublish) await browserForPublish.close().catch(() => {});
  }
}

main().catch(e => { console.error(e); process.exit(1); });
