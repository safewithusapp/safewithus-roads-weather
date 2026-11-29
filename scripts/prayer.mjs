#!/usr/bin/env node
// 🕌⏰ روبوت مواقيت الصلاة على الطريق
//
// كل دولة لها جهة رسمية تحدد زوايا الفجر والعشاء ومذهب العصر.
// هذا الفرق لا يُحسب رياضيًا — لازم جدول. الروبوت يكتب لكل دولة ملفها.
//
//   node scripts/prayer.mjs all      ← يكتب كل دول plan.json دفعة وحدة
//   node scripts/prayer.mjs <CC>     ← دولة وحدة
//   node scripts/prayer.mjs --test   ← يتأكد من صحة الحساب قبل أي شي
//
// 🔌 بدون إنترنت، بدون مفاتيح، أقل من ثانية.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { prayerTimes } from "./lib/prayerTimes.mjs";

// 📜 الطرق المعروفة — كل واحدة جهة رسمية معتمدة
const METHODS = {
  ummAlQura:  { name: "أم القرى",            nameEn: "Umm al-Qura",        fajrAngle: 18.5, ishaMinutes: 90, ishaMinutesRamadan: 120 },
  gulf90:     { name: "الخليج",               nameEn: "Gulf",               fajrAngle: 18,   ishaMinutes: 90 },
  egypt:      { name: "الهيئة المصرية",        nameEn: "Egyptian Authority", fajrAngle: 19.5, ishaAngle: 17.5 },
  karachi:    { name: "جامعة كراتشي",          nameEn: "Karachi",            fajrAngle: 18,   ishaAngle: 18 },
  mwl:        { name: "رابطة العالم الإسلامي", nameEn: "Muslim World League", fajrAngle: 18,  ishaAngle: 17 },
  isna:       { name: "إسنا (أمريكا الشمالية)", nameEn: "ISNA",              fajrAngle: 15,   ishaAngle: 15 },
  dubai:      { name: "دائرة الأوقاف بدبي",     nameEn: "Dubai",              fajrAngle: 18.2, ishaAngle: 18.2 },
  kuwait:     { name: "الأوقاف الكويتية",       nameEn: "Kuwait",             fajrAngle: 18,   ishaAngle: 17.5 },
  tehran:     { name: "جامعة طهران",           nameEn: "Tehran",             fajrAngle: 17.7, ishaAngle: 14, maghribAngle: 4.5 },
  singapore:  { name: "مجلس سنغافورة",         nameEn: "MUIS Singapore",     fajrAngle: 20,   ishaAngle: 18 },
  seAsia:     { name: "جنوب شرق آسيا",         nameEn: "Southeast Asia",     fajrAngle: 20,   ishaAngle: 18 },
  turkey:     { name: "الديانة التركية",        nameEn: "Diyanet Türkiye",    fajrAngle: 18,   ishaAngle: 17 },
  morocco:    { name: "الأوقاف المغربية",       nameEn: "Morocco",            fajrAngle: 19,   ishaAngle: 17 },
  russia:     { name: "الإدارة الروحية الروسية", nameEn: "Russia",            fajrAngle: 16,   ishaAngle: 15 },
};

// 🗺️ الدولة ← طريقتها الرسمية (الباقي: رابطة العالم الإسلامي)
const BY_COUNTRY = {
  SA: "ummAlQura", QA: "gulf90", BH: "gulf90", OM: "gulf90", YE: "ummAlQura",
  AE: "dubai", KW: "kuwait", IR: "tehran", TR: "turkey", RU: "russia",
  EG: "egypt", SD: "egypt", LY: "egypt", SY: "egypt", IQ: "egypt",
  PK: "karachi", IN: "karachi", BD: "karachi", AF: "karachi", LK: "karachi", NP: "karachi",
  US: "isna", CA: "isna", MX: "isna",
  SG: "singapore", MY: "seAsia", ID: "seAsia", BN: "seAsia", TH: "seAsia", PH: "seAsia",
  MA: "morocco", DZ: "morocco", TN: "morocco", MR: "morocco",
};

// 🕌 دول تعتمد مذهب ظل المثلين في العصر رسميًا
const HANAFI_ASR = new Set(["PK", "IN", "BD", "AF"]);

function methodFor(cc) {
  const base = METHODS[BY_COUNTRY[cc] ?? "mwl"];
  return {
    country: cc,
    ...base,
    maghribAngle: base.maghribAngle ?? 0.833,
    asrShadow: HANAFI_ASR.has(cc) ? 2 : 1,
    highLatRule: "middleOfNight", // 🌍 يُطبَّق فقط لو الشمس ما نزلت للزاوية (الشمال البعيد)
  };
}

function writeCountry(cc) {
  const m = methodFor(cc);
  const dir = `data/${cc.toLowerCase()}`;
  mkdirSync(dir, { recursive: true });
  const body = `// 🕌⏰ طريقة حساب مواقيت الصلاة — ${cc}
// يولّده scripts/prayer.mjs تلقائيًا. لا تعدّله يدويًا.
// الزوايا بالدرجات تحت الأفق · asrShadow: 1 = ظل المثل، 2 = ظل المثلين.

export const PRAYER_METHOD = ${JSON.stringify(m, null, 2)} as const;

export default PRAYER_METHOD;
`;
  writeFileSync(`${dir}/prayerMethod.ts`, body);
  return m;
}

// 🧪 فحص الصحة: مكة المكرمة بطريقة أم القرى — نتحقق قبل ما نكتب أي شي
function selfTest() {
  const t = prayerTimes({ lat: 21.4225, lon: 39.8262, date: new Date(Date.UTC(2026, 0, 15)), tz: 3, method: methodFor("SA") });
  const want = { fajr: "05:38", sunrise: "07:01", dhuhr: "12:30", asr: "15:39", maghrib: "17:58", isha: "19:28" };
  const bad = Object.keys(want).filter((k) => {
    const [a, b] = [t[k], want[k]].map((s) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3)));
    return Math.abs(a - b) > 3; // نسمح بفرق ٣ دقائق عن التقويم المنشور
  });
  if (bad.length) { console.error(`❌ فحص مكة فشل: ${bad.map((k) => `${k}=${t[k]} (المتوقع ${want[k]})`).join(", ")}`); return false; }
  console.error(`🧪 فحص مكة ✅ ${Object.entries(t).map(([k, v]) => `${k} ${v}`).join(" · ")}`);
  return true;
}

const arg = (process.argv[2] ?? "").toUpperCase();
if (arg === "--TEST") process.exit(selfTest() ? 0 : 1);
if (!arg) { console.error("الاستعمال: node scripts/prayer.mjs all | <CC>"); process.exit(1); }
if (!selfTest()) { console.log("STATUS=FAILED"); process.exit(0); }

const list = (arg === "ALL" || arg === "WORLD")
  ? JSON.parse(readFileSync("plan.json", "utf8")).rings.flat()
  : [arg];
const tally = {};
for (const c of list) { const m = writeCountry(c); tally[m.name] = (tally[m.name] ?? 0) + 1; }
console.error(`🕌 ${list.length} دولة: ${Object.entries(tally).sort((a, b) => b[1] - a[1]).map(([n, k]) => `${n} ${k}`).join(" · ")}`);
console.log("STATUS=DONE");
