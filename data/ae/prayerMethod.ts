// 🕌⏰ طريقة حساب مواقيت الصلاة — AE
// يولّده scripts/prayer.mjs تلقائيًا. لا تعدّله يدويًا.
// الزوايا بالدرجات تحت الأفق · asrShadow: 1 = ظل المثل، 2 = ظل المثلين.

export const PRAYER_METHOD = {
  "country": "AE",
  "name": "دائرة الأوقاف بدبي",
  "nameEn": "Dubai",
  "fajrAngle": 18.2,
  "ishaAngle": 18.2,
  "maghribAngle": 0.833,
  "asrShadow": 1,
  "highLatRule": "middleOfNight"
} as const;

export default PRAYER_METHOD;
