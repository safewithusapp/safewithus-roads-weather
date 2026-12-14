// 🧪 اختبارات روبوت فحص لوحات السرعة (بدون إنترنت وبدون مفتاح)
//   node --test scripts/mapillary.test.mjs

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import {
  MPH, UNSURE, unitOf, signKmh, parseLimits, cellKey, cellsOf, cellBbox, splitBbox,
  makeIndex, meters, findSuspects, nextCountry, RULES,
} from "./mapillary.mjs";

const NOW = Date.parse("2026-12-14T00:00:00Z");
const RECENT = "2026-06-01T00:00:00Z";

test("🌍 كل دول الخطة لها وحدة أو مصنّفة «غير مؤكدة»", () => {
  const plan = JSON.parse(readFileSync("plan.json", "utf8"));
  const all = plan.rings.flat();
  for (const cc of all) assert.ok(["kmh", "mph", null].includes(unitOf(cc)), cc);
  for (const cc of [...MPH, ...UNSURE]) assert.ok(all.includes(cc), `${cc} مو في الخطة`);
});

test("🇸🇦🇩🇪🇯🇵🇧🇷 دول الكيلو: الرقم كما هو", () => {
  for (const cc of ["SA", "AE", "DE", "FR", "JP", "BR", "IN", "AU", "CA", "IE", "ZA", "EG"]) {
    assert.equal(signKmh("regulatory--maximum-speed-limit-120--g1", cc), 120, cc);
    assert.equal(signKmh("regulatory--maximum-speed-limit-led-80--g2", cc), 80, cc);
  }
});

test("🇺🇸🇬🇧 دول الميل: 55 ميل = 88 كم، 70 ميل = 113 كم (نفس تحويل roads.mjs)", () => {
  for (const cc of ["US", "GB", "PR", "GU", "IM", "BS"]) {
    assert.equal(signKmh("regulatory--maximum-speed-limit-55--g2", cc), 88, cc);
    assert.equal(signKmh("regulatory--maximum-speed-limit-70--g3", cc), 113, cc);
  }
  assert.equal(signKmh("regulatory--maximum-speed-limit-120--g1", "US"), null, "120 ميل مستحيل");
});

test("🤔 دول الوحدة غير المؤكدة: ما نحسب شي", () => {
  for (const cc of UNSURE) assert.equal(signKmh("regulatory--maximum-speed-limit-50--g1", cc), null);
});

test("🚚🌙 لوحات الشاحنات والليل ونهاية الحد ما تنحسب", () => {
  for (const v of [
    "regulatory--truck-speed-limit-80--g1",
    "regulatory--night-speed-limit-50--g1",
    "regulatory--end-of-maximum-speed-limit-70--g1",
    "regulatory--minimum-speed-limit-60--g1",
    "regulatory--maximum-speed-limit-53--g1",
    "regulatory--stop--g1",
    "",
    undefined,
  ]) assert.equal(signKmh(v, "SA"), null, String(v));
});

test("📄 قراءة ملف speedLimits.ts", () => {
  const t = `export const SPEED_LIMITS = [\n  [16.5088, 42.9733, 20],\n  [-33.9, -70.65, 100],\n  [1, 2, 3],\n];\n`;
  assert.deepEqual(parseLimits(t), [[16.5088, 42.9733, 20], [-33.9, -70.65, 100], [1, 2, 3]]);
  if (existsSync("data/sa/speedLimits.ts")) {
    const n = Number(readFileSync("data/sa/speedLimits.ts", "utf8").match(/\/\/ (\d+) points/)[1]);
    assert.equal(parseLimits(readFileSync("data/sa/speedLimits.ts", "utf8")).length, n);
  }
});

test("🧩 المربعات: أصغر من 0.01 درجة² وتغطي النقطة (شمال/جنوب/شرق/غرب)", () => {
  for (const [lat, lon] of [[24.71, 46.67], [-33.87, 151.2], [40.71, -74.0], [-23.55, -46.63], [64.1, -21.9], [0.05, -0.05]]) {
    const [w, s, e, n] = cellBbox(cellKey(lat, lon));
    assert.ok((e - w) * (n - s) < 0.01);
    assert.ok(lon >= w && lon <= e && lat >= s && lat <= n, `${lat},${lon}`);
    const parts = splitBbox([w, s, e, n]);
    assert.equal(parts.length, 4);
    for (const [a, b, c, d] of parts) assert.ok(c > a && d > b);
  }
  assert.deepEqual(cellsOf([[24.71, 46.67, 120], [24.72, 46.68, 120], [21.4, 39.8, 80]]), ["214:398", "247:466"]);
});

// طريق مستقيم شرق-غرب، نقطة كل ~300 م
const road = (lat, lon0, kmh, n = 20) => Array.from({ length: n }, (_, i) => [lat, +(lon0 + i * 0.003).toFixed(4), kmh]);
const sign = (lat, lon, v, lastSeen = RECENT) => ({ lat, lon, value: `regulatory--maximum-speed-limit-${v}--g1`, lastSeen });

test("📏 المسافة", () => {
  assert.ok(Math.abs(meters([24, 46], [24.001, 46]) - 111) < 2);
});

test("🚨 لوحتين 80 على طريق OSM يقول 120 ← مشكوك", () => {
  const idx = makeIndex(road(24.5, 46.5, 120));
  const s = findSuspects([sign(24.5002, 46.5301, 80), sign(24.4999, 46.5305, 80)], idx, "SA", "c", NOW);
  assert.equal(s.length, 1);
  assert.deepEqual(s[0].slice(2, 5), [120, 80, 2]);
});

test("✅ اللوحة تتفق مع OSM ← ما فيه شي", () => {
  const idx = makeIndex(road(24.5, 46.5, 120));
  assert.equal(findSuspects([sign(24.5002, 46.5301, 120), sign(24.5, 46.531, 120)], idx, "SA", "c", NOW).length, 0);
});

test("1️⃣ لوحة وحدة بس ← ما نشك (قراءة الذكاء ممكن تغلط)", () => {
  const idx = makeIndex(road(24.5, 46.5, 120));
  assert.equal(findSuspects([sign(24.5002, 46.5301, 80)], idx, "SA", "c", NOW).length, 0);
});

test("🗓️ لوحات قديمة (أكثر من ٥ سنين) ما نعتمد عليها", () => {
  const idx = makeIndex(road(24.5, 46.5, 120));
  const old = "2019-01-01T00:00:00Z";
  assert.equal(findSuspects([sign(24.5002, 46.5301, 80, old), sign(24.5, 46.5305, 80, old)], idx, "SA", "c", NOW).length, 0);
});

test("🛣️ تقاطع طريقين بحدود مختلفة ← ما نشك", () => {
  const pts = [...road(24.5, 46.5, 120), [24.5009, 46.53, 60]];
  const idx = makeIndex(pts);
  assert.equal(findSuspects([sign(24.5002, 46.5301, 80), sign(24.4999, 46.5305, 80)], idx, "SA", "c", NOW).length, 0);
});

test("📍 لوحة بعيدة عن طرقنا (أكثر من 150 م) ← تنتجاهل", () => {
  const idx = makeIndex(road(24.5, 46.5, 120));
  assert.equal(findSuspects([sign(24.503, 46.53, 80), sign(24.503, 46.5305, 80)], idx, "SA", "c", NOW).length, 0);
});

test("⚔️ لوحات متضاربة (80 و 100 بنفس المكان) ← ما نشك", () => {
  const idx = makeIndex(road(24.5, 46.5, 120));
  const d = [sign(24.5, 46.5301, 80), sign(24.5, 46.5302, 80), sign(24.5, 46.5303, 100), sign(24.5, 46.5304, 100)];
  assert.equal(findSuspects(d, idx, "SA", "c", NOW).length, 0);
});

test("🇺🇸 أمريكا: لوحة 55 ميل وOSM 88 كم ← سليم. وOSM 55 «كم» (رقم بلا ميل) ← مشكوك", () => {
  const ok = makeIndex(road(40.0, -100.0, 88));
  assert.equal(findSuspects([sign(40.0, -99.9701, 55), sign(40.0002, -99.9699, 55)], ok, "US", "c", NOW).length, 0);
  const bad = makeIndex(road(40.0, -100.0, 55));
  const s = findSuspects([sign(40.0, -99.9701, 55), sign(40.0002, -99.9699, 55)], bad, "US", "c", NOW);
  assert.equal(s.length, 1);
  assert.deepEqual(s[0].slice(2, 4), [55, 88]);
});

test("🇬🇧 بريطانيا: 70 ميل = 113 ✅ ، 60 ميل على طريق 113 ← مشكوك", () => {
  const idx = makeIndex(road(52.0, -1.5, 113));
  assert.equal(findSuspects([sign(52.0, -1.4701, 70), sign(52.0001, -1.4699, 70)], idx, "GB", "c", NOW).length, 0);
  assert.equal(findSuspects([sign(52.0, -1.4701, 60), sign(52.0001, -1.4699, 60)], idx, "GB", "c", NOW).length, 1);
});

test("🌏 نصف الكرة الجنوبي والغربي يشتغل (أستراليا، البرازيل، تشيلي)", () => {
  for (const [cc, lat, lon] of [["AU", -33.8, 151.0], ["BR", -23.5, -46.6], ["CL", -33.4, -70.6]]) {
    const idx = makeIndex(road(lat, lon, 110));
    const s = findSuspects([sign(lat, lon + 0.0301, 80), sign(lat + 0.0002, lon + 0.0299, 80)], idx, cc, "c", NOW);
    assert.equal(s.length, 1, cc);
  }
});

test("🔁 الدول تدور بالترتيب وترجع للبداية", () => {
  assert.equal(nextCountry(["SA", "AE", "KW"], "SA"), "AE");
  assert.equal(nextCountry(["SA", "AE", "KW"], "KW"), "SA");
  assert.ok(RULES.MIN_SIGNS >= 2);
});
