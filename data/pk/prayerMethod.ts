// 🕌⏰ طريقة حساب مواقيت الصلاة — PK
// يولّده scripts/prayer.mjs تلقائيًا. لا تعدّله يدويًا.
// الزوايا بالدرجات تحت الأفق · asrShadow: 1 = ظل المثل، 2 = ظل المثلين.

export const PRAYER_METHOD = {
  "country": "PK",
  "name": "جامعة كراتشي",
  "nameEn": "Karachi",
  "fajrAngle": 18,
  "ishaAngle": 18,
  "maghribAngle": 0.833,
  "asrShadow": 2,
  "highLatRule": "middleOfNight"
} as const;

export default PRAYER_METHOD;
