// 🕌⏰ طريقة حساب مواقيت الصلاة — US
// يولّده scripts/prayer.mjs تلقائيًا. لا تعدّله يدويًا.
// الزوايا بالدرجات تحت الأفق · asrShadow: 1 = ظل المثل، 2 = ظل المثلين.

export const PRAYER_METHOD = {
  "country": "US",
  "name": "إسنا (أمريكا الشمالية)",
  "nameEn": "ISNA",
  "fajrAngle": 15,
  "ishaAngle": 15,
  "maghribAngle": 0.833,
  "asrShadow": 1,
  "highLatRule": "middleOfNight"
} as const;

export default PRAYER_METHOD;
