#!/usr/bin/env node
// 📸 روبوت فحص لوحات السرعة — يقارن لوحات السرعة اللي قرأها ذكاء Mapillary
//    من صور الشوارع، مع حدود السرعة اللي عندنا من OpenStreetMap (data/*/speedLimits.ts).
//
// 🎯 الناتج: قائمة «مشكوك فيها» بس — mapillary/<cc>.json
//    ما يغيّر أي شي يشوفه السائق. القائمة للمراجعة وتصحيح OpenStreetMap يدويًا.
//
// ⚖️ شروط Mapillary (https://mapillary.com/legal):
//    🚫 ممنوع استخدامها في الإرشاد أو التنبيه اللحظي للسائق ← لذلك ما تدخل التطبيق.
//    ✅ مسموح لتحسين البيانات، ومسموح للمساهمة في OpenStreetMap.
//    🏷️ لازم شعار Mapillary ورابطها مع البيانات ← mapillary/README.md
//
// 🔑 يحتاج سر MAPILLARY_TOKEN في GitHub. بدونه يتخطى بهدوء (أخضر).
//    المفتاح يروح في الترويسة فقط، ولا يُطبع أبدًا.
//
//   node scripts/mapillary.mjs            ← دفعة اليوم
//   MLY_BUDGET=500 node scripts/mapillary.mjs

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

// ── 1. الوحدات: كل دولة تقرأ لوحاتها بوحدتها ──────────────────────────────
// 🇺🇸🇬🇧 لوحات هذي الدول بالميل. الرقم «50» على اللوحة = 50 ميل.
export const MPH = new Set(["US", "PR", "VI", "GU", "AS", "MP", "GB", "GG", "JE", "IM", "SH", "VG", "BS", "BZ"]);
// 🤔 دول وحدتها مختلطة أو غير مؤكدة ← نفحصها بس ما نشكّ في شي (أسلم من إنذار كاذب).
export const UNSURE = new Set(["LR", "MM", "WS"]);
export const unitOf = (cc) => (UNSURE.has(cc) ? null : MPH.has(cc) ? "mph" : "kmh");

// لوحة «الحد الأقصى» فقط — لا ليلية ولا للشاحنات ولا نهاية حد.
const SIGN = /^regulatory--maximum-speed-limit-(?:led-)?(\d{1,3})--g\d+$/;
export function signKmh(value, cc) {
  const m = SIGN.exec(String(value ?? ""));
  const unit = unitOf(cc);
  if (!m || !unit) return null;
  const n = Number(m[1]);
  if (n < 5 || n > (unit === "mph" ? 90 : 150) || n % 5 !== 0) return null;
  return unit === "mph" ? Math.round(n * 1.609) : n;
}

// ── 2. نقاطنا (OSM) ─────────────────────────────────────────────────────────
export function parseLimits(text) {
  const out = [];
  const re = /^\s*\[(-?\d+(?:\.\d+)?), (-?\d+(?:\.\d+)?), (\d+)\],?$/gm;
  let m;
  while ((m = re.exec(text))) out.push([Number(m[1]), Number(m[2]), Number(m[3])]);
  return out;
}

// 🧩 مربعات 0.1° (حد Mapillary: مساحة البحث أصغر من 0.01 درجة²)
export const CELL = 0.1;
// (نقرّب أول عشان 151.2 / 0.1 ما تطلع 1511.999… بسبب كسور الحاسب)
const tenth = (v) => Math.floor(Math.round(v * 1e6) / 1e5);
export const cellKey = (lat, lon) => `${tenth(lat)}:${tenth(lon)}`;
export function cellsOf(points) {
  return [...new Set(points.map(([a, b]) => cellKey(a, b)))].sort();
}
export function cellBbox(key) {
  const [y, x] = key.split(":").map(Number);
  const e = 1e-6; // شعرة أصغر من 0.1 عشان المساحة تكون «أصغر من» 0.01
  return [round6(x * CELL), round6(y * CELL), round6((x + 1) * CELL - e), round6((y + 1) * CELL - e)];
}
export function splitBbox([w, s, e, n]) {
  const mx = round6((w + e) / 2), my = round6((s + n) / 2);
  return [[w, s, mx, my], [mx, s, e, my], [w, my, mx, n], [mx, my, e, n]];
}
const round6 = (v) => Math.round(v * 1e6) / 1e6;

// 📍 فهرس سريع للنقاط القريبة
const R = 6_371_000;
const rad = (d) => (d * Math.PI) / 180;
export const meters = (a, b) =>
  R * Math.hypot(rad(b[0] - a[0]), rad(b[1] - a[1]) * Math.cos(rad((a[0] + b[0]) / 2)));
const G = 0.005;
export function makeIndex(points) {
  const grid = new Map();
  for (const p of points) {
    const k = `${Math.floor(p[0] / G)}:${Math.floor(p[1] / G)}`;
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(p);
  }
  return {
    near(lat, lon, maxM) {
      const gy = Math.floor(lat / G), gx = Math.floor(lon / G);
      const r = Math.ceil(maxM / (G * 111_000 * Math.max(0.2, Math.cos(rad(lat)))));
      const hits = [];
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++)
          for (const p of grid.get(`${gy + dy}:${gx + dx}`) ?? []) {
            const d = meters([lat, lon], p);
            if (d <= maxM) hits.push([p, d]);
          }
      return hits.sort((a, b) => a[1] - b[1]);
    },
  };
}

// ── 3. المقارنة: متى نقول «مشكوك»؟ ─────────────────────────────────────────
// نقاطنا كل ~300 م على الطريق، فاللوحة تبعد عن أقرب نقطة لين ~150 م.
export const RULES = {
  NEAR_M: 150,       // أقرب نقطة OSM لازم تكون ضمن هالمسافة
  CLEAR_M: 250,      // كل نقاط OSM حولها لازم تتفق على رقم واحد (ما فيه تقاطع بحدود مختلفة)
  MIN_SIGNS: 2,      // لوحتين على الأقل بنفس الرقم
  TOLERANCE: 2,      // فرق التقريب بين ميل وكم
  FRESH_YEARS: 5,    // لوحة ما شافوها من ٥ سنين ما نعتمد عليها
};
export function findSuspects(detections, index, cc, cell, now = Date.now()) {
  const groups = new Map(); // نقطة OSM ← { osm, signs: Map(رقم ← { count, last }) }
  const oldest = now - RULES.FRESH_YEARS * 365.25 * 86_400_000;
  for (const d of detections) {
    const kmh = signKmh(d.value, cc);
    if (!kmh) continue;
    const last = Date.parse(d.lastSeen ?? "");
    if (!Number.isFinite(last) || last < oldest) continue;
    const near = index.near(d.lat, d.lon, RULES.CLEAR_M);
    if (!near.length || near[0][1] > RULES.NEAR_M) continue;
    if (new Set(near.map(([p]) => p[2])).size !== 1) continue; // تقاطع أو طريق جانبي بحد مختلف
    const p = near[0][0];
    const k = `${p[0]},${p[1]}`;
    if (!groups.has(k)) groups.set(k, { p, signs: new Map() });
    const g = groups.get(k).signs;
    const s = g.get(kmh) ?? { count: 0, last: 0 };
    s.count++;
    s.last = Math.max(s.last, last);
    g.set(kmh, s);
  }
  const out = [];
  for (const { p, signs } of groups.values()) {
    const osm = p[2];
    // لو فيه لوحة تتفق مع OSM جنبها ← ما نشك (يمكن لوحة طريق ثاني)
    if ([...signs.keys()].some((v) => Math.abs(v - osm) <= RULES.TOLERANCE)) continue;
    const best = [...signs.entries()].sort((a, b) => b[1].count - a[1].count || b[1].last - a[1].last)[0];
    if (!best || best[1].count < RULES.MIN_SIGNS) continue;
    if (signs.size > 1 && [...signs.values()].filter((s) => s.count >= RULES.MIN_SIGNS).length > 1) continue; // لوحات متضاربة
    out.push([p[0], p[1], osm, best[0], best[1].count, new Date(best[1].last).toISOString().slice(0, 10), cell]);
  }
  return out.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

// ── 4. الدفعة اليومية: نمشي الدول بترتيب الخطة، ونكمل من وين وقفنا ─────────
export function nextCountry(order, cc) {
  const i = order.indexOf(cc);
  return order[(i + 1) % order.length];
}

// ── 5. Mapillary ─────────────────────────────────────────────────────────────
const API = "https://graph.mapillary.com/map_features";
const LIMIT = 5000;
async function ask(bbox, token, depth = 0) {
  const q = new URLSearchParams({
    fields: "object_value,geometry,last_seen_at",
    object_values: "regulatory--maximum-speed-limit-*",
    bbox: bbox.join(","),
    limit: String(LIMIT),
  });
  let tries = 0;
  for (;;) {
    const res = await fetch(`${API}?${q}`, { headers: { Authorization: `OAuth ${token}` } });
    if (res.status === 401 || res.status === 403) {
      const err = new Error(`🔑 Mapillary رفض المفتاح (${res.status}) — تأكد من سر MAPILLARY_TOKEN`);
      err.fatal = true;
      throw err;
    }
    if ((res.status === 429 || res.status >= 500) && tries < 4) {
      tries++;
      await new Promise((r) => setTimeout(r, 2000 * 2 ** tries));
      continue;
    }
    if (!res.ok) throw new Error(`Mapillary ${res.status}`);
    const body = await res.json();
    const rows = (body.data ?? []).map((f) => ({
      value: f.object_value,
      lat: f.geometry?.coordinates?.[1],
      lon: f.geometry?.coordinates?.[0],
      lastSeen: f.last_seen_at,
    })).filter((d) => typeof d.lat === "number" && typeof d.lon === "number");
    // 📦 لو الصندوق امتلأ ← نقسمه أربعة (مدن كثيفة)
    if (rows.length >= LIMIT && depth < 3) {
      const parts = [];
      let calls = 1;
      for (const b of splitBbox(bbox)) {
        const r = await ask(b, token, depth + 1);
        parts.push(...r.rows);
        calls += r.calls;
      }
      return { rows: parts, calls };
    }
    return { rows, calls: 1 };
  }
}

// ── 6. التشغيل ───────────────────────────────────────────────────────────────
async function main() {
  const token = (process.env.MAPILLARY_TOKEN ?? "").trim();
  if (!token) {
    console.log("⏭️ ما فيه سر MAPILLARY_TOKEN — تخطّينا الفحص اليوم (طبيعي لين يُضاف المفتاح).");
    return;
  }
  const budget = Number(process.env.MLY_BUDGET ?? 8000);
  const minutes = Number(process.env.MLY_MINUTES ?? 50);
  const stopAt = Date.now() + minutes * 60_000;
  const plan = JSON.parse(readFileSync("plan.json", "utf8"));
  const order = plan.rings.flat().filter((cc) => existsSync(`data/${cc.toLowerCase()}/speedLimits.ts`));
  mkdirSync("mapillary", { recursive: true });
  const STATE = "mapillary/state.json";
  const state = existsSync(STATE) ? JSON.parse(readFileSync(STATE, "utf8")) : { country: order[0], next: 0, rounds: 0, done: {} };
  if (!order.includes(state.country)) Object.assign(state, { country: order[0], next: 0 });

  let calls = 0, visited = 0;
  while (calls < budget && Date.now() < stopAt && visited <= order.length) {
    const cc = state.country;
    const file = `mapillary/${cc.toLowerCase()}.json`;
    const points = parseLimits(readFileSync(`data/${cc.toLowerCase()}/speedLimits.ts`, "utf8"));
    const cells = cellsOf(points);
    const index = makeIndex(points);
    const old = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { suspects: [] };
    const fresh = new Map(); // مربع ← مشكوكات جديدة
    let i = state.next;
    for (; i < cells.length && calls < budget && Date.now() < stopAt; i++) {
      const { rows, calls: c } = await ask(cellBbox(cells[i]), token);
      calls += c;
      fresh.set(cells[i], findSuspects(rows, index, cc, cells[i]));
    }
    const suspects = old.suspects.filter((s) => !fresh.has(s[6])).concat(...fresh.values())
      .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    writeFileSync(file, JSON.stringify({
      country: cc,
      unit: unitOf(cc) ?? "unsure",
      updated: new Date().toISOString().slice(0, 10),
      cells: cells.length,
      checked: i,
      columns: ["lat", "lon", "osm_kmh", "sign_kmh", "signs", "last_seen", "cell"],
      suspects,
    }) + "\n");
    console.log(`📸 ${cc}: ${i}/${cells.length} مربع · مشكوك ${suspects.length}`);
    if (i >= cells.length) {
      state.done[cc] = new Date().toISOString().slice(0, 10);
      state.country = nextCountry(order, cc);
      state.next = 0;
      if (state.country === order[0]) state.rounds++;
      visited++;
    } else state.next = i;
  }
  state.lastRun = new Date().toISOString();
  state.lastCalls = calls;
  writeFileSync(STATE, JSON.stringify(state, null, 1) + "\n");
  writeSummary(order);
  console.log(`✅ ${calls} طلب`);
}

function writeSummary(order) {
  const rows = [];
  let total = 0;
  for (const cc of order) {
    const f = `mapillary/${cc.toLowerCase()}.json`;
    if (!existsSync(f)) continue;
    const j = JSON.parse(readFileSync(f, "utf8"));
    total += j.suspects.length;
    rows.push(`| ${cc} | ${j.checked} / ${j.cells} | ${j.suspects.length} | ${j.updated} |`);
  }
  writeFileSync("mapillary/summary.md", `# 📊 ملخص الفحص

🔢 مشكوك فيها: **${total}**

| الدولة | المربعات المفحوصة | مشكوك | آخر فحص |
|---|---|---|---|
${rows.join("\n")}

[![Mapillary](logo.png)](https://www.mapillary.com) بيانات اللوحات من [Mapillary](https://www.mapillary.com).
`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => {
    console.error(e.fatal ? e.message : `❌ ${e.message}`);
    process.exit(1);
  });
}
