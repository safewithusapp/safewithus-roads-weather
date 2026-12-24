// 🔢➖ خطوط لوحات السرعة — بدل «نقطة كل ٣٠٠ م» نحفظ الشارع نفسه كخط.
//
// 👶 القصة: النقطة ما تعرف وين الشارع رايح. سيارة على طريق سريع جنبه شارع
// خدمة؟ أقرب نقطة ممكن تكون لشارع الخدمة، فيطلع رقم غلط. الخط يعرف شكل الشارع
// واتجاهه، فالخادم والجوال يقدرون يقولون «هذي لوحة شارعك أنت، باتجاهك أنت».
//
// الشكل (أرقام صحيحة، صغيرة، عشان الملف ما ينتفخ):
//   [كم/س, lat×1e5, lon×1e5, Δlat, Δlon, Δlat, Δlon, ...]
// كل Δ = فرق النقطة عن اللي قبلها ×1e5 (≈ ١ م). القطعة الواحدة ≤ ٢ كم، فهالة
// المربّع (≈ ٩ كم) تغطيها كلها من أول نقطة.
//
// بيانات خام من OpenStreetMap فقط — اختيار اللوحة نفسه في الخادم الخاص.

// صف أول رقمه 0 = طريق رئيسي ما له رقم سرعة في الخريطة (بلا لوحة معروفة).
// نحفظ منه بس اللي قريب من طريق عليه رقم، عشان الملف ما ينتفخ.

import { BigSet } from "./doorStreets.mjs";

const R = 6_371_000;
const rad = (d) => (d * Math.PI) / 180;
const SCALE = 1e5;

/** كم نسمح للخط المبسّط يبعد عن الشارع الحقيقي. */
export const SIMPLIFY_M = 8;
/** أطول قطعة (عشان هالة المربّع تغطيها). */
export const CHUNK_M = 2_000;
/** أطول ضلع واحد — أطول منه نقسمه. */
const MAX_EDGE_M = 2_000;

const distM = (a, b) => R * Math.hypot(rad(b.lat - a.lat), rad(b.lon - a.lon) * Math.cos(rad((a.lat + b.lat) / 2)));

/** بُعد النقطة p عن الضلع a→b بالمتر (تقريب محلي مسطّح — كافٍ لأمتار قليلة). */
function offLineM(p, a, b) {
  const kx = R * Math.cos(rad(a.lat)) * (Math.PI / 180);
  const ky = R * (Math.PI / 180);
  const px = (p.lon - a.lon) * kx, py = (p.lat - a.lat) * ky;
  const dx = (b.lon - a.lon) * kx, dy = (b.lat - a.lat) * ky;
  const len2 = dx * dx + dy * dy;
  if (!(len2 > 0)) return Math.hypot(px, py);
  const t = Math.max(0, Math.min(1, (px * dx + py * dy) / len2));
  return Math.hypot(px - t * dx, py - t * dy);
}

/** Douglas–Peucker بلا تكرار عميق (شارع فيه آلاف النقاط ما يكسر المكدّس). */
export function simplify(g, tolM = SIMPLIFY_M) {
  if (g.length <= 2) return g.slice();
  const keep = new Uint8Array(g.length);
  keep[0] = keep[g.length - 1] = 1;
  const stack = [[0, g.length - 1]];
  while (stack.length) {
    const [i, j] = stack.pop();
    let far = -1, farM = tolM;
    for (let k = i + 1; k < j; k++) {
      const m = offLineM(g[k], g[i], g[j]);
      if (m > farM) { farM = m; far = k; }
    }
    if (far >= 0) {
      keep[far] = 1;
      stack.push([i, far], [far, j]);
    }
  }
  return g.filter((_, k) => keep[k]);
}

/** خط مبسّط ← قطع كل وحدة ≤ CHUNK_M (القطع المتتالية تتشارك نقطة الوصل). */
export function chunks(g, maxM = CHUNK_M) {
  // ضلع أطول من الحد = نضيف نقاط بالنص
  const pts = [g[0]];
  for (let i = 1; i < g.length; i++) {
    const d = distM(g[i - 1], g[i]);
    const n = Math.ceil(d / MAX_EDGE_M);
    for (let k = 1; k < n; k++) {
      const t = k / n;
      pts.push({ lat: g[i - 1].lat + (g[i].lat - g[i - 1].lat) * t, lon: g[i - 1].lon + (g[i].lon - g[i - 1].lon) * t });
    }
    pts.push(g[i]);
  }
  const out = [];
  let cur = [pts[0]], len = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = distM(pts[i - 1], pts[i]);
    if (len + d > maxM && cur.length > 1) {
      out.push(cur);
      cur = [pts[i - 1]];
      len = 0;
    }
    cur.push(pts[i]);
    len += d;
  }
  if (cur.length > 1) out.push(cur);
  return out;
}

/** قطعة ← صف أرقام صحيحة. */
export function encode(chunk, kmh) {
  const row = [kmh];
  let pla = 0, plo = 0;
  chunk.forEach((p, i) => {
    const la = Math.round(p.lat * SCALE), lo = Math.round(p.lon * SCALE);
    if (i === 0) row.push(la, lo);
    else row.push(la - pla, lo - plo);
    pla = la; plo = lo;
  });
  return row;
}

/** صف ← أضلاع [lat1, lon1, lat2, lon2, km/h] (نفس فكّ الخادم). */
export function decode(row) {
  const kmh = row[0];
  const out = [];
  if (!Array.isArray(row) || row.length < 5 || (row.length - 1) % 2) return out;
  let la = row[1], lo = row[2];
  for (let i = 3; i < row.length; i += 2) {
    const la2 = la + row[i], lo2 = lo + row[i + 1];
    out.push([la / SCALE, lo / SCALE, la2 / SCALE, lo2 / SCALE, kmh]);
    la = la2; lo = lo2;
  }
  return out;
}

/**
 * طرق عليها لوحة ← صفوف خطوط. `parse` = دالة قراءة maxspeed (نفس اللي للنقاط).
 * صفوف مكررة (نفس الشارع في جزئين من الخريطة) تنحذف.
 */
export function speedLineRows(ways, parse) {
  const out = [];
  const seen = new Set();
  for (const { geometry: g, tags } of ways) {
    const kmh = parse(tags?.maxspeed);
    if (!kmh || !g || g.length < 2) continue;
    for (const c of chunks(simplify(g))) {
      const row = encode(c, kmh);
      if (row.length < 5) continue;
      const k = row.join(",");
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(row);
    }
  }
  return out;
}

/** خانة ≈ ١١١ م — «قريب» = نفس الخانة أو اللي حولها. */
const NEAR_CELLS_PER_DEG = 1_000;
const STEP_M = 50;
const cellKey = (i, j) => (i + 90_000) * 400_000 + (j + 200_000);

/** يمر على خانات القطعة كل ~٥٠ م. لو `visit` رجّعت true يوقف. */
function walkCells(row, visit) {
  for (const [la1, lo1, la2, lo2] of decode(row)) {
    const n = Math.max(1, Math.ceil(distM({ lat: la1, lon: lo1 }, { lat: la2, lon: lo2 }) / STEP_M));
    for (let k = 0; k <= n; k++) {
      const la = la1 + ((la2 - la1) * k) / n, lo = lo1 + ((lo2 - lo1) * k) / n;
      if (visit(Math.floor(la * NEAR_CELLS_PER_DEG), Math.floor(lo * NEAR_CELLS_PER_DEG))) return true;
    }
  }
  return false;
}

/** طرق رئيسية بلا رقم في الخريطة ← صفوف أول رقمها 0، والقريب من `signedRows` بس. */
export function plainLineRows(ways, signedRows, parse) {
  if (!signedRows.length || !ways.length) return [];
  const cells = new BigSet();
  for (const r of signedRows) walkCells(r, (i, j) => { cells.add(cellKey(i, j)); return false; });
  const near = (i, j) => {
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (cells.has(cellKey(i + a, j + b))) return true;
    return false;
  };
  const out = [];
  for (const { geometry: g, tags } of ways) {
    if (parse(tags?.maxspeed) || !g || g.length < 2) continue;
    for (const c of chunks(simplify(g))) {
      const row = encode(c, 0);
      if (row.length >= 5 && walkCells(row, near)) out.push(row);
    }
  }
  return out;
}

/** ملف ثقيل؟ نبسّط الصفوف أكثر (تسامح أكبر) بدل ما نخسر الطبقة. */
export function coarsen(rows, tolM) {
  const out = [];
  for (const row of rows) {
    const segs = decode(row);
    if (!segs.length) continue;
    const g = [{ lat: segs[0][0], lon: segs[0][1] }, ...segs.map((s) => ({ lat: s[2], lon: s[3] }))];
    const r = encode(simplify(g, tolM), row[0]);
    if (r.length >= 5) out.push(r);
  }
  return out;
}

/** نص ملف data/<cc>/speedLines.json — صف في كل سطر (فرق git يبقى مقروء). */
export function linesFile(rows, where) {
  return `{"v":1,"about":"Speed-limit lines (OSM maxspeed) on main roads in ${where}. Row = [km/h (0 = no number on the map), lat*1e5, lon*1e5, dLat, dLon, ...]. Data (c) OpenStreetMap contributors, ODbL.","rows":[\n${rows.map((r) => JSON.stringify(r)).join(",\n")}\n]}\n`;
}

/** أكبر ملف نرضاه (GitHub يرفض فوق ١٠٠ ميجا). */
export const MAX_FILE_BYTES = 90_000_000;
