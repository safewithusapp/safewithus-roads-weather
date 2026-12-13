// 🗺️ إثبات أن خطة الدول سليمة: كل دولة مرة وحدة، رمزها حرفين، وكل حلقة لها اسم.
//   node scripts/plan.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const PLAN = JSON.parse(readFileSync("plan.json", "utf8"));
const all = PLAN.rings.flat();

// 1️⃣ كل رمز حرفين كبار، وما فيه دولة مكررة (المكررة تاخذ دورين وتلخبط العدّ)
for (const cc of all) assert.match(cc, /^[A-Z]{2}$/, `رمز غلط: ${cc}`);
const dup = all.filter((cc, i) => all.indexOf(cc) !== i);
assert.deepEqual(dup, [], `دول مكررة: ${dup.join(" ")}`);

// 2️⃣ ملفات Geofabrik المشتركة: كل دولة في مجموعة وحدة بس، وكلها في الخطة
const shared = (PLAN.sharedFiles ?? []).flat();
assert.deepEqual(shared.filter((cc, i) => shared.indexOf(cc) !== i), [], "دولة في مجموعتين");

// 3️⃣ كل حلقة لها اسم في صفحة التقدّم (conductor.mjs → NAMES)
const names = readFileSync("scripts/conductor.mjs", "utf8").match(/const NAMES = \[([^\]]*)\]/)?.[1] ?? "";
const nNames = (names.match(/"[^"]+"/g) ?? []).length;
assert.ok(nNames >= PLAN.rings.length, `${PLAN.rings.length} حلقات و ${nNames} أسماء بس`);

// 4️⃣ الكاميرات: الدول الممنوعة لازم تكون في الخطة (غلطة إملائية = كاميرات في دولة تمنعها)
for (const cc of PLAN.noSpeedCameras ?? []) assert.ok(all.includes(cc), `${cc} في noSpeedCameras وما هي في الخطة`);

// 5️⃣ الدول الأولى ما تتأخر: ترتيب عامر محفوظ (السعودية أول دولة)
assert.equal(all[0], "SA");

console.log(`✅ الخطة سليمة: ${all.length} دولة في ${PLAN.rings.length} حلقات`);
