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
  laws:     { icon: "⚖️", name: "قوانين المرور",        built: true, world: true },
  tiles:    { icon: "🧩", name: "المربّعات",             built: true, out: "tiles/<cc>/" },

  // ===== 🌦️ الطقس المباشر — ثلاثتهم من جدول roadLive.ts نفسه (lib ليس لهم: scripts/live.mjs) =====
  live:        { icon: "🌦️", name: "الطقس المباشر",      built: true, out: "ROAD_LIVE" },
  forecast:    { icon: "🌫️", name: "طريقك بكرة",         built: true, via: "live", out: "ROAD_LIVE" },
  afterRain:   { icon: "🌧️", name: "بعد المطر",          built: true, via: "live", out: "ROAD_LIVE" },
  tyreHeat:    { icon: "🛞", name: "حرارة الإطارات",     built: true, via: "live", out: "ROAD_LIVE" },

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
  noSignal:  { icon: "📶", name: "مناطق بلا شبكة",    built: true, via: "osm", minVer: 3, out: "NO_SIGNAL_ROADS" },
  doors:     { icon: "🚪", name: "شوارع الأحياء رايح جاي", built: true, via: "osm", minVer: 6, out: "DOOR_CELLS" },
};

/** شارة المهمة: 🕌⏰ أو ⚙️ لو ما كانت مسجّلة */
export const icon = (job) => JOBS[job]?.icon ?? "⚙️";
/** اسم المهمة بالعربي */
export const label = (job) => JOBS[job]?.name ?? job;
/** الشارة + الاسم معًا */
export const badge = (job) => `${icon(job)} ${label(job)}`;

export default JOBS;
