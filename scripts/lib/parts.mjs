// 📚 ملفات كبيرة ← أجزاء (قرار ٢٣ ديسمبر ٢٠٢٦).
//
// 👶 القصة: GitHub يرفض أي ملف فوق ١٠٠ ميقا. ملف «الطرق المشتركة» للصين طلع
// ١٧٨ ميقا، فرفض GitHub الحفظ كله، وكل جولة الروبوت ضاعت (ومعها دول ثانية).
// الحل: نقسم الملف الكبير كتب صغيرة، كل كتاب ≤ ٩٠ ميقا:
//   sharedRoads.ts ← الجزء الأول (نفس الاسم القديم، فاللي يقرا القديم ما يتأثر)
//   sharedRoads.2.ts، sharedRoads.3.ts … ← الباقي
// كل جزء ملف TypeScript كامل لحاله (نفس الرأس ونفس اسم الثابت).
//
// ✋ جزء قديم زايد (الدولة صغرت): نكتبه فاضي بدل ما نحذفه، عشان الحفظ يغطي
// النسخة القديمة اللي في المستودع وما تنحسب الصفوف مرتين.

import { closeSync, existsSync, openSync, readdirSync, writeFileSync, writeSync } from "node:fs";

/** أكبر حجم للجزء — تحت حد GitHub (١٠٠ ميقا) بمسافة أمان. */
export const PART_BYTES = 90_000_000;

/** اسم الجزء رقم i (يبدأ من ٠): sharedRoads.ts ، sharedRoads.2.ts … */
export const partName = (base, i) => (i === 0 ? `${base}.ts` : `${base}.${i + 1}.ts`);

/** يقسم الأسطر مجموعات، كل مجموعة (مع الرأس والذيل) ≤ max بايت. دايمًا مجموعة وحدة على الأقل. */
export function splitLines(lines, max = PART_BYTES, overhead = 0) {
  const room = Math.max(1, max - overhead);
  const groups = [[]];
  let size = 0;
  for (const l of lines) {
    const n = Buffer.byteLength(l, "utf8") + 1;
    if (size + n > room && groups[groups.length - 1].length) { groups.push([]); size = 0; }
    groups[groups.length - 1].push(l);
    size += n;
  }
  return groups;
}

/** الأجزاء الموجودة في المجلد بالترتيب: [base.ts, base.2.ts, …] (الأول دايمًا، حتى لو مو موجود). */
export function partFiles(dir, base) {
  const extra = existsSync(dir)
    ? readdirSync(dir)
        .map((f) => f.match(new RegExp(`^${base.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\.(\\d+)\\.ts$`)))
        .filter(Boolean)
        .map((m) => Number(m[1]))
        .filter((n) => n >= 2)
        .sort((a, b) => a - b)
    : [];
  return [`${dir}/${base}.ts`, ...extra.map((n) => `${dir}/${base}.${n}.ts`)];
}

/**
 * يكتب الأسطر في أجزاء. head(i, n) = رأس الجزء (لازم ينتهي بـ «= [»)، والذيل «];».
 * يرجّع عدد الأجزاء المكتوبة.
 */
export function writeParts(dir, base, head, lines, max = PART_BYTES) {
  const overhead = Buffer.byteLength(head(98, 99), "utf8") + 8;
  const groups = splitLines(lines, max, overhead);
  const n = groups.length;
  groups.forEach((g, i) => writeFileSync(`${dir}/${partName(base, i)}`, `${head(i, n)}\n${g.length ? `${g.join("\n")}\n` : ""}];\n`));
  // أجزاء قديمة زايدة ← فاضية (ما نحذف: الحفظ ينسخ الملفات الموجودة بس)
  for (const f of partFiles(dir, base).slice(n)) writeFileSync(f, `${head(n, n)}\n];\n`);
  return n;
}

const FLUSH_BYTES = 64 * 1024;

/**
 * نفس writeParts لكن يقرأ الأسطر بالتدريج (eachLine(emit)) بدون حجز كل
 * النصوص في الذاكرة مرة وحدة. يرجّع عدد الأجزاء المكتوبة.
 */
export function writePartsFrom(dir, base, head, eachLine, max = PART_BYTES) {
  const overhead = Buffer.byteLength(head(98, 99), "utf8") + 8;
  const room = Math.max(1, max - overhead);
  // الجولة ١: حساب عدد الأجزاء فقط (للعنوان: part i of n) بدون تخزين الأسطر.
  let n = 1, size = 0, count = 0;
  eachLine((l) => {
    const b = Buffer.byteLength(l, "utf8") + 1;
    if (size + b > room && count > 0) { n++; size = 0; count = 0; }
    size += b;
    count++;
  });
  // الجولة ٢: كتابة كل جزء مباشرة إلى الملف بدفعات صغيرة.
  let part = 0, fd = -1, buf = [], bufBytes = 0;
  size = 0; count = 0;
  const flush = () => {
    if (buf.length) { writeSync(fd, buf.join("")); buf = []; bufBytes = 0; }
  };
  const open = (i) => {
    fd = openSync(`${dir}/${partName(base, i)}`, "w");
    writeSync(fd, `${head(i, n)}\n`);
  };
  const close = () => {
    if (fd >= 0) {
      try { flush(); writeSync(fd, "];\n"); }
      finally { closeSync(fd); fd = -1; }
    }
  };
  try {
    open(0);
    eachLine((l) => {
      const b = Buffer.byteLength(l, "utf8") + 1;
      if (size + b > room && count > 0) {
        close();
        part++;
        open(part);
        size = 0;
        count = 0;
      }
      buf.push(l, "\n");
      bufBytes += b;
      size += b;
      count++;
      if (bufBytes >= FLUSH_BYTES) flush();
    });
    close();
  } catch (e) {
    if (fd >= 0) try { closeSync(fd); } catch {}
    throw e;
  }
  for (const f of partFiles(dir, base).slice(n)) writeFileSync(f, `${head(n, n)}\n];\n`);
  return n;
}
