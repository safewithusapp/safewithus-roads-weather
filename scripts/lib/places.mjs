// 🏗️ سجلّ روبوتات الأماكن — كل روبوت له كتلته وشارته ومخرجه.
//
// ليش في ملف واحد؟ 📦 خريطة الدولة تحميلها ٢٥٨ ميجا. لو كل روبوت حمّلها لحاله
// صار ١٠ تحميلات بدل واحد — بطء وخطر حظر من المصدر المجاني. فالتحميل مشترك،
// والقراءة لكل روبوت منفصلة تمامًا: كتلته هنا، ومخرجه باسمه في roadExtras.ts.
//
// ➕ روبوت جديد: أضف كتلة هنا فقط — الفلاتر والمخرج والشارة تنضم تلقائيًا.

/** طرق السفر الرئيسية — نهتم بما عليها فقط */
const MAIN = new Set(["motorway", "trunk", "primary", "secondary"]);

export const PLACES = [
  {
    id: "chargers", icon: "🔋", name: "الشواحن الكهربائية",
    constName: "EV_CHARGERS", title: "🔋 Electric-vehicle charging stations",
    filters: ["nwr/amenity=charging_station"],
    onObject: (t) => t.amenity === "charging_station",
  },
  {
    id: "borders", icon: "🛂", name: "المنافذ الحدودية",
    constName: "BORDER_CROSSINGS", title: "🛂 Border crossings and control posts",
    filters: ["nwr/barrier=border_control", "nwr/amenity=border_control"],
    onObject: (t) => t.barrier === "border_control" || t.amenity === "border_control",
  },
  {
    id: "bridges", icon: "🌉", name: "الجسور",
    constName: "BRIDGES", title: "🌉 Bridge entrances on main roads",
    filters: [], // يقرأ من طبقة الطرق نفسها — ما يحتاج فلتر زيادة
    thin: "fine", // الجسور كثيرة — نقطة كل ~٥٥٠ م
    onWay: (t) => (MAIN.has(t.highway) && t.bridge && t.bridge !== "no" ? "start" : null),
  },
  {
    id: "roadworks", icon: "🚧", name: "أعمال الطرق",
    constName: "ROADWORKS", title: "🚧 Roads under construction (OSM base — drivers' reports are the live source)",
    filters: ["w/highway=construction", "w/construction"],
    thin: "fine",
    onWay: (t) => (t.highway === "construction" || (t.construction && MAIN.has(t.highway)) ? "start" : null),
  },
];

/** كل فلاتر الروبوتات مجموعة لأوزميوم */
export const placeFilters = () => PLACES.flatMap((p) => p.filters);

/** صناديق فاضية — صندوق لكل روبوت */
export const emptyPlaces = () => Object.fromEntries(PLACES.map((p) => [p.id, []]));

/**
 * يعرض الكائن على كل روبوت؛ اللي يناسبه ياخذه.
 * @param o الكائن  @param t وسومه  @param bag صناديق الروبوتات
 * @param centre دالة ترجع مركز الكائن  @param geometry نقاط الطريق (للطرق فقط)
 */
export function collectPlaces(o, t, bag, centre, geometry) {
  for (const p of PLACES) {
    if (p.onObject?.(t, o)) { const c = centre(); if (c) bag[p.id].push(c); continue; }
    if (p.onWay && geometry?.length) { const how = p.onWay(t, o); if (how === "start") bag[p.id].push(geometry[0]); }
  }
}
