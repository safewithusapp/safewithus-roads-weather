// 📦 كل ملف يكتبه روبوت الطرق لازم يوصل للحفظ — ولا ملف يضيع في الطريق.
//
// 👶 القصة: roads.mjs يكتب ملفاته، وبعدها القائد (conductor.mjs) ينقل للحفظ بس
// الملفات المكتوبة في قائمته. ملف جديد وما انضاف للقائمة = ينحسب وينرمى بصمت،
// والروبوت يقول «خلصت ✅». هذا صار مع speedLines.json (ديسمبر ٢٠٢٦).
//
//   node scripts/conductor.test.mjs
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// 1️⃣ وش يكتب روبوت الطرق فعلًا؟ (من كوده نفسه، عشان أي ملف جديد ينكشف لحاله)
const src = readFileSync("scripts/roads.mjs", "utf8");
const layers = src.match(/const LAYERS = \[([\s\S]*?)\n\];/)?.[1] ?? "";
const written = new Set([
  ...[...layers.matchAll(/\["(\w+\.ts)"/g)].map((m) => m[1]),
  ...[...src.matchAll(/writeFileSync\(`\$\{OUT\}\/([\w.]+)`/g)].map((m) => m[1]),
  ...[...src.matchAll(/writeParts(?:From)?\(OUT, "(\w+)"/g)].map((m) => `${m[1]}.ts`), // ملفات ممكن تنقسم أجزاء (lib/parts.mjs)
]);
assert.ok(written.size >= 15, `قراءة roads.mjs ناقصة: ${written.size} ملف بس`);
assert.ok(written.has("speedLines.json"), "speedLines.json ما انكشف — تغيّرت طريقة الكتابة؟");

// 2️⃣ نشغّل خطوة النقل الحقيقية بروبوت وهمي يكتب نفس الملفات، ونشوف وش وصل
const dir = mkdtempSync(join(tmpdir(), "conductor-"));
try {
  cpSync("scripts", join(dir, "scripts"), { recursive: true });
  cpSync("plan.json", join(dir, "plan.json"));
  writeFileSync(join(dir, "scripts/roads.mjs"),
    `import { mkdirSync, writeFileSync } from "node:fs";\n` +
    `mkdirSync("data/bh", { recursive: true });\n` +
    `for (const f of ${JSON.stringify([...written])}) writeFileSync("data/bh/" + f, "x");\n` +
    `console.log("STATUS=DONE");\n`);
  const r = spawnSync("node", ["scripts/conductor.mjs", "work", "BH", "osm"], { cwd: dir, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  const lost = [...written].filter((f) => !existsSync(join(dir, "out/data/bh", f)));
  assert.deepEqual(lost, [], `ملفات تنكتب وما تنحفظ: ${lost.join(" · ")}`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}

console.log(`✅ conductor: ${written.size} ملف من روبوت الطرق، وكلها توصل للحفظ`);
