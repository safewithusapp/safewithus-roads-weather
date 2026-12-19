// 🚪 اختبارات خلايا شوارع الأحياء «رايح جاي» (lib/doorStreets.mjs).
//   node scripts/doorStreets.test.mjs
import assert from "node:assert/strict";
import {
  addDoorWay, cellKey, cellOf, createDoorCells, decodeKey, doorQuality, doorRows, doorScoreOf, splitByTile,
  BigMap, BigSet, DOOR_ONLY_CLASSES, DOOR_SHARDS, MIN_STREET_KM,
} from "./lib/doorStreets.mjs";

// خط مستقيم شرقًا: طول تقريبي بالمتر من (lat, lon)
const east = (lat, lon, m) => {
  const dLon = m / (111_320 * Math.cos((lat * Math.PI) / 180));
  return [{ lat, lon }, { lat, lon: lon + dLon }];
};
const north = (lat, lon, m) => [{ lat, lon }, { lat: lat + m / 111_320, lon }];
const has = (rows, lat, lon) => {
  const [a, b] = cellOf(lat, lon);
  return rows.some(([la, lo, n]) => la === a && b >= lo && b < lo + n);
};

// ── 1. رقم الخلية يرجع زي ما هو (سالب وموجب) ─────────────────────────────
for (const [a, b] of [[24712, 46678], [-33865, 151209], [51500, -127], [0, 0], [-1, -1]]) {
  assert.deepEqual(decodeKey(cellKey(a, b)), [a, b]);
}

// ── 2. شارع حي باتجاهين وحيد = خلاياه صالحة ─────────────────────────────
{
  const acc = createDoorCells();
  addDoorWay(acc, { highway: "residential" }, east(24.7105, 46.6705, 300));
  const rows = doorRows(acc);
  assert.ok(has(rows, 24.7105, 46.6705), "بداية الشارع صالحة");
  assert.ok(rows.length >= 1);
  assert.ok(acc.streetM > 290 && acc.streetM < 310, `الطول ${acc.streetM}`);
}

// ── 3. شارع باتجاه واحد (أو دوّار) = لا، ويخرّب الخلايا حوله ─────────────
{
  const acc = createDoorCells();
  addDoorWay(acc, { highway: "residential" }, east(24.7105, 46.6705, 300));
  addDoorWay(acc, { highway: "residential", oneway: "yes" }, east(24.7105, 46.6705, 300));
  assert.equal(doorRows(acc).length, 0, "باتجاه واحد فوقه = ولا خلية");
  assert.ok(acc.onewayM > 290);
  const acc2 = createDoorCells();
  addDoorWay(acc2, { highway: "residential", junction: "roundabout" }, east(24.7105, 46.6705, 100));
  assert.equal(doorRows(acc2).length, 0);
  assert.ok(acc2.onewayM > 90, "الدوّار يُحسب باتجاه واحد");
}

// ── 4. قرب طريق رئيسي (أو وصلته) = لا ───────────────────────────────────
for (const hw of ["primary", "secondary", "tertiary", "trunk", "motorway", "primary_link"]) {
  const acc = createDoorCells();
  addDoorWay(acc, { highway: "residential" }, east(24.7105, 46.6705, 80));
  // طريق رئيسي موازي على بعد ~٢٠ م
  addDoorWay(acc, { highway: hw }, east(24.7105 + 20 / 111_320, 46.6705, 80));
  assert.equal(doorRows(acc).length, 0, `${hw} قريب = ولا خلية`);
}

// ── 5. الطريق الرئيسي البعيد (٢٠٠ م) ما يأثر ────────────────────────────
{
  const acc = createDoorCells();
  addDoorWay(acc, { highway: "residential" }, east(24.7105, 46.6705, 80));
  addDoorWay(acc, { highway: "primary" }, east(24.7105 + 250 / 111_320, 46.6705, 80));
  assert.ok(has(doorRows(acc), 24.7105, 46.6705));
}

// ── 6. شارع قصير (< ٤٠ م في الخلية) = لا · وطرق ما تهمنا تتجاهل ───────────
{
  const acc = createDoorCells();
  addDoorWay(acc, { highway: "residential" }, north(24.7105, 46.6705, 20));
  assert.equal(doorRows(acc).length, 0, "٢٠ م ما تكفي");
  addDoorWay(acc, { highway: "service" }, east(24.7105, 46.6705, 300));
  addDoorWay(acc, { highway: "unclassified" }, east(24.7105, 46.6705, 300));
  addDoorWay(acc, { highway: "footway" }, east(24.7105, 46.6705, 300));
  assert.equal(doorRows(acc).length, 0);
  addDoorWay(acc, { highway: "residential", area: "yes" }, east(24.7105, 46.6705, 300));
  assert.equal(doorRows(acc).length, 0, "ساحة مو شارع");
  addDoorWay(acc, { highway: "residential" }, [{ lat: NaN, lon: 1 }, { lat: 2, lon: 2 }]);
  addDoorWay(acc, null, east(1, 1, 100));
  addDoorWay(null, { highway: "residential" }, east(1, 1, 100));
}

// ── 7. living_street تُحسب ─────────────────────────────────────────────────
{
  const acc = createDoorCells();
  addDoorWay(acc, { highway: "living_street" }, east(24.7105, 46.6705, 200));
  assert.ok(has(doorRows(acc), 24.7105, 46.6705));
}

// ── 8. دقة الدولة: ١٥٪ باتجاه واحد حدّ، والعيّنة الصغيرة مطفأة ─────────────
{
  const big = { street: new Map(), bad: new Set(), streetM: 0, onewayM: 0 };
  big.streetM = 995_000; big.onewayM = 5_000; // ٠٫٥٪
  let q = doorQuality(big);
  assert.equal(q.score, 0.995); assert.equal(q.enabled, true); assert.equal(doorScoreOf(q), 0.995);
  big.streetM = 863_000; big.onewayM = 137_000; // ١٣٫٧٪ مثل السعودية = تشتغل
  q = doorQuality(big);
  assert.equal(q.enabled, true); assert.equal(doorScoreOf(q), 0.863);
  big.streetM = 840_000; big.onewayM = 160_000; // ١٦٪ = مطفأة
  q = doorQuality(big);
  assert.equal(q.enabled, false); assert.equal(doorScoreOf(q), 0);
  const small = { street: new Map(), bad: new Set(), streetM: (MIN_STREET_KM - 1) * 1000, onewayM: 0 };
  q = doorQuality(small);
  assert.equal(q.score, 1); assert.equal(q.enough, false); assert.equal(doorScoreOf(q), 0, "عيّنة صغيرة = مطفأة");
  assert.equal(doorQuality(createDoorCells()).score, 0);
  for (const bad of [null, {}, { enabled: true, enough: true, score: "x" }, { enabled: true, enough: true, score: 1.2 }, { enabled: false, enough: true, score: 1 }]) {
    assert.equal(doorScoreOf(bad), 0);
  }
}

// ── 9. صفوف مضغوطة + تقسيم على حدود المربّعات ────────────────────────────
{
  const acc = createDoorCells();
  for (const lo of [46998, 46999, 47000, 47001]) acc.street.set(cellKey(24710, lo), 100);
  acc.street.set(cellKey(24711, 47005), 100);
  const rows = doorRows(acc);
  assert.deepEqual(rows, [[24710, 46998, 4], [24711, 47005, 1]]);
  const tiles = splitByTile(rows);
  assert.deepEqual(tiles.get("24_46"), [[24710, 46998, 2]]);
  assert.deepEqual(tiles.get("24_47"), [[24710, 47000, 2], [24711, 47005, 1]]);
  // سالب: المربّع ينحسب بـ floor
  const neg = splitByTile([[-33866, -1, 2]]);
  assert.deepEqual(neg.get("-34_-1"), [[-33866, -1, 1]]);
  assert.deepEqual(neg.get("-34_0"), [[-33866, 0, 1]]);
}

// ── 10. التصنيفات الجديدة ما تدخل باقي الطبقات (roads.mjs يتخطاها) ─────────
for (const hw of ["motorway", "trunk", "primary", "secondary", "tertiary"]) assert.equal(DOOR_ONLY_CLASSES.has(hw), false);
assert.ok(DOOR_ONLY_CLASSES.has("residential") && DOOR_ONLY_CLASSES.has("living_street"));

// ── 11. الدول الكبيرة ما تطيح (أمريكا / الهند / الصين، ١٦ ديسمبر ٢٠٢٦) ─────
// Map / Set العادية تطيح بعد 2^24 عنصر («maximum size exceeded»). السلّة الكبيرة
// تقسمها ٦٤ قسم: نتأكد إنها تشتغل زي Map / Set، وإن الخلايا تتوزّع بالتساوي.
{
  const LIMIT = 2 ** 24;
  assert.ok(DOOR_SHARDS * LIMIT >= 500_000_000, "السعة لازم تكفي أكبر دولة");
  const acc = createDoorCells();
  assert.ok(acc.street instanceof BigMap && acc.bad instanceof BigSet);
  // مربّع درجة × درجة كامل (مليون خلية) — ولا قسم يشيل أكثر من نصيبه
  const s = new BigSet();
  for (let a = 0; a < 1000; a++) for (let b = 0; b < 1000; b++) s.add(cellKey(38000 + a, -97000 + b));
  assert.equal(s.size, 1_000_000);
  const fair = 1_000_000 / DOOR_SHARDS;
  for (const p of s.parts) assert.ok(p.size <= fair * 1.1, `قسم فيه ${p.size}`);
  // نفس الجواب مع Map العادية (سالب وموجب)
  const plain = { street: new Map(), bad: new Set(), streetM: 0, onewayM: 0 };
  for (const [la, lo] of [[24710, 46998], [24710, 46999], [-33866, -1], [-33866, 0], [40712, -74006]]) {
    for (const x of [plain, acc]) x.street.set(cellKey(la, lo), 100);
  }
  for (const x of [plain, acc]) x.bad.add(cellKey(40712, -74006));
  assert.equal(acc.street.size, 5);
  assert.equal(acc.street.get(cellKey(-33866, -1)), 100);
  assert.ok(acc.bad.has(cellKey(40712, -74006)) && !acc.bad.has(cellKey(24710, 46998)));
  assert.deepEqual(doorRows(acc), doorRows(plain));
  // طريق حقيقي يمر بنفس الطريقة
  const w1 = createDoorCells(), w2 = { street: new Map(), bad: new Set(), streetM: 0, onewayM: 0 };
  for (const w of [w1, w2]) {
    addDoorWay(w, { highway: "residential" }, east(24.7105, 46.6705, 900));
    addDoorWay(w, { highway: "primary" }, north(24.7, 46.675, 900));
  }
  assert.deepEqual(doorRows(w1), doorRows(w2));
  assert.equal(w1.streetM, w2.streetM);
}

console.log("✅ doorStreets: 11 groups passed");
