#!/usr/bin/env node
/**
 * 门娜（Menna）生活图生成 — Gemini API 直连
 * 以 ID 图作为参考，使用四层防御策略
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

// ── Config ──
const API_KEY = fs.readFileSync(path.join(ROOT, '.env'), 'utf8')
  .match(/GEMINI_API_KEY=(.+)/)?.[1]?.trim();
if (!API_KEY) { console.error('Missing GEMINI_API_KEY in .env'); process.exit(1); }

const MODEL = 'gemini-2.0-flash-exp-image-generation';
const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;
const SAVE_DIR = path.join(ROOT, 'docs/creatures/creatures/CR.aquatic.salt_vein_folk/images/characters');
const IMG_BASE = path.join(ROOT, 'docs/creatures/creatures/CR.aquatic.salt_vein_folk/images');

// ── Reference images ──
function loadRef(relPath) {
  const full = path.join(IMG_BASE, relPath);
  if (!fs.existsSync(full)) { console.warn(`⚠ Ref not found: ${full}`); return null; }
  const buf = fs.readFileSync(full);
  return { inline_data: { mime_type: 'image/png', data: buf.toString('base64') } };
}

// ── ANATOMY NEGATION BLOCK ──
const ANATOMY_BLOCK = `
CRITICAL ANATOMY CONSTRAINT — READ BEFORE GENERATING:
This character is a CECAELIA (octopus-person), like Ursula from Disney's The Little Mermaid.
She has a HUMAN UPPER BODY (head, arms, torso) that ENDS at the waist.
She has NORMAL HUMAN-LIKE HAIR — long, ice-blue, flowing hair. NOT tentacle hair, NOT tendrils.
Below the waist: EXACTLY EIGHT (8) long octopus tentacles replace the entire lower body.
There are absolutely NO human legs, NO feet, NO knees, NO thighs, NO human lower body.
There is NO mermaid tail, NO fish fin, NO single tail. EIGHT SEPARATE TENTACLES.
The tentacles grow DIRECTLY from the waist. Think: Ursula's body plan.
The eight tentacles are THICK, MUSCULAR, with SUCTION CUPS on the inner side.
DO NOT draw any human legs. DO NOT draw feet. DO NOT draw a fish tail.
Make the tentacles LARGER and more prominent — they should occupy at least 40% of the image.
`.trim();

const CHARACTER_DESC = `
CHARACTER: Menna (门娜), young female cecaelia hunter/scout of the Salt-Vein Folk.
- Skin: Blue-gray, cold-toned, semi-translucent with branching salt-vein patterns (golden-white lightning-like lines)
- Hair: Long ice-blue NORMAL hair (not tentacles), floating in water
- Eyes: Large amber-gold HORIZONTAL PUPILS (octopus-like)
- Lower body: EIGHT dark muscular octopus tentacles with suction cups
- Three pale parallel scars on inner left forearm
- Equipment: Dark navy sea-leather chest wrap (silver buckle), crystal orb belt, transparent salt-crystal spear (glows when salt veins activate)
`.trim();

// ── 5 Lifestyle Scenes ──
const scenes = [
  {
    filename: 'PHOTO.salt_vein_folk.menna.ambush.png',
    prompt: `${ANATOMY_BLOCK}

${CHARACTER_DESC}

SCENE: "The Patient Hunter" — Menna is COILED among dark coral formations, her eight tentacles wrapped tightly around rocks and crevices, perfectly camouflaged. Her skin color has shifted to match the dark reef (chromatophore camouflage). Only her amber-gold eyes are visible, glowing faintly in the darkness, watching prey approach. One tentacle is COILED around her salt-crystal spear, poised to strike. The scene is extremely dark with only faint bioluminescent ambient light from coral.

POSE: Crouching/coiled — tentacles spread across rock surfaces gripping with suction cups, body low and compressed. She is NOT standing, NOT sitting on legs. Her tentacles ARE her support structure.
CAMERA: Wide shot showing her blending into the reef. The tentacles spread across 60% of the frame.
STYLE: Cinematic, dark, photorealistic, single faint light source. Predator-in-ambush atmosphere.
Do not include any text, labels, titles, watermarks, UI elements, or buttons.`
  },
  {
    filename: 'PHOTO.salt_vein_folk.menna.salt_crossing.png',
    prompt: `${ANATOMY_BLOCK}

${CHARACTER_DESC}

SCENE: "Salt Vein Activation" — Menna is SWIMMING through the purple-tinged saltline boundary (跃盐边界). Her entire body's salt-vein patterns have activated: brilliant GOLDEN-WHITE lightning-like veins glow intensely across her skin, especially visible on her arms, torso, and all eight tentacles. The tentacles trail behind her in a powerful jet-propulsion formation (gathered together like a rocket nozzle). The water around her is tinted purple (the saltline), and her golden glow creates a dramatic contrast against the purple water.

POSE: Horizontal swimming/jetting — all eight tentacles gathered and trailing behind, body streamlined. NOT standing. NOT walking. She is PROPELLING through water.
CAMERA: Side profile, full body visible, showing the streamlined jet formation of all eight tentacles.
STYLE: Cinematic, vibrant contrast of golden glow vs purple water, epic atmosphere. Photorealistic.
Do not include any text, labels, titles, watermarks, UI elements, or buttons.`
  },
  {
    filename: 'PHOTO.salt_vein_folk.menna.spear_strike.png',
    prompt: `${ANATOMY_BLOCK}

${CHARACTER_DESC}

SCENE: "The Kill" — Menna lunges forward in a devastating spear thrust at prey (a fish silhouette). Her upper body is extended forward, both arms driving the glowing salt-crystal spear. Meanwhile, her eight tentacles SPREAD WIDE behind and around her in a dramatic fan/star pattern — some tentacles anchor to nearby rocks for leverage, others reach forward to grab the prey. The salt-crystal spear blade is glowing with activated salt-vein energy. Motion blur on the spear tip suggests speed.

POSE: Dynamic lunge — upper body forward, tentacles fanned out in all directions for stability and grabbing. She is NOT standing on legs. The tentacles are anchoring, balancing, and reaching.
CAMERA: Dramatic angle from below looking up, showing the spread tentacles filling the frame edges.
STYLE: Cinematic action shot, dramatic lighting, motion energy. Dark underwater background.
Do not include any text, labels, titles, watermarks, UI elements, or buttons.`
  },
  {
    filename: 'PHOTO.salt_vein_folk.menna.resting.png',
    prompt: `${ANATOMY_BLOCK}

${CHARACTER_DESC}

SCENE: "Quiet Vigil" — Menna rests atop a large coral boulder, her eight tentacles DRAPED and CASCADING down the rock like a living curtain. Some tentacles are loosely curled, one is absently touching/exploring the rock surface with its suction cups (her habit of "reading" surfaces). Her spear leans against the rock. She gazes into the distance with those piercing amber eyes. Her long ice-blue hair drifts in the gentle current. Faint golden salt-vein lines visible on her skin. Peaceful but watchful atmosphere.

POSE: Perched on tentacles (NOT sitting with legs) — tentacles form a nest/drape over the rock, supporting her body. She is elevated on her own tentacle mass. Think of an octopus resting on a rock.
CAMERA: Medium shot, eye-level, showing tentacles draping over the rock taking up lower 50% of frame.
STYLE: Serene, cinematic, soft underwater light filtering from above. Calm but alert mood.
Do not include any text, labels, titles, watermarks, UI elements, or buttons.`
  },
  {
    filename: 'PHOTO.salt_vein_folk.menna.portrait_close.png',
    prompt: `${ANATOMY_BLOCK}

${CHARACTER_DESC}

SCENE: "The Watcher's Gaze" — Close-up portrait of Menna's face and upper body, with several tentacles visible curling around the frame edges and into the foreground. Her amber-gold HORIZONTAL PUPILS are the focal point — large, intense, predatory. Salt-vein patterns on her temples and collarbone glow faintly golden. Her long ice-blue hair floats around her face. Dark underwater background with rim light outlining her silhouette. Two or three tentacles curl INTO THE FRAME from the bottom and sides, with suction cups visible — reminding the viewer this is not a human.

POSE: Floating, facing camera, tentacles present at frame edges. NOT standing.
CAMERA: Close-up portrait, face and upper torso, with tentacles entering frame from below.
STYLE: Cinematic portrait, dramatic rim lighting, intense atmosphere. Extreme detail on eyes and skin texture.
Do not include any text, labels, titles, watermarks, UI elements, or buttons.`
  }
];

// ── Generate ──
async function generateImage(scene, refParts) {
  console.log(`\n🎨 Generating: ${scene.filename}`);
  const savePath = path.join(SAVE_DIR, scene.filename);

  const parts = [
    ...refParts,
    { text: `Use the reference images above as BOTH style reference AND anatomy reference. This character is a cecaelia — human upper body with octopus tentacles below the waist. Maintain the same character design, face, and coloring as shown in the reference. Generate a NEW scene:\n\n${scene.prompt}` }
  ];

  const body = {
    contents: [{ parts }],
    generationConfig: { responseModalities: ['TEXT', 'IMAGE'] }
  };

  const resp = await fetch(`${API_URL}?key=${API_KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });

  if (!resp.ok) {
    const err = await resp.text();
    console.error(`❌ API error ${resp.status}: ${err.substring(0, 500)}`);
    return false;
  }

  const data = await resp.json();
  const candidate = data.candidates?.[0]?.content?.parts;
  if (!candidate) {
    console.error('❌ No candidates in response');
    console.error(JSON.stringify(data).substring(0, 500));
    return false;
  }

  const imgPart = candidate.find(p => p.inlineData);
  if (!imgPart) {
    const textPart = candidate.find(p => p.text);
    console.error('❌ No image in response.', textPart?.text?.substring(0, 300) || '');
    return false;
  }

  const buf = Buffer.from(imgPart.inlineData.data, 'base64');
  const isPNG  = buf[0]===0x89 && buf[1]===0x50 && buf[2]===0x4E && buf[3]===0x47;
  const isJPEG = buf[0]===0xFF && buf[1]===0xD8 && buf[2]===0xFF;
  if (!isPNG && !isJPEG) {
    console.error(`❌ Bad magic bytes: ${buf.slice(0,8).toString('hex')}`);
    return false;
  }

  fs.mkdirSync(path.dirname(savePath), { recursive: true });
  fs.writeFileSync(savePath, buf);
  console.log(`✅ Saved: ${savePath} (${buf.length} bytes, ${isPNG ? 'PNG' : 'JPEG'})`);
  return true;
}

async function main() {
  console.log('=== Menna Lifestyle Images (Gemini API) ===');
  console.log(`Model: ${MODEL}`);

  // Load ID card as primary reference (use v2 — better tentacle detail)
  const refParts = [];
  const ref1 = loadRef('id_cards/ID.salt_vein_folk.menna.cinematic.v2.png');
  if (ref1) { refParts.push(ref1); console.log('📎 Loaded ref: Menna ID card v2'); }
  const ref2 = loadRef('id_cards/ID.salt_vein_folk.menna.cinematic.v1.png');
  if (ref2) { refParts.push(ref2); console.log('📎 Loaded ref: Menna ID card v1'); }

  if (refParts.length === 0) {
    console.error('❌ No ID card reference images found! Cannot proceed without anatomy reference.');
    process.exit(1);
  }

  let success = 0;
  for (let i = 0; i < scenes.length; i++) {
    const ok = await generateImage(scenes[i], refParts);
    if (ok) success++;
    if (i < scenes.length - 1) {
      console.log('⏳ Waiting 3s...');
      await new Promise(r => setTimeout(r, 3000));
    }
  }

  console.log(`\n=== Done: ${success}/${scenes.length} images generated ===`);
}

main().catch(e => { console.error(e); process.exit(1); });
