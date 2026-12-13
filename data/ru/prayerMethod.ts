// 🕌⏰ طريقة حساب مواقيت الصلاة — RU
// يولّده scripts/prayer.mjs تلقائيًا. لا تعدّله يدويًا.
// الزوايا بالدرجات تحت الأفق · asrShadow: 1 = ظل المثل، 2 = ظل المثلين.

export const PRAYER_METHOD = {
  "country": "RU",
  "name": "الإدارة الروحية الروسية",
  "nameEn": "Russia",
  "fajrAngle": 16,
  "ishaAngle": 15,
  "maghribAngle": 0.833,
  "asrShadow": 1,
  "highLatRule": "middleOfNight"
} as const;

export default PRAYER_METHOD;
