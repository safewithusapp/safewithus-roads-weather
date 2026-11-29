// 🕌⏰ طريقة حساب مواقيت الصلاة — BH
// يولّده scripts/prayer.mjs تلقائيًا. لا تعدّله يدويًا.
// الزوايا بالدرجات تحت الأفق · asrShadow: 1 = ظل المثل، 2 = ظل المثلين.

export const PRAYER_METHOD = {
  "country": "BH",
  "name": "الخليج",
  "nameEn": "Gulf",
  "fajrAngle": 18,
  "ishaMinutes": 90,
  "maghribAngle": 0.833,
  "asrShadow": 1,
  "highLatRule": "middleOfNight"
} as const;

export default PRAYER_METHOD;
