// 📶 روبوت «مناطق بلا شبكة» — طرق السفر البعيدة عن العمران وعن أبراج الاتصالات.
//
// 🎯 الفائدة للسائق: قبل ما يدخل المقطع، نقول له «نزّل الخريطة وخبّر أهلك» —
//     لأن جواله ممكن يفقد الشبكة هناك.
//
// 🧭 من وين الخبر؟ من نفس خريطة OpenStreetMap اللي نحمّلها أصلًا لكل دولة —
//     بلا مفتاح، وبلا تحميل زيادة، وبلا أي تكلفة.
//
// 🤲🏻 الأمانة أولًا: ما نقدر نقيس الشبكة الحقيقية. فنحتاط ثلاث مرات قبل ما ننطق:
//     ١) المقطع بعيد عن أي مدينة أو قرية  (٢٠ كم)
//     ٢) وبعيد عن أي محطة وقود أو استراحة (١٥ كم)
//     ٣) ولو الدولة أبراجها مرسومة كفاية — بعيد عن أي برج كمان (١٢ كم)
//     ثلاثتها لازم تتحقق. إنذار كاذب يضيّع ثقة السائق، فالأفضل نسكت لما نشك.

export const SETTLEMENT_KM = 20; // 🏘️ أبعد من كذا عن أقرب عمران
export const SERVICE_KM = 15; // ⛽ وأبعد من كذا عن أقرب محطة أو استراحة
export const MAST_KM = 12; // 📡 وأبعد من كذا عن أقرب برج (لو الأبراج مرسومة)
export const MIN_MASTS = 100; // 📡 أقل عدد أبراج نعتبر عنده خريطة الدولة كافية

const EARTH_KM = 6371;
const rad = (d) => (d * Math.PI) / 180;

/** 📏 المسافة بالكيلومتر بين نقطتين على الكرة */
export function distanceKm(aLat, aLon, bLat, bLon) {
  const dLat = rad(bLat - aLat);
  const dLon = rad(bLon - aLon);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(s)));
}

const CELL = 0.25; // ~٢٧ كم — حجم مربع الفهرس
const asLatLon = (p) => (Array.isArray(p) ? { lat: p[0], lon: p[1] } : p);

/**
 * 🗂️ فهرس بسيط: نحط كل نقطة في مربعها، فبدل ما نقارن النقطة بكل الأبراج
 *    نقارنها بأبراج المربعات المجاورة فقط — أسرع بكثير وبنفس النتيجة.
 */
export function buildIndex(points) {
  const cells = new Map();
  let count = 0;
  for (const raw of points ?? []) {
    const p = asLatLon(raw);
    if (!p || !Number.isFinite(p.lat) || !Number.isFinite(p.lon)) continue;
    const key = `${Math.floor(p.lat / CELL)}:${Math.floor(p.lon / CELL)}`;
    const bucket = cells.get(key);
    if (bucket) bucket.push(p);
    else cells.set(key, [p]);
    count++;
  }
  return { cells, count };
}

/** ❓ هل يوجد أي نقطة من الفهرس داخل دائرة نصف قطرها maxKm؟ */
export function anyWithin(index, lat, lon, maxKm) {
  if (!index.count) return false;
  const latSpan = Math.ceil(maxKm / 111 / CELL);
  // 🌍 قرب القطبين خط الطول يضيق، فنوسّع عدد المربعات أفقيًا حتى نغطي نفس الكيلومترات
  const lonKm = 111 * Math.max(Math.cos(rad(lat)), 0.05);
  const lonSpan = Math.ceil(maxKm / lonKm / CELL);
  const baseLat = Math.floor(lat / CELL);
  const baseLon = Math.floor(lon / CELL);
  for (let i = -latSpan; i <= latSpan; i++) {
    for (let j = -lonSpan; j <= lonSpan; j++) {
      const bucket = index.cells.get(`${baseLat + i}:${baseLon + j}`);
      if (!bucket) continue;
      for (const p of bucket) if (distanceKm(lat, lon, p.lat, p.lon) <= maxKm) return true;
    }
  }
  return false;
}

/**
 * 📶 المقاطع اللي ننبّه عندها.
 * @param roads نقاط طرق السفر (متباعدة ~٥ كم) — [lat, lon]
 * @param masts أبراج الاتصالات   @param settlements المدن والقرى   @param services الوقود والاستراحات
 * @returns { points, useMasts, mastCount, checked }
 */
export function noSignalRoads({ roads = [], masts = [], settlements = [], services = [] } = {}) {
  const townIndex = buildIndex(settlements);
  const serviceIndex = buildIndex(services);
  const mastIndex = buildIndex(masts);
  // 📡 أبراج قليلة = خريطة الدولة ناقصة، فما نعتمد عليها ونكتفي بالبُعد عن العمران
  const useMasts = mastIndex.count >= MIN_MASTS;

  const points = [];
  for (const raw of roads) {
    const p = asLatLon(raw);
    if (!p || !Number.isFinite(p.lat) || !Number.isFinite(p.lon)) continue;
    if (anyWithin(townIndex, p.lat, p.lon, SETTLEMENT_KM)) continue;
    if (anyWithin(serviceIndex, p.lat, p.lon, SERVICE_KM)) continue;
    if (useMasts && anyWithin(mastIndex, p.lat, p.lon, MAST_KM)) continue;
    points.push([p.lat, p.lon]);
  }
  points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return { points, useMasts, mastCount: mastIndex.count, checked: roads.length };
}

/** 🏷️ السطر اللي يُكتب فوق الطبقة في الملف */
export function coverageTitle({ useMasts, mastCount }) {
  const how = useMasts
    ? `away from towns, fuel/rest stops and from any of ${mastCount} mapped masts`
    : `away from towns and fuel/rest stops (masts not mapped well enough here: ${mastCount})`;
  return `📶 Remote road stretches where the phone may lose coverage — ${how}`;
}

export default noSignalRoads;
