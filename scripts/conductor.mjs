#!/usr/bin/env node
// 🧠 The conductor — picks the work, runs one task, saves the results.
//
//   plan                 → which tasks run now (up to plan.parallel at once), in the planned country order
//   work <CC> <JOB>      → runs one task and puts only ITS files in out/ (one artifact per task)
//   save                 → copies every task's files into the repo, updates state.json + progress.md
//
// Jobs per country: osm (roads.mjs) → weather, dust, slopes (meteo.py / slopes.py).
// One world job: dustgrid (the whole world's dust, used by every country's dust job).
// A task that fails three times rests 7 days so it never blocks the queue.

import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import JOBS, { badge, icon } from "./lib/jobs.mjs";
import { partFiles } from "./lib/parts.mjs"; // 📚 أجزاء الملفات الكبيرة

const PLAN = JSON.parse(readFileSync("plan.json", "utf8"));
const STATE_FILE = "state.json";
const state = existsSync(STATE_FILE) ? JSON.parse(readFileSync(STATE_FILE, "utf8")) : {};
state.done ??= {};
state.fails ??= {};
const today = new Date().toISOString().slice(0, 10);
const COUNTRIES = PLAN.rings.flat();
const COUNTRY_JOBS = ["osm", "weather", "slopes", "dust"];
const LIVE = PLAN.liveCountries ?? []; // 🌦️ دول الطقس المباشر — نوسّعها على مهل
const WORLD_JOBS = ["dustgrid", "prayer", "checker", "laws"]; // 🌍 مهام تُحسب للعالم كله مرة وحدة
// 🛡️ الحارس مو في القائمة: يدور بعد كل حفظ (تحت في save) عشان سطر الحالة يطلع
// بحقيقة هذي اللحظة، ومو ياخذ مكان مهمة حقيقية في الجولة.
const LAYER_FILES = ["travelRoads", "sharpCurves", "fastJunctions", "speedBumps", "schools", "camelCrossings", "wadiCrossings", "levelCrossings", "speedLimits", "roadExtras", "sharedRoads"];

const key = (cc, job) => `${cc}:${job}`;
function due(cc, job, now = Date.now()) {
  const k = key(cc, job);
  const f = state.fails[k];
  if (f && f.count >= 3 && now - Date.parse(f.last) < 7 * 86_400_000) return false; // resting
  const d = state.done[k];
  if (!d) return true;
  // 🔁 A job whose version went up in plan.json is done again (new layers in an old job).
  if ((state.ver?.[k] ?? 1) < (PLAN.jobVersion?.[job] ?? 1)) return true;
  return (now - Date.parse(d)) / 86_400_000 >= (PLAN.refreshDays[job] ?? Infinity);
}

// 🙏 Geofabrik is a free server: at most PLAN.maxOsm downloads at once, and
// never two countries that live in the same file (GCC States …) together.
const sharedGroup = (cc) => (PLAN.sharedFiles ?? []).findIndex((g) => g.includes(cc));
function osmAllowed(tasks, cc) {
  const osm = tasks.filter((t) => t.job === "osm");
  if (osm.length >= (PLAN.maxOsm ?? 2)) return false;
  const g = sharedGroup(cc);
  return g < 0 || !osm.some((t) => sharedGroup(t.cc) === g);
}

export function nextTasks(limit = PLAN.parallel ?? 6) {
  const tasks = [];
  for (const job of WORLD_JOBS) if (due("WORLD", job)) tasks.push({ cc: "WORLD", job });
  const gridBusy = tasks.some((t) => t.job === "dustgrid");
  for (const cc of COUNTRIES) {
    if (tasks.length >= limit) break;
    // 🧩 المربّعات ما تنتظر إعادة مسح الخرائط: تشتغل على البيانات الموجودة
    // الحين، وتتجدّد لحالها بعد كل مسح (دورتها ٧ أيام).
    if (state.done[key(cc, "osm")] && due(cc, "tiles")) {
      tasks.push({ cc, job: "tiles" });
      if (tasks.length >= limit) break;
    }
    if (due(cc, "osm")) { if (osmAllowed(tasks, cc)) tasks.push({ cc, job: "osm" }); continue; } // its other jobs need the roads first
    if (!state.done[key(cc, "osm")]) continue; // osm resting after failures
    for (const job of ["weather", "slopes", "dust", "live"]) {
      if (job === "live" && !LIVE.includes(cc)) continue;
      if (tasks.length >= limit) break;
      if (job === "dust" && (gridBusy || !state.done[key("WORLD", "dustgrid")])) continue;
      if (due(cc, job)) tasks.push({ cc, job });
    }
  }
  return tasks;
}

function outputsOf(cc, job) {
  const d = `data/${cc.toLowerCase()}`;
  if (job === "osm") return [...LAYER_FILES.map((f) => `${d}/${f}.ts`), `${d}/speedLines.json`, `${d}/sharedQuality.json`, `${d}/doorStreets.ts`, `${d}/doorQuality.json`];
  if (job === "weather") return [`${d}/weatherHistory.ts`, `${d}/weatherExtras.ts`, `cache/${cc.toLowerCase()}-weather.json`];
  if (job === "dust") return [`${d}/dustHistory.ts`, `${d}/dustLevels.ts`];
  if (job === "slopes") return [`${d}/steepSlopes.ts`];
  if (job === "live") return [`${d}/roadLive.ts`, `${d}/roadLive.json`];
  if (job === "tiles") return [`tiles/${cc.toLowerCase()}`, `tiles/doors/${cc.toLowerCase()}`];
  if (job === "prayer") return COUNTRIES.map((c) => `data/${c.toLowerCase()}/prayerMethod.ts`);
  if (job === "checker") return ["cache/health.json", "cache/health.md"];
  if (job === "guard") return ["cache/guard.json", "cache/guard.md"];
  if (job === "laws") return COUNTRIES.map((c) => `data/${c.toLowerCase()}/roadLaws.ts`);
  if (job === "dustgrid") return ["cache/dust-grid.npz"];
  return [];
}

function plan() {
  const tasks = nextTasks().map((t) => ({ ...t, icon: icon(t.job) })); // 🎖️ الشارة تظهر باسم التشغيل
  console.log(`tasks=${JSON.stringify(tasks)}`);
  console.log(`any=${tasks.length > 0 ? "yes" : "no"}`);
  console.error(`🧠 ${tasks.length} مهمة: ${tasks.map((t) => `${t.icon} ${t.cc}`).join(" · ") || "ما فيه شي — كل شي مكتمل وطازج"}`);
}

function work(cc, job) {
  const minutes = Number(process.env.WORK_MINUTES ?? 320);
  const env = { ...process.env, COUNTRY: cc, DEADLINE_MS: String(Date.now() + minutes * 60_000) };
  const cmd = job === "osm" ? ["node", ["scripts/roads.mjs"]]
    : job === "tiles" ? ["node", ["scripts/tiles.mjs", cc]]
    : job === "prayer" ? ["node", ["scripts/prayer.mjs", "all"]]
    : job === "checker" ? ["node", ["scripts/checker.mjs"]]
    : job === "guard" ? ["node", ["scripts/guard.mjs"]]
    : job === "live" ? ["node", ["scripts/live.mjs", cc]]
    : job === "laws" ? ["node", ["scripts/laws.mjs", "all"]]
    : job === "slopes" ? ["python3", ["scripts/slopes.py", cc]]
    : job === "dustgrid" ? ["python3", ["scripts/meteo.py", "dustgrid"]]
    : ["python3", ["scripts/meteo.py", job, cc]];
  const r = spawnSync(cmd[0], cmd[1], { env, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], maxBuffer: 256 * 1024 * 1024 });
  process.stdout.write(r.stdout ?? "");
  const status = (r.stdout ?? "").match(/STATUS=(\w+)\s*$/)?.[1] ?? "FAILED";
  mkdirSync("out/status", { recursive: true });
  // Only this task's own files, so parallel tasks of one country never overwrite each other.
  const files = status === "DONE" ? outputsOf(cc, job)
    : status === "PARTIAL" ? outputsOf(cc, job).filter((f) => f.startsWith("cache/")) : [];
  // 📚 ملف .ts كبير ممكن يكون معه أجزاء (sharedRoads.2.ts …) — تنحفظ معه
  const withParts = files.flatMap((f) => (f.endsWith(".ts") ? partFiles(f.slice(0, f.lastIndexOf("/")), f.slice(f.lastIndexOf("/") + 1, -3)) : [f]));
  for (const f of withParts) if (existsSync(f)) cpSync(f, `out/${f}`, { recursive: true });
  writeFileSync(`out/status/${cc}-${job}.json`, JSON.stringify({ cc, job, status }));
  console.log(`🏁 ${cc} · ${badge(job)}: ${status}`);
}

function save() {
  const dir = "results";
  if (existsSync(`${dir}/data`)) cpSync(`${dir}/data`, "data", { recursive: true });
  if (existsSync(`${dir}/cache`)) cpSync(`${dir}/cache`, "cache", { recursive: true });
  if (existsSync(`${dir}/tiles`)) cpSync(`${dir}/tiles`, "tiles", { recursive: true }); // 🧩 مربّعات الخادم
  const statuses = existsSync(`${dir}/status`)
    ? readdirSync(`${dir}/status`).map((f) => JSON.parse(readFileSync(`${dir}/status/${f}`, "utf8"))) : [];
  // A task with no status at all (its runner died) counts as a failure.
  const planned = JSON.parse(process.env.TASKS ?? "[]");
  for (const t of planned) if (!statuses.some((s) => s.cc === t.cc && s.job === t.job)) statuses.push({ ...t, status: "FAILED" });
  for (const s of statuses) {
    const k = key(s.cc, s.job);
    if (s.status === "DONE") {
      state.done[k] = (PLAN.refreshDays[s.job] ?? 999) < 1 ? new Date().toISOString() : today;
      delete state.fails[k];
      if ((PLAN.jobVersion?.[s.job] ?? 1) > 1) (state.ver ??= {})[k] = PLAN.jobVersion[s.job];
    }
    else if (s.status === "FAILED") state.fails[k] = { count: (state.fails[k]?.count ?? 0) + 1, last: today };
  }
  writeFileSync(STATE_FILE, JSON.stringify(state, null, 2) + "\n");
  // 🛡️ جولة حراسة طازجة بعد كل حفظ — بلا إنترنت وبثوانٍ — عشان سطر 🚦 في
  // progress.md يقول حقيقة هذي اللحظة، مو تقرير أمس.
  const g = spawnSync("node", ["scripts/guard.mjs"], { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
  console.log(`guard=${/speak=yes/.test(g.stdout ?? "") ? "yes" : "no"}`);
  state.done[key("WORLD", "guard")] = new Date().toISOString();
  writeFileSync(STATE_FILE, JSON.stringify(state, null, 2) + "\n");
  writeProgress(statuses);
  writeRobots(statuses, nextTasks());
  const next = nextTasks();
  console.log(`more=${next.length > 0 ? "yes" : "no"}`);
  // 🎖️ شارات الجولة الجاية — تظهر باسم التشغيل في القائمة بدون ما تفتحه
  console.log(`next=${next.map((t) => `${icon(t.job)} ${t.cc}`).join(" · ")}`);
  console.error(`💾 ${statuses.map((s) => `${icon(s.job)} ${s.cc}=${s.status}`).join(" · ")}`);
}

/** 🎖️ شاشة الروبوتات — كل روبوت بشارته وحالته في صفحة وحدة */
function writeRobots(last, next) {
  const doing = new Set(next.map((t) => t.job));
  const justRan = new Map(last.map((s) => [s.job, s]));
  const rows = [];
  let no = 0;
  for (const [j, v] of Object.entries(JOBS)) {
    if (!v.built) continue;
    no++;
    const host = v.via ?? j;
    let state2;
    if (v.via === "reports") state2 = "👥 من السائقين، دائمًا";
    else if (doing.has(host)) state2 = "🏃 يشتغل الحين";
    else if (justRan.has(host)) state2 = justRan.get(host).status === "DONE" ? "✅ خلّص توّه" : "⚠️ ما كمّل";
    else state2 = "😴 نايم لين دوره";
    const all = COUNTRIES.length;
    const n = v.via === "reports" ? all
      : JOBS[host].world ? (state.done[key("WORLD", host)] ? all : 0)
      : COUNTRIES.filter((cc) => state.done[key(cc, host)] && (state.ver?.[key(cc, host)] ?? 1) >= (v.minVer ?? 1)).length;
    const pct = Math.round((100 * n) / all);
    rows.push(`| ${no} | ${v.icon} | ${v.name} | ${state2} | ${n} / ${all} | ${pct}٪ |`);
  }
  writeFileSync("robots.md", ["# 🎖️ الروبوتات", "", `آخر تحديث: ${today}`, "",
    `🏃 يشتغل الحين: ${next.map((t) => `${icon(t.job)} ${t.cc}`).join(" · ") || "ولا واحد — كل شي طازج"}`, "",
    `🤖 عدد الروبوتات: ${rows.length}`, "",
    "| # | | الروبوت | الحالة | الدول | النسبة |", "|---|---|---|---|---|---|", ...rows, "",
    "🚦 حالة المصنع كاملة في [progress.md](progress.md).", ""].join("\n"));
}

/** 🚦 سطر الحقيقة الواحد — يقرأ تقريري الحارس والفاحص ويلخّصهما في جملة */
function verdict() {
  const read = (f) => (existsSync(f) ? readFileSync(f, "utf8") : "");
  const g = read("cache/guard.md"), h = read("cache/health.md");
  const n = (t) => (t.match(/^- 🚨/gm) ?? []).length;
  const red = n(g) + n(h);
  if (!g && !h) return ["## 🚦 الحالة: ⏳ ما صار فحص بعد", "", "الحارس 🛡️ والفاحص 🧪 يشتغلون كل يوم — انتظر أول جولة."];
  if (red) return [`## 🚦 الحالة: 🚨 فيه ${red} إنذار`, "", "التفاصيل في `cache/guard.md` 🛡️ و`cache/health.md` 🧪."];
  const amber = (g.match(/^- 🟡/gm) ?? []).length + (h.match(/^- 🟡/gm) ?? []).length;
  return amber
    ? [`## 🚦 الحالة: 🟡 ${amber} ملاحظة، ما فيها خطر`, "", "التفاصيل في `cache/guard.md` 🛡️ و`cache/health.md` 🧪."]
    : ["## 🚦 الحالة: ✅ كل الروبوتات والبيانات سليمة 🤲🏻", "", "فحصها الحارس 🛡️ والفاحص 🧪 بنفسيهما، مو تخمين."];
}

function writeProgress(last) {
  const NAMES = ["🇸🇦 السعودية", "🌴 الخليج", "🇪🇺 أوروبا", "🗣️ الدول الإنجليزية", "🌍 باقي العالم", "🌐 بقية الدول والجزر"];
  const lines = ["# 📊 تقدّم تحديث البيانات", "", `آخر تحديث: ${today}`, "", ...verdict(), "", "| الحلقة | دول مكتملة | مهام مكتملة |", "|---|---|---|"];
  let doneAll = 0, total = 0;
  PLAN.rings.forEach((ring, i) => {
    const jobs = ring.flatMap((cc) => COUNTRY_JOBS.map((j) => key(cc, j)));
    const done = jobs.filter((k) => state.done[k]).length;
    const countries = ring.filter((cc) => COUNTRY_JOBS.every((j) => state.done[key(cc, j)])).length;
    doneAll += done; total += jobs.length;
    lines.push(`| ${NAMES[i] ?? `حلقة ${i + 1}`} | ${countries} / ${ring.length} | ${done} / ${jobs.length} |`);
  });
  lines.push("", `**المجموع: ${doneAll} / ${total} مهمة (${Math.round((100 * doneAll) / Math.max(1, total))}٪)**`, "",
    "## 🎖️ الروبوتات", "", "| الروبوت | التغطية |", "|---|---|",
    ...Object.entries(JOBS).filter(([, v]) => v.built).map(([j, v]) => {
      if (v.via === "reports") return `| ${badge(j)} | 👥 من بلاغات السائقين |`;
      if (v.world) return `| ${badge(j)} | ${state.done[key("WORLD", j)] ? "✅ العالم كله" : "⏳ ينتظر"} |`;
      const host = v.via ?? j;
      const n = COUNTRIES.filter((cc) => state.done[key(cc, host)] && (state.ver?.[key(cc, host)] ?? 1) >= (v.minVer ?? 1)).length;
      return `| ${badge(j)} | ${n} / ${COUNTRIES.length} دولة${v.via ? ` · مع ${badge(v.via)}` : ""} |`;
    }), "",
    "## 🕐 آخر تشغيل", "", ...last.map((s) => `- ${s.status === "DONE" ? "✅" : s.status === "PARTIAL" ? "⏳" : "❌"} ${s.cc} · ${badge(s.job)}`), "");
  const resting = Object.entries(state.fails).filter(([, f]) => f.count >= 3);
  if (resting.length) lines.push("## 😴 مهام ترتاح أسبوع بعد ٣ محاولات", "", ...resting.map(([k]) => { const [cc, j] = k.split(":"); return `- ${cc} · ${badge(j)}`; }), "");
  writeFileSync("progress.md", lines.join("\n"));
}

const [mode, a, b] = process.argv.slice(2);
if (mode === "plan") plan();
else if (mode === "work") work(a.toUpperCase(), b);
else if (mode === "save") save();
