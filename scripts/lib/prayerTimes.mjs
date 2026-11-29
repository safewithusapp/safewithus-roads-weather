// 🕌 حاسبة مواقيت الصلاة — فلك خالص، بدون إنترنت ولا مفاتيح.
//
// المعادلات: موقع الشمس (NOAA) ← زاوية الشمس تحت الأفق ← الوقت.
// نفس الحساب يستعمله الخادم، فلا يختلف وقت الجوال عن وقت الخادم أبدًا.

const D2R = Math.PI / 180, R2D = 180 / Math.PI;
const sin = (d) => Math.sin(d * D2R);
const cos = (d) => Math.cos(d * D2R);
const tan = (d) => Math.tan(d * D2R);
const asin = (x) => Math.asin(x) * R2D;
const acos = (x) => Math.acos(x) * R2D;
const atan2 = (y, x) => Math.atan2(y, x) * R2D;
const acot = (x) => atan2(1, x);
const fix = (a, n) => { a -= n * Math.floor(a / n); return a < 0 ? a + n : a; };

/** اليوم اليولياني لتاريخ ميلادي (UTC) */
export function julianDay(year, month, day) {
  if (month <= 2) { year -= 1; month += 12; }
  const A = Math.floor(year / 100);
  const B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (year + 4716)) + Math.floor(30.6001 * (month + 1)) + day + B - 1524.5;
}

/** ميل الشمس (declination) ومعادلة الزمن (equation of time) لليوم */
export function sunPosition(jd) {
  const d = jd - 2451545.0;
  const g = fix(357.529 + 0.98560028 * d, 360);   // الشذوذ المتوسط
  const q = fix(280.459 + 0.98564736 * d, 360);   // الطول المتوسط
  const L = fix(q + 1.915 * sin(g) + 0.020 * sin(2 * g), 360); // الطول الظاهري
  const e = 23.439 - 0.00000036 * d;              // ميل محور الأرض
  const RA = fix(atan2(cos(e) * sin(L), cos(L)) / 15, 24);
  return { decl: asin(sin(e) * sin(L)), eqt: q / 15 - RA };
}

/** نصف قوس النهار لزاوية شمس معيّنة تحت الأفق — null إذا الشمس ما توصلها (قطبي) */
function hourAngle(angle, lat, decl) {
  const x = (-sin(angle) - sin(decl) * sin(lat)) / (cos(decl) * cos(lat));
  return x > 1 || x < -1 ? null : acos(x) / 15;
}

/** زاوية العصر حسب المذهب: ظل المثل (1) أو ظل المثلين (2) */
function asrHourAngle(shadow, lat, decl) {
  const angle = -acot(shadow + tan(Math.abs(lat - decl)));
  return hourAngle(angle, lat, decl);
}

const hhmm = (h) => {
  if (h == null) return null;
  const t = fix(h + 0.5 / 60, 24); // تقريب لأقرب دقيقة
  return `${String(Math.floor(t)).padStart(2, "0")}:${String(Math.floor((t - Math.floor(t)) * 60)).padStart(2, "0")}`;
};

/**
 * مواقيت الصلاة لمكان ويوم.
 * @param {{lat:number, lon:number, date:Date, tz:number, method:object, ramadan?:boolean}} o
 *   tz = فرق المنطقة الزمنية بالساعات (السعودية +3)
 * @returns {{fajr,sunrise,dhuhr,asr,maghrib,isha}} نصوص "HH:MM" بالتوقيت المحلي
 */
export function prayerTimes({ lat, lon, date, tz, method, ramadan = false }) {
  // 🧭 أقرب البلاد: فوق ~٦٥° قد لا تغيب الشمس أو لا تشرق أصلًا (شمس منتصف الليل / الليل القطبي).
  // القاعدة الفقهية: يُؤخذ بتوقيت أقرب بلد تنتظم فيه الأوقات — نستعمل خط العرض 48° بنفس الطول.
  if (Math.abs(lat) > 48) {
    const { decl } = sunPosition(julianDay(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate()));
    const needed = [0.833, method.fajrAngle, method.ishaAngle].filter((a) => a != null);
    const broken = needed.some((a) => hourAngle(a, lat, decl) == null) || asrHourAngle(method.asrShadow ?? 1, lat, decl) == null;
    if (broken) return prayerTimes({ lat: Math.sign(lat) * 48, lon, date, tz, method, ramadan });
  }
  const jd = julianDay(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate()) - lon / (15 * 24);
  const { decl, eqt } = sunPosition(jd);
  const dhuhr = 12 + tz - lon / 15 - eqt;

  const before = (a) => { const t = hourAngle(a, lat, decl); return t == null ? null : dhuhr - t; };
  const after = (a) => { const t = hourAngle(a, lat, decl); return t == null ? null : dhuhr + t; };

  const sunrise = before(0.833);
  let maghrib = after(method.maghribAngle ?? 0.833);
  let fajr = before(method.fajrAngle);
  const asrT = asrHourAngle(method.asrShadow ?? 1, lat, decl);
  const asr = asrT == null ? null : dhuhr + asrT;

  let isha = method.ishaMinutes != null
    ? (maghrib == null ? null : maghrib + (ramadan ? (method.ishaMinutesRamadan ?? method.ishaMinutes) : method.ishaMinutes) / 60)
    : after(method.ishaAngle);

  // 🌍 خطوط العرض العالية: لو الشمس ما نزلت للزاوية، نقسم الليل (منتصف الليل الشرعي)
  if (method.highLatRule === "middleOfNight" && sunrise != null && maghrib != null) {
    const night = 24 - (maghrib - sunrise);
    if (fajr == null || sunrise - fajr > night / 2) fajr = sunrise - night / 2;
    if (isha == null || isha - maghrib > night / 2) isha = maghrib + night / 2;
  }

  return { fajr: hhmm(fajr), sunrise: hhmm(sunrise), dhuhr: hhmm(dhuhr), asr: hhmm(asr), maghrib: hhmm(maghrib), isha: hhmm(isha) };
}

export default prayerTimes;
