// 🔢➖ خطوط لوحات السرعة — بسّط، قطّع، رمّز، وفك. أي خطأ هنا = لوحة على شارع غلط.
import assert from "node:assert/strict";
import { simplify, chunks, encode, decode, speedLineRows, plainLineRows, coarsen, linesFile, CHUNK_M } from "./lib/speedLines.mjs";

const R = 6_371_000, rad = (d) => (d * Math.PI) / 180;
const dist = (a, b) => R * Math.hypot(rad(b.lat - a.lat), rad(b.lon - a.lon) * Math.cos(rad((a.lat + b.lat) / 2)));
const parse = (v) => (Number(v) >= 10 ? Number(v) : null);

// طريق مستقيم فيه ٢٠١ نقطة كل ~١١ م ← يتبسّط لنقطتين
const straight = Array.from({ length: 201 }, (_, i) => ({ lat: 24.7, lon: 46.6 + i * 0.0001 }));
assert.equal(simplify(straight).length, 2, "المستقيم = خط واحد");

// لفّة حقيقية (زاوية ٩٠°) ما تنمسح
const bend = [{ lat: 24.7, lon: 46.6 }, { lat: 24.7, lon: 46.605 }, { lat: 24.705, lon: 46.605 }];
assert.equal(simplify(bend).length, 3, "اللفّة تبقى");

// التقطيع: كل قطعة ≤ ٢ كم (+ ضلع واحد) والقطع متصلة
const long = Array.from({ length: 101 }, (_, i) => ({ lat: 24.7, lon: 46.6 + i * 0.001 })); // ~١٠ كم
const cs = chunks(long);
assert.ok(cs.length >= 5, `قطع كفاية: ${cs.length}`);
for (let i = 0; i < cs.length; i++) {
  let len = 0;
  for (let k = 1; k < cs[i].length; k++) len += dist(cs[i][k - 1], cs[i][k]);
  assert.ok(len <= CHUNK_M + 200, `قطعة طويلة ${len}`);
  if (i) assert.deepEqual(cs[i][0], cs[i - 1][cs[i - 1].length - 1], "القطع متصلة");
}
// ضلع واحد ١٠ كم بلا نقاط بالنص ← ينقسم
assert.ok(chunks([{ lat: 24.7, lon: 46.6 }, { lat: 24.7, lon: 46.7 }]).length >= 5, "الضلع الطويل ينقسم");

// الترميز والفك يرجعون نفس النقاط (±١ م)
const row = encode(bend, 80);
assert.equal(row[0], 80);
assert.ok(row.every(Number.isInteger), "أرقام صحيحة فقط");
const segs = decode(row);
assert.equal(segs.length, 2);
assert.ok(Math.abs(segs[1][2] - 24.705) < 1e-5 && Math.abs(segs[1][3] - 46.605) < 1e-5, "آخر نقطة صح");
assert.ok(segs.every((s) => s[4] === 80), "الرقم على كل ضلع");
assert.deepEqual(decode([80, 1, 2]), [], "صف ناقص = لا شي");
assert.deepEqual(decode([80, 1, 2, 3]), [], "صف أعرج = لا شي");

// من الطرق: بلا لوحة = لا شي، والمكرر ينحذف
const rows = speedLineRows([
  { geometry: bend, tags: { maxspeed: "80" } },
  { geometry: bend, tags: { maxspeed: "80" } },
  { geometry: straight, tags: { maxspeed: "none" } },
], parse);
assert.equal(rows.length, 1);

// طريق بلا رقم: ينحفظ بـ0 لو قريب من طريق عليه رقم، والبعيد ينترك
const shift = (g, d) => g.map((p) => ({ lat: p.lat + d, lon: p.lon }));
const plain = plainLineRows([
  { geometry: shift(bend, 0.0002), tags: {} }, // ~٢٢ م
  { geometry: shift(bend, 0.0002), tags: { maxspeed: "none" } }, // مكتوب بس مو رقم
  { geometry: shift(bend, 0.0002), tags: { maxspeed: "80" } }, // له رقم = مو هنا
  { geometry: shift(bend, 0.05), tags: {} }, // ~٥ كم
], rows, parse);
assert.equal(plain.length, 2, "القريب بس");
assert.ok(plain.every((r) => r[0] === 0 && r.every(Number.isInteger)));
assert.deepEqual(plainLineRows([{ geometry: bend, tags: {} }], [], parse), [], "ما فيه طرق مرقّمة = ما نحتاجه");

// التبسيط الأقوى ما يخرّب الرقم
assert.ok(coarsen(rows, 40).every((r) => r[0] === 80));
// الملف JSON صالح
assert.equal(JSON.parse(linesFile(rows, "SA")).rows.length, 1);
console.log("✅ speedLines: بسّط · قطّع · رمّز · فك");
