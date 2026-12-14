// 🛣️↔️ الطرق المشتركة (رايح جاي، بلا فاصل) — وكم نثق في خريطة كل دولة.
//
// 👶 القصة: في الخريطة المفتوحة، الطريق المفصول (الخطّين) ينرسم **خطّين**
// كل واحد باتجاه واحد (oneway)، والطريق المشترك ينرسم **خط واحد** للاتجاهين.
// فنعتبر الطريق مشترك بس لو **إشارتين اتفقوا**:
//
//   🏷️ الوسوم: مو oneway، مو dual_carriageway، مو دوّار، حارات ≤ ٣، وما فيه
//      فاصل حاجز (divider=barrier…).
//   📐 الشكل: ما فيه طريق باتجاه واحد موازي له قريب (≤ ٤٠ م) — لو فيه، يمكن
//      الطريق مفصول ونصّه مرسوم غلط، فنسكت.
//
// ✋ وأي شك = ما يطلع شي: المقطع لازم يكون ≥ ٥٠٠ م متصل وكله متفق عليه.
//
// 📊 ودقة الخريطة لكل دولة (sharedQuality.json):
//   agreement = من المرشّحين بالوسوم، كم واحد وافقه الشكل
//   pairRate  = من الطرق السريعة المفصولة (oneway)، كم واحد له «توأم» بالاتجاه
//               المعاكس قريب — يعني الدولة ترسم الطرق المفصولة خطّين صح
//   score     = الأقل من الاثنين — الخادم يشغّل التنبيه بس لو ≥ ٠٫٩٩
//
// ⚠️ هذا فحص للخريطة **مع نفسها**، مو مع الواقع: يكشف الرسم المتناقض، لكن
// طريق مفصول مرسوم خط واحد بلا أي وسم ما يقدر يكشفه. بلاغات السائقين
// («طريق مشترك») هي المقياس الحقيقي على الأرض.
//
// Data © OpenStreetMap contributors, ODbL.

/** الطرق اللي ممكن تكون مشتركة ونحذّر فيها (الطرق السريعة بين المدن). */
export const SHARED_CLASSES = new Set(["trunk", "primary", "secondary"]);
/** كل الطرق الرئيسية — نستخدم اللي باتجاه واحد منها كشاهد «مفصول». */
export const ROAD_CLASSES = new Set(["motorway", "trunk", "primary", "secondary"]);
/** فواصل تعني إن الطريق مفصول فعلًا (حتى لو مرسوم خط واحد). */
const HARD_DIVIDERS = new Set(["barrier", "kerb", "grass_verge", "guard_rail", "jersey_barrier", "median", "yes"]);

export const STEP_M = 100; // نقطة فحص كل ١٠٠ م
export const CONFLICT_M = 40; // طريق باتجاه واحد موازي أقرب من هذا = شك
export const PARALLEL_DEG = 25;
export const MIN_RUN_M = 500; // أقصر مقطع مشترك نقبله
export const SEGMENT_M = 200; // طول الخط اللي يوصل الخادم
export const PAIR_M = 300; // التوأم المعاكس للطريق المفصول (الصحراء: الوسط عريض)
export const PAIR_STEP_M = 500;
export const MIN_SAMPLES = 500; // أقل من كذا = ما نحكم على الدولة
export const ENABLE_SCORE = 0.99;

const R = 6_371_000;
const rad = (d) => (d * Math.PI) / 180;
const CELL_DEG = 0.004; // ≈ ٤٤٠ م — أكبر من أبعد مسافة نبحث فيها ÷ ١

/** اتجاه السير على الطريق: 1 مع الرسم، -1 عكسه، 0 الاتجاهين، null = غامض. */
export function onewayOf(t) {
  const v = String(t.oneway ?? "").toLowerCase();
  if (v === "yes" || v === "1" || v === "true") return 1;
  if (v === "-1" || v === "reverse") return -1;
  if (v === "reversible" || v === "alternating") return null;
  if (v === "no" || v === "0" || v === "false") return 0;
  if (t.highway === "motorway") return 1; // الطريق السريع باتجاه واحد ضمنيًا
  if (t.junction === "roundabout" || t.junction === "circular") return 1;
  return 0;
}

const lanesOf = (t) => {
  const n = Number.parseInt(String(t.lanes ?? ""), 10);
  return Number.isFinite(n) ? n : null;
};

/** هل الوسوم تقول «مشترك»؟ (الإشارة الأولى) */
export function tagsSayShared(t) {
  if (!SHARED_CLASSES.has(t.highway)) return false;
  if (onewayOf(t) !== 0) return false;
  if (t.junction === "roundabout" || t.junction === "circular") return false;
  if (t.dual_carriageway === "yes") return false;
  if (t.area === "yes") return false;
  const lanes = lanesOf(t);
  if (lanes !== null && lanes >= 4) return false;
  if (HARD_DIVIDERS.has(String(t.divider ?? "").toLowerCase())) return false;
  return true;
}

/** طريق واحد من الخريطة بالشكل اللي نحتاجه (أو null لو ما يهمنا). */
export function roadWay(tags, geometry) {
  if (!ROAD_CLASSES.has(tags.highway) || !geometry || geometry.length < 2) return null;
  return {
    hw: tags.highway,
    dir: onewayOf(tags),
    shared: tagsSayShared(tags),
    fast: tags.highway === "trunk" || (tags.highway === "primary" && fastLimit(tags.maxspeed)),
    geometry,
  };
}
function fastLimit(v) {
  const n = Number.parseInt(String(v ?? ""), 10);
  if (!Number.isFinite(n)) return false;
  return /mph/i.test(String(v)) ? n >= 50 : n >= 80;
}

// ── 📐 هندسة محلية بالمتر ─────────────────────────────────────────────────
const kx = (lat) => 111_320 * Math.cos(rad(lat));
const KY = 111_320;
function metres(a, b) {
  return Math.hypot((b.lon - a.lon) * kx((a.lat + b.lat) / 2), (b.lat - a.lat) * KY);
}
/** اتجاه من a إلى b بالدرجات (٠ شمال، مع الساعة). */
function bearing(a, b) {
  const deg = (Math.atan2((b.lon - a.lon) * kx(a.lat), (b.lat - a.lat) * KY) * 180) / Math.PI;
  return (deg + 360) % 360;
}
/** فرق الاتجاه بلا اعتبار للجهة (٠–٩٠). */
export const axisGap = (a, b) => {
  const d = Math.abs((((a - b) % 180) + 180) % 180);
  return Math.min(d, 180 - d);
};
/** فرق الاتجاه مع الجهة (٠–١٨٠). */
const dirGap = (a, b) => {
  const d = Math.abs((((a - b) % 360) + 360) % 360);
  return Math.min(d, 360 - d);
};
function pointToSeg(p, a, b) {
  const k = kx(p.lat);
  const ax = (a.lon - p.lon) * k, ay = (a.lat - p.lat) * KY;
  const dx = (b.lon - a.lon) * k, dy = (b.lat - a.lat) * KY;
  const len2 = dx * dx + dy * dy;
  const t = len2 > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
  return Math.hypot(ax + t * dx, ay + t * dy);
}

/** نقاط كل `step` متر على الطريق، مع اتجاه الطريق عندها. */
export function samples(geometry, step) {
  const out = [];
  let carry = 0;
  for (let i = 1; i < geometry.length; i++) {
    const a = geometry[i - 1], b = geometry[i];
    const d = metres(a, b);
    if (!(d > 0)) continue;
    const br = bearing(a, b);
    let s = carry;
    while (s <= d) {
      const t = s / d;
      out.push({ lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t, br, seg: i });
      s += step;
    }
    carry = s - d;
  }
  return out;
}

// ── 🗂️ فهرس شبكي لمقاطع الطرق باتجاه واحد ────────────────────────────────
function cellOf(lat, lon) {
  return `${Math.floor(lat / CELL_DEG)}:${Math.floor(lon / CELL_DEG)}`;
}
function buildIndex(ways) {
  const grid = new Map();
  ways.forEach((w, wi) => {
    if (w.dir === 0 || w.dir === null) return;
    const g = w.geometry;
    for (let i = 1; i < g.length; i++) {
      const a = w.dir === 1 ? g[i - 1] : g[i];
      const b = w.dir === 1 ? g[i] : g[i - 1];
      const seg = { a, b, br: bearing(a, b), wi };
      const la0 = Math.floor(Math.min(a.lat, b.lat) / CELL_DEG), la1 = Math.floor(Math.max(a.lat, b.lat) / CELL_DEG);
      const lo0 = Math.floor(Math.min(a.lon, b.lon) / CELL_DEG), lo1 = Math.floor(Math.max(a.lon, b.lon) / CELL_DEG);
      // مقطع طويل جدًا (خط في الصحراء ٢٠ كم) — نسجّله في كل خلية يمر فيها
      for (let la = la0; la <= la1; la++) for (let lo = lo0; lo <= lo1; lo++) {
        const k = `${la}:${lo}`;
        let list = grid.get(k);
        if (!list) grid.set(k, (list = []));
        list.push(seg);
      }
    }
  });
  return {
    /** مقاطع باتجاه واحد في المربعات حول النقطة (يكفي لـ ≤ ٤٠٠ م). */
    around(p) {
      const la = Math.floor(p.lat / CELL_DEG), lo = Math.floor(p.lon / CELL_DEG);
      const out = [];
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const list = grid.get(`${la + i}:${lo + j}`);
        if (list) for (const s of list) out.push(s);
      }
      return out;
    },
  };
}

const round5 = (v) => Math.round(v * 1e5) / 1e5;

/**
 * 🧮 الطرق المشتركة المؤكدة + أرقام دقة الخريطة لجزء واحد من الدولة.
 * ways: من roadWay(). يرجّع { segments, stats } — stats تنجمع بين الأجزاء (mergeStats).
 */
export function analyseShared(ways) {
  const index = buildIndex(ways);
  const segments = [];
  const stats = emptyStats();

  ways.forEach((w, wi) => {
    // 📊 التوأم: الطريق السريع المفصول له خط معاكس قريب؟
    if (w.fast && (w.dir === 1 || w.dir === -1) && w.hw !== "motorway") {
      const g = w.dir === 1 ? w.geometry : [...w.geometry].reverse();
      for (const p of samples(g, PAIR_STEP_M)) {
        stats.pairSamples++;
        const twin = index.around(p).some((s) => s.wi !== wi && dirGap(s.br, p.br) >= 180 - PARALLEL_DEG
          && pointToSeg(p, s.a, s.b) <= PAIR_M);
        if (twin) stats.pairFound++;
      }
    }
    if (!w.shared) return;
    const pts = samples(w.geometry, STEP_M);
    let run = [];
    const flush = () => {
      const len = (run.length - 1) * STEP_M;
      if (run.length >= 2 && len >= MIN_RUN_M) {
        stats.sharedM += len;
        const every = Math.round(SEGMENT_M / STEP_M);
        for (let i = 0; i + 1 < run.length; i += every) {
          const a = run[i], b = run[Math.min(i + every, run.length - 1)];
          segments.push([round5(a.lat), round5(a.lon), round5(b.lat), round5(b.lon)]);
        }
      }
      run = [];
    };
    for (const p of pts) {
      stats.candidateSamples++;
      const conflict = index.around(p).some((s) => axisGap(s.br, p.br) <= PARALLEL_DEG && pointToSeg(p, s.a, s.b) <= CONFLICT_M);
      if (conflict) { stats.conflictSamples++; flush(); continue; }
      run.push(p);
    }
    flush();
  });
  return { segments, stats };
}

export function emptyStats() {
  return { candidateSamples: 0, conflictSamples: 0, pairSamples: 0, pairFound: 0, sharedM: 0 };
}
export function mergeStats(a, b) {
  const out = { ...a };
  for (const k of Object.keys(b)) out[k] = (out[k] ?? 0) + b[k];
  return out;
}

/** 📊 الحكم على الدولة: score ≥ ٠٫٩٩ والعيّنة كافية = نشغّل. */
export function quality(stats) {
  const agreement = stats.candidateSamples ? 1 - stats.conflictSamples / stats.candidateSamples : 0;
  // دولة ما فيها طرق سريعة مفصولة كفاية: ما نقدر نقيس «التوأم» — نحكم بالاتفاق وحده
  const pairRate = stats.pairSamples >= 50 ? stats.pairFound / stats.pairSamples : null;
  const score = Math.min(agreement, pairRate ?? agreement);
  const enough = stats.candidateSamples >= MIN_SAMPLES;
  const r4 = (v) => (v === null ? null : Math.round(v * 10_000) / 10_000);
  return {
    score: r4(score),
    agreement: r4(agreement),
    pairRate: r4(pairRate),
    candidateKm: Math.round((stats.candidateSamples * STEP_M) / 1000),
    sharedKm: Math.round(stats.sharedM / 1000),
    pairSamples: stats.pairSamples,
    enough,
    enabled: enough && score >= ENABLE_SCORE,
  };
}

/** 🧩 الرقم اللي يدخل المربّع: الدقة لو الدولة نجحت (≥ ٠٫٩٩ والعيّنة كافية)، وإلا ٠ = ساكت. */
export function sharedScoreOf(q) {
  if (!q || q.enabled !== true || q.enough !== true) return 0;
  const s = Number(q.score);
  return Number.isFinite(s) && s >= ENABLE_SCORE && s <= 1 ? s : 0;
}
