// 🎖️ دفتر الشارات — إيموجي واسم كل روبوت في مكان واحد.
//
// أي روبوت جديد: يُسجَّل هنا أولًا، فتظهر شارته تلقائيًا في:
//   · أسماء التشغيل في GitHub Actions   · progress.md   · سجلّات القائد
// ✅ = مبني وشغّال · 🧱 = مخطَّط له

export const JOBS = {
  // ===== 🧱 الأساس (مبني) =====
  osm:      { icon: "🗺️",  name: "الطرق والطبقات",      built: true },
  weather:  { icon: "🌦️",  name: "تاريخ الطقس",          built: true },
  dust:     { icon: "🌪️",  name: "الغبار",               built: true },
  dustgrid: { icon: "🌍",  name: "شبكة غبار العالم",     built: true, world: true },
  slopes:   { icon: "📐",  name: "المنحدرات",            built: true },
  prayer:   { icon: "🕌⏰", name: "مواقيت الصلاة",        built: true, world: true },

  // ===== 🧱 القادمة (اختيار عامر — ٢٩ نوفمبر ٢٠٢٦) =====
  forecast:    { icon: "🌫️", name: "طريقك بكرة" },
  afterRain:   { icon: "🌧️", name: "بعد المطر" },
  sands:       { icon: "🏜️", name: "الرمال الزاحفة" },
  tyreHeat:    { icon: "🛞", name: "حرارة الإطارات" },
  restStop:    { icon: "🕌", name: "الاستراحة الجاية" },
  emergency:   { icon: "🏥", name: "الطوارئ" },
  chargers:    { icon: "🔋", name: "الشواحن الكهربائية" },
  borders:     { icon: "🛂", name: "المنافذ الحدودية" },
  noSignal:    { icon: "📶", name: "مناطق بلا شبكة" },
  dirtRoads:   { icon: "🛤️", name: "الطرق الترابية" },
  bridges:     { icon: "🌉", name: "الجسور والأنفاق" },
  mountain:    { icon: "⛰️", name: "الطرق الجبلية" },
  roadworks:   { icon: "🚧", name: "أعمال الطرق" },
  saher:       { icon: "🚦", name: "ساهر" },
  trafficLaws: { icon: "⚖️", name: "قوانين المرور" },
  crashes:     { icon: "📸", name: "الحوادث" },
  silentGuard: { icon: "🛡️", name: "الحارس الصامت" },
  dataChecker: { icon: "🧪", name: "فاحص البيانات" },
};

/** شارة المهمة: 🕌⏰ أو ⚙️ لو ما كانت مسجّلة */
export const icon = (job) => JOBS[job]?.icon ?? "⚙️";
/** اسم المهمة بالعربي */
export const label = (job) => JOBS[job]?.name ?? job;
/** الشارة + الاسم معًا */
export const badge = (job) => `${icon(job)} ${label(job)}`;

export default JOBS;
