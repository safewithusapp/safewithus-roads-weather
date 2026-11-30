// 🛡️ إثبات أن الحارس ينبّه فعلًا — وما يزعج بلا داعي.
//
//   node scripts/guard.test.mjs
//
// 🔌 بلا إنترنت: يبني مصنعًا صغيرًا وهميًا في مجلد مؤقّت ويشغّل الحارس عليه.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const HERE = new URL(".", import.meta.url).pathname;
const PLAN = { rings: [["SA"], ["AE"]], refreshDays: { osm: 180, weather: 365, dust: 365, slopes: 730 }, jobVersion: {} };
// السعودية مكتملة والإمارات لا ← يعني فيه شغل باقي
const STATE = { done: { "SA:osm": "2026-11-01", "SA:weather": "2026-11-01", "SA:dust": "2026-11-01", "SA:slopes": "2026-11-01" }, fails: {} };
const hoursAgo = (h) => new Date(Date.now() - h * 3_600_000).toISOString();

function factory(memory) {
  const dir = mkdtempSync(join(tmpdir(), "guard-"));
  mkdirSync(join(dir, "scripts/lib"), { recursive: true });
  mkdirSync(join(dir, "cache"), { recursive: true });
  cpSync(join(HERE, "guard.mjs"), join(dir, "scripts/guard.mjs"));
  cpSync(join(HERE, "lib/jobs.mjs"), join(dir, "scripts/lib/jobs.mjs"));
  writeFileSync(join(dir, "plan.json"), JSON.stringify(PLAN));
  writeFileSync(join(dir, "state.json"), JSON.stringify(STATE));
  if (memory) writeFileSync(join(dir, "cache/guard.json"), JSON.stringify(memory));
  return dir;
}
function round(dir) {
  const r = spawnSync("node", ["scripts/guard.mjs"], { cwd: dir, encoding: "utf8" });
  assert.equal(r.status, 0, `الحارس طاح: ${r.stderr}`);
  return {
    alarms: Number(r.stdout.match(/alarms=(\d+)/)[1]),
    speak: r.stdout.includes("speak=yes"),
    report: readFileSync(join(dir, "cache/guard.md"), "utf8"),
    memory: JSON.parse(readFileSync(join(dir, "cache/guard.json"), "utf8")),
  };
}

// 1️⃣ ٣٠ ساعة بلا أي تقدّم وفيه شغل باقي ← لازم ينبّه.
// (هذي هي اللي كانت مستحيلة: كنّا نقيس السكوت من آخر جولة حراسة، والحارس يدور
//  كل جولة، فالسكوت ما يوصل ٢٦ ساعة أبدًا.)
{
  const r = round(factory({ at: hoursAgo(1), done: 4, movedAt: hoursAgo(30), said: "" }));
  assert.equal(r.alarms, 1, "المفروض ينبّه إن السلسلة واقفة");
  assert.match(r.report, /بلا أي تقدّم/);
  assert.ok(r.speak, "أول مرة لازم يتكلم");
}

// 2️⃣ تحرّك العدّاد توّه ← يسكت.
{
  const r = round(factory({ at: hoursAgo(30), done: 3, movedAt: hoursAgo(30), said: "" }));
  assert.equal(r.alarms, 0, "العدّاد زاد ٣ ← ٤، ما فيه شي يستدعي الكلام");
  assert.ok(Date.now() - Date.parse(r.memory.movedAt) < 60_000, "وقت آخر تحرّك لازم يتجدّد");
}

// 3️⃣ العدّاد تراجع ← إنذار، وبعدها يصفّي لحاله في الجولة اللي بعدها.
{
  const dir = factory({ at: hoursAgo(30), done: 6, movedAt: hoursAgo(30), said: "" });
  const first = round(dir);
  assert.equal(first.alarms, 1);
  assert.match(first.report, /التقدّم تراجع: 6 ← 4/);
  const second = round(dir);
  assert.equal(second.alarms, 0, "الإنذار المؤقّت لازم يختفي من نفسه، ما يقعد يوم كامل");
}

// 4️⃣ إنذار واقف ما يصرخ كل جولة.
{
  const dir = factory({ at: hoursAgo(1), done: 4, movedAt: hoursAgo(30), said: "" });
  assert.ok(round(dir).speak, "أول مرة: يتكلم");
  assert.ok(!round(dir).speak, "نفس الإنذار مرة ثانية: يسكت");
}

// 5️⃣ مهمة ترتاح بعد ٣ سقطات ← أخطر شي، لازم ينبّه.
{
  const dir = factory(null);
  const s = structuredClone(STATE);
  s.fails["AE:osm"] = { count: 3, last: "2026-11-20" };
  writeFileSync(join(dir, "state.json"), JSON.stringify(s));
  const r = round(dir);
  assert.ok(r.alarms >= 1, "مهمة سقطت ٣ مرات لازم تنبّه");
  assert.match(r.report, /سقطت 3 مرات/);
}

console.log("✅ الحارس: ٥ اختبارات ناجحة 🤲🏻");
