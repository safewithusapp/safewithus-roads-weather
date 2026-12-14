# 🛣️🌦️ بيانات الطرق والطقس — رافقتكم السلامة

بيانات **الطرق والطقس** لتنبيهات تطبيق **رافقتكم السلامة / Safe With Us**.

📊 التقدّم: [`progress.md`](progress.md)

## 📁 الملفات

- 📄 `plan.json` — ترتيب الدول
- 📄 `state.json` — وش خلص ومتى
- 📁 `scripts` — السكربتات
- 📁 `data` — النتائج: مجلد لكل دولة
- 📁 `cache` — ذاكرة مؤقتة
- 📁 `mapillary` — 📸 لوحات سرعة مشكوك فيها (للمراجعة بس)

## 🔐 الأمان

- 🔑 سر واحد بس: `MAPILLARY_TOKEN` لروبوت 📸 فحص اللوحات — محفوظ في أسرار GitHub، ما يظهر في الكود. باقي المصادر بدون مفتاح.
- ✅ بيانات عامة فقط.

## 📜 المصادر والتراخيص

| البيانات | المصدر | الترخيص |
|---|---|---|
| 🛣️ الطرق والطبقات | © OpenStreetMap contributors، عبر Geofabrik | ODbL |
| 🌫️ الطقس | Open-Meteo.com (ECMWF IFS) — AWS Open Data | CC-BY 4.0 |
| 🌪️ الغبار | Open-Meteo.com (CAMS) — AWS Open Data | CC-BY 4.0 |
| 📸 لوحات السرعة (للمراجعة بس) | [![Mapillary](mapillary/logo.png)](https://www.mapillary.com) [Mapillary](https://www.mapillary.com) | [شروط Mapillary](https://mapillary.com/legal) |
| ⛰️ الارتفاعات | Copernicus DEM GLO-90 — © DLR e.V. 2010-2014 و © Airbus Defence and Space GmbH 2014-2018، ضمن COPERNICUS (الاتحاد الأوروبي ووكالة الفضاء الأوروبية) | ترخيص Copernicus DEM |

البيانات **تقديرات من نماذج**، مو قراءات محطات.

---

## 🚦 وين أشوف الحقيقة؟

**ملف واحد فقط** يقول الحالة الحقيقية: [`progress.md`](progress.md) — سطر 🚦 في أوله.

الحارس 🛡️ والفاحص 🧪 يكتبانه بأنفسهما كل يوم من الواقع، لا من الذاكرة.

| تبي تعرف | افتح |
|---|---|
| 🚦 الحالة بسطر واحد | `progress.md` |
| 🛡️ هل الروبوتات شغّالة؟ | `cache/guard.md` |
| 🧪 هل البيانات سليمة؟ | `cache/health.md` |

⚠️ المستودع **الخاص** (كود التطبيق) له دقائقه ومواعيده المستقلة — حالته هناك لا تُقاس بهذا الملف.
