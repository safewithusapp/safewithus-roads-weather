#!/usr/bin/env node
// 🛡️ الحارس الصامت — يراقب المصنع نفسه، لا البضاعة.
//
// 🧪 الفاحص يسأل: هل البيانات سليمة؟
// 🛡️ الحارس يسأل: هل الروبوتات نفسها شغّالة؟ هل وقف أحد؟ هل تراجع التقدّم؟
//
// يسكت تمامًا ما دام كل شي تمام. يتكلم فقط لمّا يخرب شي.
//
//   node scripts/guard.mjs   ← يكتب cache/guard.md ويطبع STATUS
//
// 🔌 بدون إنترنت. ثوانٍ معدودة.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import JOBS, { badge } from "./lib/jobs.mjs";

const PLAN = JSON.parse(readFileSync("plan.json", "utf8"));
const state = existsSync("state.json") ? JSON.parse(readFileSync("state.json", "utf8")) : { done: {}, fails: {} };
const COUNTRIES = PLAN.rings.flat();
const COUNTRY_JOBS = ["osm", "weather", "slopes", "dust"];
const MEMORY = "cache/guard.json";
const QUIET_HOURS = 26;        // 🕐 أكثر من هذا بلا تقدّم = الروبوت واقف
const STALE_UPGRADE_DAYS = 21; // 🔁 نسخة جديدة ما وصلت الدول بعد ٣ أسابيع
const now = Date.now();
const today = new Date().toISOString().slice(0, 10);
const key = (cc, j) => `${cc}:${j}`;
const days = (ms) => Math.round(ms / 86_400_000);

// الملفات اللي لازم تكون موجودة لو المهمة مكتملة
const MUST = {
  osm: ["travelRoads.ts", "roadExtras.ts", "speedLimits.ts"],
  weather: ["weatherHistory.ts", "weatherExtras.ts"],
  dust: ["dustHistory.ts"],
  slopes: ["steepSlopes.ts"],
};

const alarms = [], notes = [];
const doneCount = Object.keys(state.done).length;

// 1️⃣ مهام ترتاح بعد ٣ سقطات — هذي أخطر شي، الروبوت تخلّى عنها
const resting = Object.entries(state.fails ?? {}).filter(([, f]) => f.count >= 3);
for (const [k, f] of resting) {
  const [cc, j] = k.split(":");
  alarms.push(`🚨 ${cc} · ${badge(j)} سقطت ${f.count} مرات وترتاح منذ ${f.last}`);
}
// 2️⃣ سقطات بسيطة — ما زالت تحاول
for (const [k, f] of Object.entries(state.fails ?? {})) {
  if (f.count >= 3) continue;
  const [cc, j] = k.split(":");
  notes.push(`🟡 ${cc} · ${badge(j)} سقطت ${f.count} مرة (${f.last})`);
}

// 3️⃣ مهمة مكتملة وملفاتها مفقودة — أخطر من السقوط، لأنها تبدو ناجحة.
// 🪶 لو مجلد data كله غير منزَّل (نسخة مختصرة) نتخطى الفحص بدل ما نطلق ٥٠٠ إنذار كاذب.
const dataHere = COUNTRIES.some((cc) => existsSync(`data/${cc.toLowerCase()}`));
if (!dataHere) notes.push("🟡 مجلد البيانات غير منزَّل هنا — تخطّينا فحص الملفات المفقودة");
else {
  const hurt = new Map(); // المهمة ← الدول المصابة
  for (const cc of COUNTRIES) {
    if (!existsSync(`data/${cc.toLowerCase()}`)) continue;
    for (const j of COUNTRY_JOBS) {
      if (!state.done[key(cc, j)]) continue;
      if ((MUST[j] ?? []).some((f) => !existsSync(`data/${cc.toLowerCase()}/${f}`))) {
        hurt.set(j, [...(hurt.get(j) ?? []), cc]);
      }
    }
  }
  // 🔇 سطر واحد لكل مهمة مهما كثرت الدول — الحارس ما يغرقك
  for (const [j, list] of hurt) {
    const few = list.slice(0, 6).join(" · ");
    alarms.push(`🚨 ${badge(j)}: ${list.length} دولة مكتملة بس ملفاتها مفقودة — ${few}${list.length > 6 ? ` … +${list.length - 6}` : ""}`);
  }
}

// 4️⃣ نسخة جديدة من مهمة ما وصلت الدول — الترقية واقفة
for (const [j, v] of Object.entries(PLAN.jobVersion ?? {})) {
  if (v <= 1) continue;
  const behind = COUNTRIES.filter((cc) => state.done[key(cc, j)] && (state.ver?.[key(cc, j)] ?? 1) < v);
  if (!behind.length) continue;
  const oldest = Math.min(...behind.map((cc) => Date.parse(state.done[key(cc, j)])));
  const line = `${badge(j)} نسخة ${v}: باقي ${behind.length} دولة`;
  if (days(now - oldest) > STALE_UPGRADE_DAYS) alarms.push(`🚨 ${line} — واقفة من ${days(now - oldest)} يوم`);
  else notes.push(`🟡 ${line} — الترقية ماشية`);
}

// 5️⃣ هل تقدّم المصنع أصلًا؟
// نقيس السكوت من آخر مرة تحرّك فيها العدّاد، مو من آخر جولة حراسة: الحارس يدور
// كل جولة حفظ، فلو قسناها من جولته ما يوصل السكوت ٢٦ ساعة أبدًا = حارس ما ينبّه.
const mem = existsSync(MEMORY) ? JSON.parse(readFileSync(MEMORY, "utf8")) : null;
const lastMoved = Date.parse(mem?.movedAt ?? mem?.at ?? "");
const movedAt = !mem || doneCount !== mem.done || Number.isNaN(lastMoved) ? now : lastMoved;
if (mem) {
  if (doneCount < mem.done) alarms.push(`🚨 التقدّم تراجع: ${mem.done} ← ${doneCount} مهمة مكتملة`);
  else {
    const quiet = (now - movedAt) / 3_600_000;
    const left = COUNTRIES.some((cc) => COUNTRY_JOBS.some((j) => !state.done[key(cc, j)]));
    if (quiet >= QUIET_HOURS && left) alarms.push(`🚨 ${Math.round(quiet)} ساعة بلا أي تقدّم وفيه شغل باقي — يمكن السلسلة انقطعت`);
  }
}

// 📝 التقرير — سطر واحد لو كل شي تمام
const ok = !alarms.length;
mkdirSync("cache", { recursive: true });
writeFileSync("cache/guard.md", [
  "# 🛡️ الحارس الصامت", "", `آخر جولة: ${today}`, "",
  ok && !notes.length ? "## ✅ المصنع شغّال، ما فيه شي يستدعي الكلام 🤲🏻"
    : ok ? `## 🟡 ${notes.length} ملاحظة — ما فيها خطر` : `## 🚨 ${alarms.length} إنذار`,
  "",
  ...alarms.map((a) => `- ${a}`),
  ...(alarms.length && notes.length ? [""] : []),
  ...notes.slice(0, 30).map((n) => `- ${n}`), "",
].join("\n"));
// 🗣️ يتكلم مرة وحدة لكل إنذار: لو نفس الإنذار ما زال واقف، يسكت بدل ما يزعج كل جولة.
const said = alarms.join("\n");
const speak = alarms.length > 0 && said !== (mem?.said ?? "");
writeFileSync(MEMORY, JSON.stringify({
  at: new Date(now).toISOString(),
  done: doneCount,
  movedAt: new Date(movedAt).toISOString(),
  said,
}));

console.error(`🛡️ ${doneCount} مهمة مكتملة · ${alarms.length} إنذار · ${notes.length} ملاحظة`);
for (const a of alarms.slice(0, 12)) console.error(`   ${a}`);
console.log(`alarms=${alarms.length}`);
console.log(`speak=${speak ? "yes" : "no"}`);
console.log("STATUS=DONE");
