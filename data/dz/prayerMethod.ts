// 🕌⏰ طريقة حساب مواقيت الصلاة — DZ
// يولّده scripts/prayer.mjs تلقائيًا. لا تعدّله يدويًا.
// الزوايا بالدرجات تحت الأفق · asrShadow: 1 = ظل المثل، 2 = ظل المثلين.

export const PRAYER_METHOD = {
  "country": "DZ",
  "name": "الأوقاف المغربية",
  "nameEn": "Morocco",
  "fajrAngle": 19,
  "ishaAngle": 17,
  "maghribAngle": 0.833,
  "asrShadow": 1,
  "highLatRule": "middleOfNight"
} as const;

export default PRAYER_METHOD;
