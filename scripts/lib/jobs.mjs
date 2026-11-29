// 🎖️ دفتر الشارات — إيموجي واسم كل روبوت في مكان واحد.
//
// أي روبوت جديد: يُسجَّل هنا أولًا، فتظهر شارته تلقائيًا في:
//   · أسماء التشغيل في GitHub Actions   · progress.md   · سجلّات القائد
// ✅ = مبني وشغّال · 🧱 = مخطَّط له
// via = يقرأ من تحميل روبوت ثاني · minVer = ما يُحسب إلا بعد إعادة مسح الخرائط بهذي النسخة

export const JOBS = {
  // ===== 🧱 الأساس (مبني) =====
  osm:      { icon: "🗺️",  name: "الطرق والطبقات",      built: true },
  weather:  { icon: "🌦️",  name: "تاريخ الطقس",          built: true },
  dust:     { icon: "🌪️",  name: "الغبار",               built: true },
  dustgrid: { icon: "🌍",  name: "شبكة غبار العالم",     built: true, world: true },
  slopes:   { icon: "📐",  name: "المنحدرات",            built: true },
  prayer:   { icon: "🕌⏰", name: "مواقيت الصلاة",        built: true, world: true },
  checker:  { icon: "🧪", name: "فاحص البيانات",        built: true, world: true },
  guard:    { icon: "🛡️", name: "الحارس الصامت",       built: true, world: true },

  // ===== 🏗️ روبوتات الأماكن (مبنية — تقرأ من تحميل الخرائط نفسه، كتلة كل واحد في lib/places.mjs) =====
  restStop:  { icon: "🕌", name: "الاستراحة الجاية",   built: true, via: "osm", out: "REST_AREAS" },
  emergency: { icon: "🏥", name: "الطوارئ",            built: true, via: "osm", out: "HOSPITALS" },
  mountain:  { icon: "⛰️", name: "الطرق الجبلية",      built: true, via: "osm", out: "MOUNTAIN_PASSES" },
  dirtRoads: { icon: "🛤️", name: "الطرق الترابية",     built: true, via: "osm", out: "UNPAVED_ROADS" },
  saher:     { icon: "🚦", name: "ساهر",               built: true, via: "osm", out: "SPEED_CAMERAS" },
  chargers:  { icon: "🔋", name: "الشواحن الكهربائية", built: true, via: "osm", minVer: 2, out: "EV_CHARGERS" },
  borders:   { icon: "🛂", name: "المنافذ الحدودية",   built: true, via: "osm", minVer: 2, out: "BORDER_CROSSINGS" },
  bridges:   { icon: "🌉", name: "الجسور والأنفاق",    built: true, via: "osm", minVer: 2, out: "BRIDGES" },
  roadworks: { icon: "🚧", name: "أعمال الطرق",        built: true, via: "osm", minVer: 2, out: "ROADWORKS" },
  sands:     { icon: "🏜️", name: "الرمال الزاحفة",     built: true, via: "osm", minVer: 2, out: "SAND_AREAS" },
  crashes:   { icon: "📸", name: "الحوادث",            built: true, via: "reports", out: "بلاغات السائقين" },

  // ===== 🧱 القادمة =====
  forecast:    { icon: "🌫️", name: "طريقك بكرة" },
  afterRain:   { icon: "🌧️", name: "بعد المطر" },
  tyreHeat:    { icon: "🛞", name: "حرارة الإطارات" },
  noSignal:    { icon: "📶", name: "مناطق بلا شبكة" },
  trafficLaws: { icon: "⚖️", name: "قوانين المرور" },
};

/** شارة المهمة: 🕌⏰ أو ⚙️ لو ما كانت مسجّلة */
export const icon = (job) => JOBS[job]?.icon ?? "⚙️";
/** اسم المهمة بالعربي */
export const label = (job) => JOBS[job]?.name ?? job;
/** الشارة + الاسم معًا */
export const badge = (job) => `${icon(job)} ${label(job)}`;

export default JOBS;
