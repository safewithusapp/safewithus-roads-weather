// 🧪 إثبات أن فاحص البيانات يصيح على الإحداثيات الغلط فقط — مو على أرقام خلايا الأبواب.
//
//   node scripts/checker.test.mjs
//
// 🔌 بلا إنترنت: يبني مصنعًا صغيرًا وهميًا في مجلد مؤقّت ويشغّل الفاحص عليه.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const HERE = new URL(".", import.meta.url).pathname;

function run(files) {
  const dir = mkdtempSync(join(tmpdir(), "checker-"));
  mkdirSync(join(dir, "scripts"), { recursive: true });
  mkdirSync(join(dir, "data/sa"), { recursive: true });
  cpSync(join(HERE, "checker.mjs"), join(dir, "scripts/checker.mjs"));
  writeFileSync(join(dir, "plan.json"), JSON.stringify({ rings: [["SA"]] }));
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, "data/sa", name), text);
  const r = spawnSync("node", ["scripts/checker.mjs"], { cwd: dir, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return readFileSync(join(dir, "cache/health.md"), "utf8");
}

// 1️⃣ خلايا الأبواب (بدون سطر @not-coordinates مثل الـ205 ملف الموجودة) ← لا إنذار
const DOORS = [
  "// 🚪 Two-way neighbourhood street cells — [latIdx, lonIdxStart, count], cell = 1/1000°.",
  "export const DOOR_CELLS_PER_DEG = 1000;",
  "",
  "export const DOOR_CELLS: ReadonlyArray<readonly [number, number, number]> = [",
  "  [16407, 42872, 1],",
  "  [-52127, -59368, 3],",
  "];",
  "",
].join("\n");
let md = run({ "doorStreets.ts": DOORS });
assert.ok(!md.includes("خارج الكوكب"), "DOOR_CELLS أرقام خلايا، مو إحداثيات — ما لازم تطلع إنذار\n" + md);
assert.ok(md.includes("✅ كل البيانات سليمة"), md);
console.log("✅ 1. خلايا الأبواب ما تطلع إنذار كاذب");

// 2️⃣ إحداثيات غلط حقيقية في طبقة جغرافية ← لازم يصيح
const BAD = [
  "export const CAMERAS: ReadonlyArray<readonly [number, number]> = [",
  "  [24.7, 46.7],",
  "  [16407, 42872],",
  "];",
  "",
].join("\n");
md = run({ "doorStreets.ts": DOORS, "cameras.ts": BAD });
assert.ok(md.includes("🚨 SA · cameras.ts: إحداثيات خارج الكوكب (16407,42872)"), md);
assert.ok(!md.includes("doorStreets.ts: إحداثيات"), md);
console.log("✅ 2. الإحداثيات الغلط الحقيقية لسه تطلع إنذار");

console.log("🎉 كل اختبارات الفاحص نجحت");
