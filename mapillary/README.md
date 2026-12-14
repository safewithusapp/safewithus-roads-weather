# 📸 فحص لوحات السرعة

[![Mapillary](logo.png)](https://www.mapillary.com)

قائمة **مشكوك فيها**: أماكن قرأ فيها ذكاء [Mapillary](https://www.mapillary.com) لوحة سرعة من صور الشوارع، ورقمها يختلف عن حد السرعة اللي عندنا من OpenStreetMap.

## 📁 الملفات

- 📄 `<دولة>.json` — المشكوك فيه لكل دولة
- 📄 `summary.md` — ملخص كل الدول
- 📄 `state.json` — وين وقف الروبوت
- 🖼️ `logo.png` — شعار Mapillary (شرط من شروطهم)

## 🔢 أعمدة القائمة

`[lat, lon, osm_kmh, sign_kmh, signs, last_seen, cell]`

- 📍 `lat, lon` — نقطتنا على الطريق (من OpenStreetMap)
- 🗺️ `osm_kmh` — الحد عندنا
- 🪧 `sign_kmh` — اللي على اللوحة (محوّل لكم/س في دول الميل)
- 🔢 `signs` — كم لوحة شافوا بنفس الرقم (لازم ٢ أو أكثر)
- 🗓️ `last_seen` — آخر مرة انشافت اللوحة

## ⚠️ مهم

- 🚫 هذي القائمة **ما تدخل التطبيق** ولا تنبّه السائق. شروط Mapillary تمنع استخدامها في الإرشاد وقت القيادة.
- 👀 «مشكوك» مو «غلط أكيد»: ممكن اللوحة لطريق جانبي أو مخرج. التصحيح يكون بمراجعة إنسان في OpenStreetMap (شروط Mapillary تسمح بالمساهمة في OpenStreetMap).
- 🤔 دول وحدتها غير مؤكدة (LR, MM, WS): نفحصها بدون ما نشك في شي.

## 📜 المصدر

بيانات اللوحات من [Mapillary](https://www.mapillary.com) — [الشروط](https://mapillary.com/legal).
بيانات الطرق © OpenStreetMap contributors، ODbL.
