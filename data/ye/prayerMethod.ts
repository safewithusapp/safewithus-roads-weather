// 🕌⏰ طريقة حساب مواقيت الصلاة — YE
// يولّده scripts/prayer.mjs تلقائيًا. لا تعدّله يدويًا.
// الزوايا بالدرجات تحت الأفق · asrShadow: 1 = ظل المثل، 2 = ظل المثلين.

export const PRAYER_METHOD = {
  "country": "YE",
  "name": "أم القرى",
  "nameEn": "Umm al-Qura",
  "fajrAngle": 18.5,
  "ishaMinutes": 90,
  "ishaMinutesRamadan": 120,
  "maghribAngle": 0.833,
  "asrShadow": 1,
  "highLatRule": "middleOfNight"
} as const;

export default PRAYER_METHOD;
