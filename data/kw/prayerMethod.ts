// 🕌⏰ طريقة حساب مواقيت الصلاة — KW
// يولّده scripts/prayer.mjs تلقائيًا. لا تعدّله يدويًا.
// الزوايا بالدرجات تحت الأفق · asrShadow: 1 = ظل المثل، 2 = ظل المثلين.

export const PRAYER_METHOD = {
  "country": "KW",
  "name": "الأوقاف الكويتية",
  "nameEn": "Kuwait",
  "fajrAngle": 18,
  "ishaAngle": 17.5,
  "maghribAngle": 0.833,
  "asrShadow": 1,
  "highLatRule": "middleOfNight"
} as const;

export default PRAYER_METHOD;
