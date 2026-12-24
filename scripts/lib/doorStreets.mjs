// 🚪 شوارع الأحياء «رايح جاي» — لتنبيه فتح الباب (قرار عامر ١٤ ديسمبر ٢٠٢٦).
//
// 👶 القصة: الراكب ينزل ويفتح الباب، وتجي سيارة من الجهة الثانية في نفس
// الشارع. الجوال ما يشوف السيارات، بس يعرف «وقفنا الحين». فنحتاج نعرف: هل
// مكان الوقفة **شارع حي رايح جاي**؟ هذا الملف يجهّز الجواب من الخريطة المفتوحة:
//
//   🧱 نقسم الأرض خلايا صغيرة (٠٫٠٠١ درجة ≈ ١١٠ م).
//   ✅ الخلية «صالحة» بس لو فيها شارع حي (residential / living_street) باتجاهين
//      طوله ≥ ٤٠ م، و**ما فيه** حولها (٣٠ م) أي:
//        • شارع باتجاه واحد (oneway، دوّار…)
//        • طريق رئيسي (motorway … tertiary ووصلاتها) — هذي مو شوارع أحياء
//   ✋ أي شك = الخلية ما تطلع، والجوال ساكت.
//
// 📊 ودقة الخريطة لكل دولة (doorQuality.json):
//   score = من كل أطوال شوارع الأحياء، كم منها **مو** باتجاه واحد.
//   دولة فيها شوارع أحياء باتجاه واحد كثير (أوروبا مثلًا) = احتمال إن شارع
//   باتجاه واحد مرسوم بلا وسم أكبر، فنطفّيها. الخادم يشغّل التنبيه بس لو ≥ ٠٫٨٥.
//
// ⚠️ هذا فحص للخريطة مع نفسها، مو مع الواقع: شارع باتجاه واحد مرسوم بلا وسم
// oneway ما نقدر نكشفه — عشان كذا الشرط القُطري ٨٥٪ (عامر اختاره ١٤ ديسمبر:
// الإشعار صامت ومرة في الشهر، ونصيحة الباب تفيد حتى لو غلطت الخريطة).
//
// Data © OpenStreetMap contributors, ODbL.

import { onewayOf } from "./sharedRoads.mjs";

/** خلايا في الدرجة الواحدة: ١٠٠٠ = ٠٫٠٠١° ≈ ١١٠ م. */
export const DOOR_CELLS_PER_DEG = 1000;
/** شوارع الأحياء. */
export const STREET_CLASSES = new Set(["residential", "living_street"]);
/** الطرق الرئيسية ووصلاتها — قربها = مو شارع حي. */
export const MAIN_CLASSES = new Set([
  "motorway", "trunk", "primary", "secondary", "tertiary",
  "motorway_link", "trunk_link", "primary_link", "secondary_link", "tertiary_link",
]);
/** تصنيفات دخلت الفلتر عشان هذا الملف فقط — roads.mjs يتجاهلها في باقي الطبقات. */
export const DOOR_ONLY_CLASSES = new Set([
  "residential", "living_street",
  "motorway_link", "trunk_link", "primary_link", "secondary_link", "tertiary_link",
]);

export const BUFFER_M = 30; // هالة الشك حول الطريق الرئيسي / الشارع باتجاه واحد
export const STEP_M = 10; // نقطة فحص كل ١٠ م على الخط
export const MIN_STREET_M = 40; // أقل طول شارع حي باتجاهين في الخلية
export const MIN_STREET_KM = 200; // أقل من كذا = العيّنة صغيرة، ما نحكم على الدولة
export const ENABLE_SCORE = 0.85; // خاص بالباب — الطريق المشترك يبقى ٩٩٪

const M_PER_DEG = 111_320;
const LAT_OFF = 90_000;
const LON_OFF = 200_000;
const LON_SPAN = 400_000;

/** رقم الخلية (عدد صحيح واحد) ← سريع في Map / Set. */
export const cellKey = (latIdx, lonIdx) => (latIdx + LAT_OFF) * LON_SPAN + (lonIdx + LON_OFF);
export const cellOf = (lat, lon) => [Math.floor(lat * DOOR_CELLS_PER_DEG), Math.floor(lon * DOOR_CELLS_PER_DEG)];
const keyAt = (lat, lon) => {
  const [a, b] = cellOf(lat, lon);
  return cellKey(a, b);
};
export const decodeKey = (k) => [Math.floor(k / LON_SPAN) - LAT_OFF, (k % LON_SPAN) - LON_OFF];

// 🧺 سلّة كبيرة: Map / Set في جافاسكربت تشيل ١٦٫٧ مليون عنصر بس (2^24)، والدول
// الكبيرة (أمريكا، الهند، الصين) تعدّي هذا ← «RangeError: … maximum size exceeded»
// والروبوت يطيح ٣ مرات (١٦ ديسمبر ٢٠٢٦). فنقسم الخلايا على ٦٤ سلّة صغيرة حسب رقمها.
/** عدد السلال — ٦٤ × ١٦٫٧ مليون ≈ مليار خلية. */
export const DOOR_SHARDS = 64;
const shardOf = (k) => ((k % DOOR_SHARDS) + DOOR_SHARDS) % DOOR_SHARDS;

/** نفس Map (get / set / has / size / for…of) لكن بلا سقف ١٦٫٧ مليون. */
export class BigMap {
  constructor() { this.parts = Array.from({ length: DOOR_SHARDS }, () => new Map()); }
  get(k) { return this.parts[shardOf(k)].get(k); }
  set(k, v) { this.parts[shardOf(k)].set(k, v); return this; }
  has(k) { return this.parts[shardOf(k)].has(k); }
  get size() { return this.parts.reduce((n, p) => n + p.size, 0); }
  *[Symbol.iterator]() { for (const p of this.parts) yield* p; }
}

/** نفس Set (add / has / size / for…of) لكن بلا سقف ١٦٫٧ مليون. */
export class BigSet {
  constructor() { this.parts = Array.from({ length: DOOR_SHARDS }, () => new Set()); }
  add(k) { this.parts[shardOf(k)].add(k); return this; }
  has(k) { return this.parts[shardOf(k)].has(k); }
  get size() { return this.parts.reduce((n, p) => n + p.size, 0); }
  *[Symbol.iterator]() { for (const p of this.parts) yield* p; }
}

export function createDoorCells() {
  return { street: new BigMap(), bad: new BigSet(), streetM: 0, onewayM: 0 };
}

const segLen = (a, b) => {
  const kx = M_PER_DEG * Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180);
  return Math.hypot((b.lat - a.lat) * M_PER_DEG, (b.lon - a.lon) * kx);
};

/** يمشي على الخط كل STEP_M ويعطي كل نقطة وطول القطعة اللي تمثّلها. */
function walk(geometry, visit) {
  let total = 0;
  for (let i = 1; i < geometry.length; i++) {
    const a = geometry[i - 1], b = geometry[i];
    if (![a.lat, a.lon, b.lat, b.lon].every(Number.isFinite)) continue;
    const len = segLen(a, b);
    if (!(len > 0)) continue;
    total += len;
    const n = Math.max(1, Math.ceil(len / STEP_M));
    for (let j = 0; j <= n; j++) {
      const t = j / n;
      visit(a.lat + (b.lat - a.lat) * t, a.lon + (b.lon - a.lon) * t, j === 0 ? 0 : len / n);
    }
  }
  return total;
}

/** يعلّم الخلايا اللي حول النقطة (مربّع ±BUFFER_M) «فيها شك». */
function markBad(bad, lat, lon) {
  const dLat = BUFFER_M / M_PER_DEG;
  const dLon = BUFFER_M / (M_PER_DEG * Math.max(0.01, Math.cos((lat * Math.PI) / 180)));
  // الخلية (١١٠ م) أكبر من المربّع (٦٠ م): الزوايا الأربع تكفي تغطيه كله.
  for (const sa of [-1, 1]) for (const so of [-1, 1]) bad.add(keyAt(lat + sa * dLat, lon + so * dLon));
}

/**
 * طريق واحد من الخريطة. tags = وسومه، geometry = [{lat, lon}, …].
 * طرق ما تهمنا (ممرات، طرق ترابية…) تُتجاهل.
 */
export function addDoorWay(acc, tags, geometry) {
  if (!acc || !tags || !geometry || geometry.length < 2) return;
  const hw = tags.highway;
  if (tags.area === "yes") return;
  if (MAIN_CLASSES.has(hw)) {
    walk(geometry, (lat, lon) => markBad(acc.bad, lat, lon));
    return;
  }
  if (!STREET_CLASSES.has(hw)) return;
  if (onewayOf(tags) !== 0) {
    acc.onewayM += walk(geometry, (lat, lon) => markBad(acc.bad, lat, lon));
    return;
  }
  acc.streetM += walk(geometry, (lat, lon, w) => {
    if (!w) return;
    const k = keyAt(lat, lon);
    acc.street.set(k, (acc.street.get(k) ?? 0) + w);
  });
}

/** أرقام دقة الدولة. */
export function doorQuality(acc) {
  const totalM = acc.streetM + acc.onewayM;
  const score = totalM > 0 ? Math.round((1 - acc.onewayM / totalM) * 10_000) / 10_000 : 0;
  const enough = totalM >= MIN_STREET_KM * 1000;
  return {
    score,
    enough,
    enabled: enough && score >= ENABLE_SCORE,
    streetKm: Math.round(totalM / 1000),
    onewayKm: Math.round(acc.onewayM / 1000),
  };
}

/** الخلايا الصالحة، صفوف مضغوطة [latIdx, lonIdxStart, count] مرتّبة. */
export function doorRows(acc) {
  const good = [];
  for (const [k, m] of acc.street) if (m >= MIN_STREET_M && !acc.bad.has(k)) good.push(k);
  good.sort((a, b) => a - b);
  const rows = [];
  for (const k of good) {
    const [la, lo] = decodeKey(k);
    const last = rows[rows.length - 1];
    if (last && last[0] === la && last[1] + last[2] === lo) last[2]++;
    else rows.push([la, lo, 1]);
  }
  return rows;
}

/** دمج مرتّب لأجزاء Float64Array عبر كومة ثنائية صغيرة (≤ 64 عنصرًا). */
function forEachMergedKey(shards, visit) {
  const k = shards.length;
  if (k === 0) return;
  const pos = new Int32Array(k);
  const heap = [];
  const less = (a, b) => shards[a][pos[a]] < shards[b][pos[b]];
  const siftUp = (i) => {
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!less(heap[i], heap[p])) break;
      const t = heap[i]; heap[i] = heap[p]; heap[p] = t;
      i = p;
    }
  };
  const siftDown = (i) => {
    const n = heap.length;
    while (true) {
      let m = i, l = (i << 1) + 1, r = l + 1;
      if (l < n && less(heap[l], heap[m])) m = l;
      if (r < n && less(heap[r], heap[m])) m = r;
      if (m === i) break;
      const t = heap[i]; heap[i] = heap[m]; heap[m] = t;
      i = m;
    }
  };
  for (let s = 0; s < k; s++) {
    heap.push(s);
    siftUp(heap.length - 1);
  }
  while (heap.length > 0) {
    const s = heap[0];
    const arr = shards[s];
    visit(arr[pos[s]++]);
    if (pos[s] < arr.length) siftDown(0);
    else if (heap.length > 1) { heap[0] = heap.pop(); siftDown(0); }
    else heap.pop();
  }
}

/**
 * نفس ناتج doorRows لكن يفرّغ acc.street وacc.bad سلّةً سلّة إلى Float64Array
 * مضغوط ومرتّب (8 بايت لكل خلية صالحة)، ثم يبث الصفوف المضغوطة بدون حجز
 * مصفوفة good أو مصفوفة rows كاملة في الذاكرة.
 */
export function drainDoorRows(acc) {
  const streetParts = Array.isArray(acc.street?.parts) ? acc.street.parts : (acc.street ? [acc.street] : []);
  const badParts = Array.isArray(acc.bad?.parts) ? acc.bad.parts : (acc.bad ? [acc.bad] : []);
  const sameShards = Array.isArray(acc.street?.parts) && Array.isArray(acc.bad?.parts) && streetParts.length === badParts.length;
  const shards = [];
  for (let s = 0; s < streetParts.length; s++) {
    const sm = streetParts[s];
    const bs = sameShards ? badParts[s] : acc.bad;
    let n = 0;
    for (const [k, m] of sm) if (m >= MIN_STREET_M && !(bs && bs.has(k))) n++;
    if (n > 0) {
      const arr = new Float64Array(n);
      let i = 0;
      for (const [k, m] of sm) if (m >= MIN_STREET_M && !(bs && bs.has(k))) arr[i++] = k;
      arr.sort();
      shards.push(arr);
    }
    sm.clear();
    if (sameShards && bs) bs.clear();
  }
  if (!sameShards && acc.bad) {
    if (Array.isArray(acc.bad.parts)) for (const p of acc.bad.parts) p.clear();
    else acc.bad.clear();
  }
  const eachRow = (visit) => {
    let has = false, lastLa = 0, lastLo = 0, lastN = 0;
    forEachMergedKey(shards, (key) => {
      const [la, lo] = decodeKey(key);
      if (has && la === lastLa && lastLo + lastN === lo) lastN++;
      else {
        if (has) visit(lastLa, lastLo, lastN);
        has = true; lastLa = la; lastLo = lo; lastN = 1;
      }
    });
    if (has) visit(lastLa, lastLo, lastN);
  };
  let rowCount = 0;
  eachRow(() => { rowCount++; });
  return { rowCount, eachRow };
}

/** دقة الدولة من doorQuality.json — ٠ = مطفأة (أقل من ٨٥٪، أو عيّنة صغيرة، أو ملف خربان). */
export function doorScoreOf(q) {
  if (!q || q.enabled !== true || q.enough !== true) return 0;
  const s = Number(q.score);
  return Number.isFinite(s) && s >= ENABLE_SCORE && s <= 1 ? s : 0;
}

/**
 * الصفوف ← ملف لكل مربّع درجة × درجة (نفس مفتاح المربّعات). صف يقطع حدّ
 * المربّع ينقسم. يرجّع Map: "lat_lon" ← صفوف.
 */
export function splitByTile(rows) {
  const out = new Map();
  for (const [la, lo, n] of rows) {
    const tLat = Math.floor(la / DOOR_CELLS_PER_DEG);
    let start = lo;
    let left = n;
    while (left > 0) {
      const tLon = Math.floor(start / DOOR_CELLS_PER_DEG);
      const room = (tLon + 1) * DOOR_CELLS_PER_DEG - start;
      const take = Math.min(left, room);
      const key = `${tLat}_${tLon}`;
      if (!out.has(key)) out.set(key, []);
      out.get(key).push([la, start, take]);
      start += take;
      left -= take;
    }
  }
  return out;
}
