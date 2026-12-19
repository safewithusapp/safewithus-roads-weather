#!/usr/bin/env node
// 🧪 فاحص البيانات — يقرأ كل ملفات الدول ويصيح لو شاف رقمًا غريبًا.
//
// فكرته بسيطة: يحفظ عدد نقاط كل طبقة لكل دولة في cache/health.json،
// وفي كل مرة يقارن الجديد بالقديم. الطبقة اللي اختفت أو نقصت فجأة = إنذار.
//
//   node scripts/checker.mjs            ← يفحص ويكتب cache/health.md
//   node scripts/checker.mjs --strict   ← ويفشل التشغيل لو فيه إنذار أحمر
//
// 🔌 بدون إنترنت. ثوانٍ معدودة.

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";

const PLAN = JSON.parse(readFileSync("plan.json", "utf8"));
const COUNTRIES = PLAN.rings.flat();
const HEALTH = "cache/health.json";
const DROP = 0.5;      // 🚨 نقص أكثر من النص = إنذار أحمر
const WOBBLE = 0.2;    // 🟡 نقص بين ٢٠٪ والنص = ملاحظة
const SMALL = 5;       // 🟡 طبقة فيها أقل من ٥ صفوف: نقصها ملاحظة مو إنذار
// طبقات صفوفها أرقام، مو خرائط. DOOR_CELLS = أرقام خلايا [latIdx, lonIdxStart, count]
// (الخلية = 1/DOOR_CELLS_PER_DEG°)، مو خط عرض وطول — وملفاتها القديمة ما فيها سطر @not-coordinates.
const NOT_COORDS = new Set(["COMMON_LIMITS", "DOOR_CELLS"]);
const today = new Date().toISOString().slice(0, 10);

/** يعدّ صفوف كل ثابت مُصدَّر في ملف TypeScript بدون تنفيذه */
function countLayers(text) {
  const out = {};
  for (const m of text.matchAll(/export const ([A-Z0-9_]+)[^=]*=\s*(\[[\s\S]*?\n\];)/g)) {
    out[m[1]] = (m[2].match(/\n\s*\[/g) ?? []).length;
  }
  return out;
}

/** 🔎 فحوص لا تحتاج تاريخًا: إحداثيات مستحيلة أو أرقام تالفة */
function sanity(cc, name, text) {
  // 🧭 مو كل صفّ فيه رقمين يكون إحداثيات: COMMON_LIMITS مثلاً [١٢٠ كم/س، ٣٩٪].
  // أي ملف يقدر يعلن طبقاته غير الجغرافية بسطر: // @not-coordinates: A, B
  const declared = (text.match(/@not-coordinates:([^\n]*)/)?.[1] ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const skip = new Set([...NOT_COORDS, ...declared]);
  for (const m of text.matchAll(/export const ([A-Z0-9_]+)[^=]*=\s*(\[[\s\S]*?\n\];)/g))
    if (skip.has(m[1])) text = text.replace(m[2], "[];");

  const bad = [];
  for (const m of text.matchAll(/\n\s*\[\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/g)) {
    const lat = Number(m[1]), lon = Number(m[2]);
    if (!(lat >= -90 && lat <= 90) || !(lon >= -180 && lon <= 180)) { bad.push(`${lat},${lon}`); if (bad.length > 2) break; }
  }
  const nan = /\b(NaN|Infinity|undefined|null)\b/.test(text.replace(/\/\/.*$/gm, ""));
  const msgs = [];
  if (bad.length) msgs.push(`🚨 ${cc} · ${name}: إحداثيات خارج الكوكب (${bad.join(" · ")})`);
  if (nan) msgs.push(`🚨 ${cc} · ${name}: فيه قيمة تالفة (NaN / undefined)`);
  return msgs;
}

function scan() {
  const now = {};
  const alerts = [], notes = [];
  for (const cc of COUNTRIES) {
    const dir = `data/${cc.toLowerCase()}`;
    if (!existsSync(dir)) continue;
    now[cc] = {};
    for (const f of readdirSync(dir).filter((f) => f.endsWith(".ts"))) {
      const text = readFileSync(`${dir}/${f}`, "utf8");
      alerts.push(...sanity(cc, f, text));
      for (const [k, n] of Object.entries(countLayers(text))) now[cc][k] = n;
    }
  }
  const prev = existsSync(HEALTH) ? JSON.parse(readFileSync(HEALTH, "utf8")) : { counts: {} };
  for (const [cc, layers] of Object.entries(now)) {
    for (const [k, n] of Object.entries(layers)) {
      const was = prev.counts?.[cc]?.[k];
      if (was == null || was === 0) continue;
      const lost = 1 - n / was;
      if (lost < WOBBLE) continue;
      if (was < SMALL) { notes.push(`🟡 ${cc} · ${k}: ${was} ← ${n} (أرقام صغيرة)`); continue; }
      if (n === 0) alerts.push(`🚨 ${cc} · ${k}: كانت ${was} وصارت صفر`);
      else if (lost >= DROP) alerts.push(`🚨 ${cc} · ${k}: ${was} ← ${n} (نقصت ${Math.round(lost * 100)}٪)`);
      else notes.push(`🟡 ${cc} · ${k}: ${was} ← ${n} (نقصت ${Math.round(lost * 100)}٪)`);
    }
    // طبقة اختفت تمامًا من الملفات
    for (const k of Object.keys(prev.counts?.[cc] ?? {})) if (!(k in layers)) alerts.push(`🚨 ${cc} · ${k}: الطبقة اختفت`);
  }
  return { now, alerts, notes, countries: Object.keys(now).length };
}

const { now, alerts, notes, countries } = scan();
const total = Object.values(now).reduce((s, l) => s + Object.values(l).reduce((a, b) => a + b, 0), 0);
const head = alerts.length ? `## 🚨 ${alerts.length} إنذار` : notes.length ? `## 🟡 ${notes.length} ملاحظة` : "## ✅ كل البيانات سليمة";
mkdirSync("cache", { recursive: true });
writeFileSync("cache/health.md", [
  "# 🧪 فحص البيانات", "", `آخر فحص: ${today}`, "",
  `📦 ${countries} دولة · ${total.toLocaleString("en")} نقطة`, "", head, "",
  ...(alerts.length ? alerts.map((a) => `- ${a}`) : []),
  ...(alerts.length && notes.length ? [""] : []),
  ...(notes.length ? notes.slice(0, 40).map((n) => `- ${n}`) : []),
  ...(!alerts.length && !notes.length ? ["ما فيه طبقة نقصت ولا رقم غريب. 🤲🏻"] : []), "",
].join("\n"));

writeFileSync(HEALTH, JSON.stringify({ date: today, counts: now }));
console.error(`🧪 ${countries} دولة · ${total.toLocaleString("en")} نقطة · ${alerts.length} إنذار · ${notes.length} ملاحظة`);
for (const a of alerts.slice(0, 20)) console.error(`   ${a}`);
console.log(alerts.length && process.argv.includes("--strict") ? "STATUS=FAILED" : "STATUS=DONE");
