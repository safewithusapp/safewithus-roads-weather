#!/usr/bin/env node
// 🧩 المربّعات — يقسّم بيانات الدولة مربّعات صغيرة عشان الخادم يجيب مربّع
//    السائق فقط، بدل ما يحمل الدولة كلها.
//
// 👶 القصة: ملفات الدولة ضخمة (السعودية وحدها ٦ ميجا)، وخادم كلاودفلير
// يشيل ٣ ميجا بس. فنقطّع الخريطة مربّعات درجة × درجة (≈ ١١١ كم)، وكل مربّع
// ملف JSON صغير. السائق في الطائف؟ الخادم يجيب مربّع الطائف ويحفظه، وألف
// سائق بعده يستفيدون من نفس النسخة.
//
//   tiles/<cc>/<lat>_<lon>.json     ← مربّع واحد، أرقامه فقط
//
// 🧷 الهالة: كل نقطة تُنسخ كذلك للمربّعات المجاورة لو كانت قريبة من الحد
// (HALO_DEG)، لأن الخادم يبحث في دائرة ٥ كم حول السائق — فلو وقف على حافة
// المربّع لا زال يشوف اللي خلف الحد.
//
// 🧱 الخلايا (الطقس والغبار) مربّعاتها أكبر، فتُنسخ لكل مربّع تلمسه.
//
//   COUNTRY=SA node scripts/tiles.mjs        أو: node scripts/tiles.mjs SA
//
// يطبع STATUS=DONE في آخر سطر (القائد يقرأها).

import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { sharedScoreOf } from "./lib/sharedRoads.mjs";
import { doorScoreOf, splitByTile, DOOR_CELLS_PER_DEG } from "./lib/doorStreets.mjs";
import { decode } from "./lib/speedLines.mjs";
import { partFiles } from "./lib/parts.mjs"; // 📚 sharedRoads.ts + sharedRoads.2.ts …

const CC = (process.env.COUNTRY ?? process.argv[2] ?? "").toUpperCase();
if (!/^[A-Z]{2}$/.test(CC)) {
  console.error("وش الدولة؟  COUNTRY=SA node scripts/tiles.mjs");
  console.log("STATUS=FAILED");
  process.exit(1);
}
const DIR = `data/${CC.toLowerCase()}`;
const OUT = `tiles/${CC.toLowerCase()}`;

/** حجم المربّع بالدرجات (١ ≈ ١١١ كم). */
const TILE_DEG = 1;
/** هالة الحد: ≈ ٩ كم، أوسع من دائرة بحث الخادم (٥ كم). */
const HALO_DEG = 0.08;
/** نسخة شكل الملف — الخادم يرفض ما لا يعرفه. */
const VERSION = 1;

/** اسم الطبقة عند الخادم ← [الملف، الثابت، كم رقمًا في الصف]. */
const LAYERS = {
  travelRoads: ["travelRoads", "TRAVEL_ROADS", 2],
  curves: ["sharpCurves", "SHARP_CURVES", 2],
  junctions: ["fastJunctions", "FAST_JUNCTIONS", 2],
  bumps: ["speedBumps", "SPEED_BUMPS", 2],
  schools: ["schools", "SCHOOLS", 2],
  camels: ["camelCrossings", "CAMEL_CROSSINGS", 2],
  wadis: ["wadiCrossings", "WADI_CROSSINGS", 2],
  rails: ["levelCrossings", "LEVEL_CROSSINGS", 2],
  limits: ["speedLimits", "SPEED_LIMITS", 3],
  slopes: ["steepSlopes", "STEEP_SLOPES", 2],
  cameras: ["roadExtras", "SPEED_CAMERAS", 3],
  crossings: ["roadExtras", "FAST_ROAD_CROSSINGS", 2],
  passes: ["roadExtras", "MOUNTAIN_PASSES", 2],
  unpaved: ["roadExtras", "UNPAVED_ROADS", 2],
  restAreas: ["roadExtras", "REST_AREAS", 2],
  noSignal: ["roadExtras", "NO_SIGNAL_ROADS", 2],
  darkRoads: ["roadExtras", "DARK_ROADS", 2],
  fuel: ["roadExtras", "FUEL_STATIONS", 2],
  // 🛣️↔️ الطرق المشتركة — تدخل المربّع بس لو الدولة نجحت في فحص الدقة (أسفل)
  shared: ["sharedRoads", "SHARED_ROADS", 4],
};

/**
 * 📊 دقة خريطة الطرق المشتركة لهذه الدولة (من roads.mjs → sharedQuality.json).
 * دولة ما نجحت (أقل من ٩٩٪ أو العيّنة صغيرة) = ما نرسل طرقها أصلًا، والخادم ساكت.
 */
const sharedScore = sharedScoreOf(
  existsSync(`${DIR}/sharedQuality.json`) ? (() => { try { return JSON.parse(readFileSync(`${DIR}/sharedQuality.json`, "utf8")); } catch { return null; } })() : null,
);

/** خلايا لها حجمها الخاص: الصف يغطي مربّعًا كاملًا حوله. */
const CELLS = {
  history: ["weatherHistory", "WEATHER_HISTORY", "WEATHER_CELL_DEG", 0.5],
  extras: ["weatherExtras", "WEATHER_EXTRAS", "WEATHER_CELL_DEG", 0.5],
  dust: ["dustHistory", "DUST_HISTORY", "DUST_CELL_DEG", 1],
  dustLevels: ["dustLevels", "DUST_LEVEL_HOURS", "DUST_CELL_DEG", 1],
};

const text = (name) => (existsSync(`${DIR}/${name}.ts`) ? readFileSync(`${DIR}/${name}.ts`, "utf8") : null);

/** يقرأ مصفوفة أرقام من ملف مُولَّد، بلا تنفيذ أي كود منه. */
function rows(file, name, width) {
  const out = [];
  // 📚 الملف الكبير مقسوم أجزاء (lib/parts.mjs) — نقرا الأول ثم الباقي بالترتيب
  for (const f of partFiles(DIR, file)) {
    const t = existsSync(f) ? readFileSync(f, "utf8") : null;
    const body = t?.match(new RegExp(`export const ${name}[^=]*=\\s*\\[([\\s\\S]*?)\\n\\];`))?.[1];
    if (!body) continue;
    for (const m of body.matchAll(/\[([^\]]*)\]/g)) {
      const nums = m[1].split(",").map((s) => Number(s.trim())).filter((n) => Number.isFinite(n));
      if (nums.length >= width) out.push(nums.slice(0, width));
    }
  }
  return out;
}

const num = (file, name, fallback) => {
  const t = text(file);
  const v = t && Number(t.match(new RegExp(`export const ${name} = ([\\d.]+)`))?.[1]);
  return Number.isFinite(v) && v ? v : fallback;
};

const tileKey = (la, lo) => `${Math.floor(la / TILE_DEG) * TILE_DEG}_${Math.floor(lo / TILE_DEG) * TILE_DEG}`;

/** كل المربّعات اللي تلمسها نقطة بهالة نصف قطرها r درجة. */
function keysAround(la, lo, r) {
  const keys = new Set();
  for (const dla of [-r, 0, r]) for (const dlo of [-r, 0, r]) keys.add(tileKey(la + dla, lo + dlo));
  return keys;
}

/**
 * 🧹 ترقيق لوحات السرعة: في أوروبا الدولة الواحدة فيها ملايين اللوحة، والمربّع
 * ينتفخ. يكفي السائق لوحة واحدة كل بضع مئات من الأمتار — ونحتفظ بالأقل
 * (الأأمن) في كل خانة.
 */
function thinLimits(rows, deg) {
  const best = new Map();
  for (const r of rows) {
    const k = `${Math.round(r[0] / deg)},${Math.round(r[1] / deg)}`;
    const had = best.get(k);
    if (!had || r[2] < had[2]) best.set(k, r);
  }
  return [...best.values()];
}
/** أول ترقيق ≈ ٣٣٠ م · ولو المربّع لا زال ثقيلًا: ≈ ١٫١ كم. */
const LIMIT_DEG = 0.003;
const LIMIT_DEG_WIDE = 0.01;
/** فوق هذا الحجم نرقّق أكثر — المربّع يُقرأ على جوال بالطريق. */
const BIG_TILE_BYTES = 900_000;

const tiles = new Map(); // key → { layer → rows[] }
const add = (key, layer, row) => {
  let t = tiles.get(key);
  if (!t) tiles.set(key, (t = {}));
  (t[layer] ??= []).push(row);
};

let points = 0;
for (const [layer, [file, name, width]] of Object.entries(LAYERS)) {
  if (layer === "shared" && !sharedScore) continue;
  for (const row of rows(file, name, width)) {
    points++;
    for (const k of keysAround(row[0], row[1], HALO_DEG)) add(k, layer, row);
  }
}
// 🔢➖ خطوط لوحات السرعة (roads.mjs → speedLines.json): كل قطعة ≤ ٢ كم، فتروح
//    للمربّع حسب أول نقطة فيها + الهالة (≈ ٩ كم) — والقطعة كلها داخل الهالة.
{
  const f = `${DIR}/speedLines.json`;
  const list = existsSync(f) ? (() => { try { return JSON.parse(readFileSync(f, "utf8")).rows; } catch { return null; } })() : null;
  for (const row of Array.isArray(list) ? list : []) {
    if (!decode(row).length || !(row[0] === 0 || (row[0] >= 5 && row[0] <= 200))) continue; // 0 = بلا رقم
    points++;
    for (const k of keysAround(row[1] / 1e5, row[2] / 1e5, HALO_DEG)) add(k, "limitLines", row);
  }
}
for (const [layer, [file, name, degName, degDefault]] of Object.entries(CELLS)) {
  const deg = num(file, degName, degDefault);
  for (const row of rows(file, name, 3)) {
    points++;
    // نصف الخلية + الهالة: الصف يلزم كل مربّع تغطيه الخلية.
    for (const k of keysAround(row[0], row[1], deg / 2 + HALO_DEG)) add(k, layer, row);
  }
}

// 🚪 شوارع الأحياء «رايح جاي» (roads.mjs → doorStreets.ts) — ملفات صغيرة لحالها في
//    tiles/doors/<cc>/، الخادم يجيبها بس لما سيارة توقف بعد مشوار (مو مع كل سؤال).
//    country.json دايم ينكتب: الخادم يعرف منه إن الدولة مطفأة بلا ما يدوّر.
{
  const q = existsSync(`${DIR}/doorQuality.json`) ? (() => { try { return JSON.parse(readFileSync(`${DIR}/doorQuality.json`, "utf8")); } catch { return null; } })() : null;
  const doorScore = doorScoreOf(q);
  const doorsOut = `tiles/doors/${CC.toLowerCase()}`;
  rmSync(doorsOut, { recursive: true, force: true });
  mkdirSync(doorsOut, { recursive: true });
  const perDeg = num("doorStreets", "DOOR_CELLS_PER_DEG", DOOR_CELLS_PER_DEG);
  const doorTiles = doorScore && perDeg === DOOR_CELLS_PER_DEG ? splitByTile(rows("doorStreets", "DOOR_CELLS", 3)) : new Map();
  const madeAt = new Date().toISOString();
  writeFileSync(`${doorsOut}/country.json`, JSON.stringify({ v: VERSION, cc: CC, n: DOOR_CELLS_PER_DEG, score: doorScore, enabled: doorScore > 0 && doorTiles.size > 0, made: madeAt }));
  for (const [key, list] of doorTiles) {
    const [la, lo] = key.split("_").map(Number);
    writeFileSync(`${doorsOut}/${key}.json`, JSON.stringify({ v: VERSION, cc: CC, lat: la, lon: lo, n: DOOR_CELLS_PER_DEG, score: doorScore, rows: list }));
  }
  console.error(`🚪 ${CC}: ${doorScore ? `${doorTiles.size} مربّع شوارع أحياء` : "مطفأة (دقة الخريطة أقل من ٨٥٪ أو ما انمسحت بعد)"}`);
}

if (!tiles.size) {
  console.error(`⚠️ ${CC}: ما فيه بيانات بعد — ينتظر مسح الخرائط`);
  console.log("STATUS=DONE");
  process.exit(0);
}

// نبدأ من صفحة بيضاء: مربّعات قديمة لدولة أُعيد مسحها ما تبقى معلّقة.
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const made = new Date().toISOString();
let bytes = 0;
let thinned = 0;
let linesDropped = 0;
let plainDropped = 0;
for (const [key, layers] of tiles) {
  const [la, lo] = key.split("_").map(Number);
  if (layers.limits) layers.limits = thinLimits(layers.limits, LIMIT_DEG);
  const limitsBackup = layers.limits;
  let body = JSON.stringify({
    v: VERSION,
    cc: CC,
    lat: la,
    lon: lo,
    deg: TILE_DEG,
    made,
    historyCellDeg: num("weatherHistory", "WEATHER_CELL_DEG", 0.5),
    dustCellDeg: num("dustHistory", "DUST_CELL_DEG", 1),
    ...(sharedScore ? { sharedScore } : {}),
    ...layers,
  });
  const rebuild = () => JSON.stringify({
    v: VERSION, cc: CC, lat: la, lon: lo, deg: TILE_DEG, made,
    historyCellDeg: num("weatherHistory", "WEATHER_CELL_DEG", 0.5),
    dustCellDeg: num("dustHistory", "DUST_CELL_DEG", 1),
    ...(sharedScore ? { sharedScore } : {}),
    ...layers,
  });
  if (body.length > BIG_TILE_BYTES && layers.limits) {
    thinned++;
    layers.limits = thinLimits(layers.limits, LIMIT_DEG_WIDE);
    body = rebuild();
  }
  // 🔢➖ لا زال ثقيل؟ أول شي نشيل الطرق اللي بلا رقم.
  if (body.length > BIG_TILE_BYTES && layers.limitLines?.some((r) => !r[0])) {
    layers.limitLines = layers.limitLines.filter((r) => r[0]);
    if (!layers.limitLines.length) delete layers.limitLines;
    plainDropped++;
    body = rebuild();
  }
  // لا زال ثقيل وعنده خطوط؟ الخطوط أدق من النقاط، فنشيل النقاط (الخادم يقرا الخطوط).
  if (body.length > BIG_TILE_BYTES && layers.limitLines && layers.limits) {
    delete layers.limits;
    body = rebuild();
  }
  // وآخر حل: نشيل الخطوط ونرجع للنقاط المرقّقة — أخف شي.
  if (body.length > BIG_TILE_BYTES && layers.limitLines) {
    delete layers.limitLines;
    linesDropped++;
    if (!layers.limits && limitsBackup) layers.limits = thinLimits(limitsBackup, LIMIT_DEG_WIDE);
    body = rebuild();
  }
  bytes += body.length;
  writeFileSync(`${OUT}/${key}.json`, body);
}

const biggest = readdirSync(OUT)
  .map((f) => readFileSync(`${OUT}/${f}`).length)
  .sort((a, b) => b - a)[0];
console.error(
  `✅ ${CC}: ${tiles.size} مربّع · ${points.toLocaleString("en")} نقطة · ` +
  `${(bytes / 1e6).toFixed(1)} ميجا · أكبر مربّع ${(biggest / 1024).toFixed(0)} كيلو` +
  (thinned ? ` · ${thinned} مربّع رُقّقت لوحاته أكثر` : "") +
  (plainDropped ? ` · ${plainDropped} مربّع بلا طرق «بلا رقم» (ثقيل)` : "") +
  (linesDropped ? ` · ${linesDropped} مربّع بلا خطوط سرعة (ثقيل)` : ""),
);
console.log("STATUS=DONE");
