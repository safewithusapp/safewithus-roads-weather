// 🛣️↔️ إثبات فحص الطرق المشتركة: إشارتين لازم يتفقوا، وأي شك = ولا شي.
import assert from "node:assert/strict";
import {
  onewayOf, tagsSayShared, roadWay, analyseShared, quality, mergeStats, emptyStats, sharedScoreOf, axisGap,
} from "./lib/sharedRoads.mjs";

// خط مستقيم شمال ← جنوب طوله `km` يبدأ من (lat, lon)، نقطة كل ٥٠٠ م.
const line = (lat, lon, km, dLon = 0) => {
  const pts = [];
  for (let m = 0; m <= km * 1000; m += 500) pts.push({ lat: lat + m / 111_320, lon: lon + dLon * m / 1000 });
  return pts;
};
const east = (m, lat) => m / (111_320 * Math.cos((lat * Math.PI) / 180)); // متر → درجات طول

// ── 🏷️ الوسوم ──────────────────────────────────────────────────────────────
assert.equal(onewayOf({ highway: "primary" }), 0);
assert.equal(onewayOf({ highway: "primary", oneway: "yes" }), 1);
assert.equal(onewayOf({ highway: "primary", oneway: "-1" }), -1);
assert.equal(onewayOf({ highway: "motorway" }), 1, "الطريق السريع باتجاه واحد ضمنيًا");
assert.equal(onewayOf({ highway: "motorway", oneway: "no" }), 0);
assert.equal(onewayOf({ highway: "primary", junction: "roundabout" }), 1);
assert.equal(onewayOf({ highway: "trunk", oneway: "reversible" }), null, "متغيّر الاتجاه = غامض");

assert.equal(tagsSayShared({ highway: "trunk" }), true);
assert.equal(tagsSayShared({ highway: "secondary", lanes: "2" }), true);
assert.equal(tagsSayShared({ highway: "tertiary" }), false, "الطرق الصغيرة برّا");
assert.equal(tagsSayShared({ highway: "motorway" }), false);
assert.equal(tagsSayShared({ highway: "trunk", oneway: "yes" }), false);
assert.equal(tagsSayShared({ highway: "trunk", dual_carriageway: "yes" }), false);
assert.equal(tagsSayShared({ highway: "trunk", lanes: "4" }), false, "٤ حارات = غالبًا مفصول");
assert.equal(tagsSayShared({ highway: "trunk", divider: "barrier" }), false);
assert.equal(tagsSayShared({ highway: "trunk", oneway: "reversible" }), false);
assert.equal(tagsSayShared({ highway: "primary", junction: "roundabout", oneway: "no" }), false);
assert.equal(roadWay({ highway: "residential" }, line(24, 46, 1)), null);
assert.equal(roadWay({ highway: "trunk" }, [{ lat: 24, lon: 46 }]), null);
assert.equal(axisGap(10, 190), 0);
assert.equal(axisGap(0, 90), 90);

// ── 📐 طريق مشترك وحده في الصحراء: يطلع ─────────────────────────────────
{
  const { segments, stats } = analyseShared([roadWay({ highway: "trunk" }, line(24, 46, 5))]);
  assert.ok(segments.length >= 20, `خمسة كيلو = مقاطع كثيرة (${segments.length})`);
  for (const s of segments) assert.equal(s.length, 4);
  assert.equal(stats.conflictSamples, 0);
  assert.ok(stats.sharedM >= 4900);
}

// ── ✋ نفس الطريق، بس بجانبه طريق باتجاه واحد موازي (٢٠ م): يعني مفصول مرسوم غلط → ولا شي
{
  const shared = roadWay({ highway: "trunk" }, line(24, 46, 5));
  const twin = roadWay({ highway: "trunk", oneway: "yes" }, line(24, 46 + east(20, 24), 5));
  const { segments, stats } = analyseShared([shared, twin]);
  assert.equal(segments.length, 0, "أي شك = ما يطلع شي");
  assert.ok(stats.conflictSamples > 40);
}

// ── ↔️ موازي بس بعيد (٢٠٠ م، طريق خدمة مثلًا): ما يأثّر
{
  const shared = roadWay({ highway: "primary" }, line(24, 46, 3));
  const far = roadWay({ highway: "primary", oneway: "yes" }, line(24, 46 + east(200, 24), 3));
  assert.ok(analyseShared([shared, far]).segments.length > 0);
}

// ── ✂️ التعارض في الوسط يقطع المقطع، والقطع القصيرة (< ٥٠٠ م) تنرمي
{
  const shared = roadWay({ highway: "trunk" }, line(24, 46, 1.2));
  // شاهد باتجاه واحد على أول ٨٠٠ م فقط → يبقى ٤٠٠ م = أقصر من الحد
  const twin = roadWay({ highway: "trunk", oneway: "yes" }, line(24, 46 + east(15, 24), 0.8));
  assert.equal(analyseShared([shared, twin]).segments.length, 0);
}

// ── ✖️ طريق باتجاه واحد يقطع بالعرض (تقاطع): مو تعارض
{
  const shared = roadWay({ highway: "trunk" }, line(24, 46, 3));
  const cross = roadWay({ highway: "primary", oneway: "yes" }, [
    { lat: 24 + 1500 / 111_320, lon: 46 - east(500, 24) },
    { lat: 24 + 1500 / 111_320, lon: 46 + east(500, 24) },
  ]);
  const r = analyseShared([shared, cross]);
  assert.equal(r.stats.conflictSamples, 0);
  assert.ok(r.segments.length > 0);
}

// ── 📊 التوأم: الطريق السريع المفصول مرسوم خطّين متعاكسين → pairFound
{
  const north = roadWay({ highway: "trunk", oneway: "yes" }, line(24, 46, 5));
  const southGeom = line(24, 46 + east(60, 24), 5).reverse();
  const south = roadWay({ highway: "trunk", oneway: "yes" }, southGeom);
  const lonely = roadWay({ highway: "trunk", oneway: "yes" }, line(25, 47, 5)); // نصّ بلا توأم
  const { stats } = analyseShared([north, south, lonely]);
  assert.equal(stats.pairSamples, 33);
  assert.equal(stats.pairFound, 22);
}

// ── 🧮 الحكم على الدولة
{
  const good = { candidateSamples: 10_000, conflictSamples: 50, pairSamples: 400, pairFound: 399, sharedM: 900_000 };
  const q = quality(good);
  assert.equal(q.enough, true);
  assert.equal(q.agreement, 0.995);
  assert.equal(q.score, 0.995);
  assert.equal(q.enabled, true);
  assert.equal(sharedScoreOf(q), 0.995);

  const badPairs = quality({ ...good, pairFound: 360 }); // ١٠٪ من المفصولة مرسومة خط واحد
  assert.equal(badPairs.score, 0.9);
  assert.equal(badPairs.enabled, false);
  assert.equal(sharedScoreOf(badPairs), 0);

  const tiny = quality({ ...good, candidateSamples: 300, conflictSamples: 0 });
  assert.equal(tiny.enough, false, "عيّنة صغيرة = ما نحكم");
  assert.equal(tiny.enabled, false);

  const noFast = quality({ ...good, pairSamples: 10, pairFound: 1 });
  assert.equal(noFast.pairRate, null, "ما فيه طرق مفصولة كفاية → نحكم بالاتفاق وحده");
  assert.equal(noFast.score, 0.995);

  assert.equal(quality(emptyStats()).enabled, false);
  assert.deepEqual(mergeStats({ a: 1, b: 2 }, { a: 3, b: 4 }), { a: 4, b: 6 });
  assert.equal(sharedScoreOf(null), 0);
  assert.equal(sharedScoreOf({ enabled: true, enough: true, score: 1.5 }), 0, "رقم غريب = ساكت");
  assert.equal(sharedScoreOf({ enabled: "true", enough: true, score: 0.999 }), 0);
}

console.log("✅ sharedRoads: كل الاختبارات نجحت");
