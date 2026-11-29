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
    id: "sands", icon: "🏜️", name: "الرمال الزاحفة",
    constName: "SAND_AREAS", title: "🏜️ Sandy areas where dunes creep onto roads (~5 km cells)",
    filters: ["nwr/natural=sand", "nwr/natural=dune", "nwr/surface=sand"],
    // نأخذ كل شكل رملي كاملًا ثم نلخّصه لمربعات ~٥ كم — الخادم يشوف هل سائقه داخل مربع رملي
    onShape: (t) => (t.natural === "sand" || t.natural === "dune" || t.surface === "sand" ? "all" : null),
    thin: "coarse",
  },
  {
    id: "bridges", icon: "🌉", name: "الجسور",
    constName: "BRIDGES", title: "🌉 Bridge entrances on main roads",
    filters: [], // يقرأ من طبقة الطرق نفسها — ما يحتاج فلتر زيادة
    thin: "fine", // الجسور كثيرة — نقطة كل ~٥٥٠ م
    onShape: (t) => (MAIN.has(t.highway) && t.bridge && t.bridge !== "no" ? "start" : null),
  },
  // 📶 كتلتا «مناطق بلا شبكة» — داخليّتان (internal): تُجمع ولا تُكتب في الملف،
  //    لأن السائق ما يحتاج أبراج ولا قرى — يحتاج النتيجة: وين ممكن تروح الشبكة.
  //    الحساب نفسه في scripts/lib/coverage.mjs
  {
    id: "masts", icon: "📡", name: "أبراج الاتصالات", internal: true,
    constName: "COMM_MASTS", title: "📡 Mobile-phone masts (internal)",
    filters: [
      "nwr/man_made=mast", "nwr/man_made=tower", "nwr/man_made=communications_tower",
      "nwr/man_made=antenna",
    ], // 🛡️ ما نستخدم فلتر فيه نقطتين (communication:mobile_phone) — لو رفضه أوزميوم تعطّل مسح كل الدول؛ والبرج يجينا أصلًا من man_made
    onObject: (t) =>
      t["communication:mobile_phone"] === "yes" ||
      t.man_made === "communications_tower" ||
      ((t.man_made === "mast" || t.man_made === "tower" || t.man_made === "antenna") &&
        (t["tower:type"] === "communication" || t["tower:type"] === "antenna" ||
          t.communication !== undefined || t["communication:mobile_phone"] !== undefined)),
  },
  {
    id: "settlements", icon: "🏘️", name: "العمران", internal: true,
    constName: "SETTLEMENTS", title: "🏘️ Cities, towns and villages (internal)",
    filters: ["nwr/place=city", "nwr/place=town", "nwr/place=village", "nwr/place=hamlet"],
    onObject: (t) =>
      t.place === "city" || t.place === "town" || t.place === "village" || t.place === "hamlet",
  },
  {
    id: "roadworks", icon: "🚧", name: "أعمال الطرق",
    constName: "ROADWORKS", title: "🚧 Roads under construction (OSM base — drivers' reports are the live source)",
    filters: ["w/highway=construction", "w/construction"],
    thin: "fine",
    onShape: (t) => (t.highway === "construction" || (t.construction && MAIN.has(t.highway)) ? "start" : null),
  },
];

/** كل فلاتر الروبوتات مجموعة لأوزميوم */
export const placeFilters = () => PLACES.flatMap((p) => p.filters);

/** صناديق فاضية — صندوق لكل روبوت */
export const emptyPlaces = () => Object.fromEntries(PLACES.map((p) => [p.id, []]));

/**
 * يعرض الكائن على كل روبوت؛ اللي يناسبه ياخذه.
 * @param o الكائن  @param t وسومه  @param bag صناديق الروبوتات
 * @param centre دالة ترجع مركز الكائن  @param geom دالة كسولة ترجع نقاط الشكل
 */
export function collectPlaces(o, t, bag, centre, geom) {
  for (const p of PLACES) {
    if (p.onObject?.(t, o)) { const c = centre(); if (c) bag[p.id].push(c); continue; }
    if (!p.onShape) continue;
    const how = p.onShape(t, o);
    if (!how) continue;
    const g = geom?.(); // 🪶 الهندسة تُحسب فقط لمن يطلبها
    if (!g?.length) continue;
    if (how === "start") bag[p.id].push(g[0]);
    else for (const pt of g) bag[p.id].push(pt);
  }
}
