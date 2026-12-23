// 🧩 إثبات أن المربّعات صحيحة: كل نقطة في مربّعها، والهالة تغطي الحدود.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
const DIR = "tiles/sa";
const files = readdirSync(DIR);
let checked = 0, haloed = 0;
for (const f of files) {
  const t = JSON.parse(readFileSync(`${DIR}/${f}`, "utf8"));
  const [la, lo] = f.replace(".json", "").split("_").map(Number);
  assert.equal(t.v, 1); assert.equal(t.cc, "SA"); assert.equal(t.lat, la); assert.equal(t.lon, lo);
  for (const layer of ["travelRoads", "curves", "limits", "cameras", "noSignal"]) {
    for (const row of t[layer] ?? []) {
      checked++;
      const inside = row[0] >= la && row[0] < la + 1 && row[1] >= lo && row[1] < lo + 1;
      if (!inside) {
        haloed++;
        // لو برّا المربّع فلازم تكون في الهالة (≤ ٠٫٠٨ درجة)
        const dla = Math.max(la - row[0], row[0] - (la + 1), 0);
        const dlo = Math.max(lo - row[1], row[1] - (lo + 1), 0);
        assert.ok(dla <= 0.0801 && dlo <= 0.0801, `نقطة بعيدة في ${f}: ${row}`);
      }
      assert.ok(Math.abs(row[0]) <= 90 && Math.abs(row[1]) <= 180, "إحداثية مستحيلة");
    }
  }
  for (const [la2, lo2, kmh] of t.limits ?? []) assert.ok(kmh > 0 && kmh <= 200, `حد غريب ${kmh}`);
  // 🔢➖ خطوط السرعة: الرقم معقول وأول نقطة داخل المربّع أو هالته
  for (const row of t.limitLines ?? []) {
    assert.ok(row[0] === 0 || (row[0] >= 5 && row[0] <= 200), `حد غريب ${row[0]}`); // 0 = بلا رقم
    const [a, b] = [row[1] / 1e5, row[2] / 1e5];
    assert.ok(a >= la - 0.0801 && a < la + 1.0801 && b >= lo - 0.0801 && b < lo + 1.0801, `خط بعيد في ${f}`);
  }
}
// نقطة حقيقية من ملف المصدر لازم تكون داخل مربّعها
const src = readFileSync("data/sa/travelRoads.ts", "utf8");
const first = src.match(/\[\s*(-?\d+\.?\d*),\s*(-?\d+\.?\d*)\s*\]/);
const [la, lo] = [Number(first[1]), Number(first[2])];
const key = `${Math.floor(la)}_${Math.floor(lo)}.json`;
const tile = JSON.parse(readFileSync(`${DIR}/${key}`, "utf8"));
assert.ok(tile.travelRoads.some((r) => r[0] === la && r[1] === lo), "النقطة الأولى مفقودة من مربّعها");
console.log(`✅ tiles: ${files.length} مربّع · ${checked.toLocaleString("en")} نقطة مفحوصة · ${haloed.toLocaleString("en")} منها هالة حدود`);
