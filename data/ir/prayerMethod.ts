// 🕌⏰ طريقة حساب مواقيت الصلاة — IR
// يولّده scripts/prayer.mjs تلقائيًا. لا تعدّله يدويًا.
// الزوايا بالدرجات تحت الأفق · asrShadow: 1 = ظل المثل، 2 = ظل المثلين.

export const PRAYER_METHOD = {
  "country": "IR",
  "name": "جامعة طهران",
  "nameEn": "Tehran",
  "fajrAngle": 17.7,
  "ishaAngle": 14,
  "maghribAngle": 4.5,
  "asrShadow": 1,
  "highLatRule": "middleOfNight"
} as const;

export default PRAYER_METHOD;
