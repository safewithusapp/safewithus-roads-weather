// 📚 اختبارات تقسيم الملفات الكبيرة (lib/parts.mjs).
//   node scripts/parts.test.mjs
//
// 👶 ليش؟ ٢٣ ديسمبر ٢٠٢٦: ملف الطرق المشتركة للصين ١٧٨ ميقا، GitHub رفض الحفظ
// (الحد ١٠٠)، وكل جولة الروبوت ضاعت ٣ مرات. هالاختبار يتأكد إن ولا جزء يعدّي
// الحد، وإن الصفوف ترجع كاملة وبالترتيب، وإن الجزء القديم الزايد ينكتب فاضي.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { partFiles, partName, splitLines, writeParts, PART_BYTES } from "./lib/parts.mjs";

const dir = mkdtempSync(join(tmpdir(), "parts-"));
const read = (f) => {
  const t = readFileSync(f, "utf8");
  const body = t.match(/export const X[^=]*=\s*\[([\s\S]*?)\n\];/)?.[1];
  return body === undefined ? null : [...body.matchAll(/\[([^\]]*)\]/g)].map((m) => m[1].split(",").map(Number));
};
const head = (i, n) => `// test ${i + 1}/${n}\n\nexport const X: ReadonlyArray<readonly [number, number]> = [`;
try {
  // ── 1. الأسماء ─────────────────────────────────────────────────────────
  assert.equal(partName("sharedRoads", 0), "sharedRoads.ts");
  assert.equal(partName("sharedRoads", 1), "sharedRoads.2.ts");
  assert.ok(PART_BYTES < 100_000_000, "لازم تحت حد GitHub");

  // ── 2. ملف صغير = جزء واحد بنفس الاسم القديم (ما تغيّر شي) ──────────────
  const small = Array.from({ length: 50 }, (_, i) => `  [${i}, ${i * 2}],`);
  assert.equal(writeParts(dir, "small", head, small), 1);
  assert.deepEqual(readdirSync(dir).sort(), ["small.ts"]);
  assert.equal(read(join(dir, "small.ts")).length, 50);

  // ── 3. ملف كبير (الحد مصغّر للاختبار) = أجزاء، كل جزء تحت الحد ───────────
  const MAX = 2_000;
  const big = Array.from({ length: 700 }, (_, i) => `  [${i}, ${i * 3}],`);
  const n = writeParts(dir, "big", head, big, MAX);
  assert.ok(n > 3, `أجزاء ${n}`);
  const files = partFiles(dir, "big");
  assert.equal(files.length, n);
  assert.equal(files[0], `${dir}/big.ts`);
  assert.equal(files[1], `${dir}/big.2.ts`);
  for (const f of files) assert.ok(statSync(f).size <= MAX, `${f} ${statSync(f).size}`);
  // الصفوف ترجع كلها وبالترتيب
  const back = files.flatMap((f) => read(f));
  assert.deepEqual(back, big.map((_, i) => [i, i * 3]));

  // ── 4. الترتيب رقمي (10 بعد 9، مو بعد 1) ───────────────────────────────
  if (n >= 10) assert.ok(files.indexOf(`${dir}/big.10.ts`) > files.indexOf(`${dir}/big.9.ts`));
  writeFileSync(join(dir, "big.x.ts"), "// ignore\n");
  assert.equal(partFiles(dir, "big").length, n, "ملف بلا رقم ما ينحسب");

  // ── 5. الدولة صغرت: الأجزاء القديمة الزايدة تنكتب فاضية (ما تنحسب مرتين) ─
  assert.equal(writeParts(dir, "big", head, big.slice(0, 10), MAX), 1);
  const after = partFiles(dir, "big");
  assert.equal(after.length, n, "الأجزاء القديمة باقية كملفات");
  assert.equal(read(after[0]).length, 10);
  for (const f of after.slice(1)) assert.deepEqual(read(f), [], `${f} لازم فاضي`);
  assert.deepEqual(after.flatMap((f) => read(f)).length, 10);

  // ── 6. ولا صف = جزء واحد فاضي صالح ─────────────────────────────────────
  assert.equal(writeParts(dir, "none", head, []), 1);
  assert.deepEqual(read(join(dir, "none.ts")), []);

  // ── 7. التقسيم ما يكسر سطر في النص، وما يترك مجموعة فاضية ─────────────
  const g = splitLines(["aaaa", "bbbb", "cccc"], 10);
  assert.deepEqual(g, [["aaaa", "bbbb"], ["cccc"]]);
  assert.deepEqual(splitLines(["a-very-long-line"], 5), [["a-very-long-line"]]);
  assert.deepEqual(splitLines([], 5), [[]]);

  // ── 8. حجم الصين الحقيقي: ٤٫١ مليون مقطع ≈ ١٧٨ ميقا ← ٢ أجزاء أو أكثر ───
  const line = "  [31.12345, 121.12345, 31.12456, 121.12456],";
  const perPart = Math.floor(PART_BYTES / (line.length + 1));
  assert.ok(Math.ceil(4_119_136 / perPart) >= 2);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
console.log("✅ parts: 8 groups passed");
