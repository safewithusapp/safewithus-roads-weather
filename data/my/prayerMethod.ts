// 🕌⏰ طريقة حساب مواقيت الصلاة — MY
// يولّده scripts/prayer.mjs تلقائيًا. لا تعدّله يدويًا.
// الزوايا بالدرجات تحت الأفق · asrShadow: 1 = ظل المثل، 2 = ظل المثلين.

export const PRAYER_METHOD = {
  "country": "MY",
  "name": "جنوب شرق آسيا",
  "nameEn": "Southeast Asia",
  "fajrAngle": 20,
  "ishaAngle": 18,
  "maghribAngle": 0.833,
  "asrShadow": 1,
  "highLatRule": "middleOfNight"
} as const;

export default PRAYER_METHOD;
