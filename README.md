# ElAhmed Retail Suite — نظام إدارة متجر التجزئة

تطبيق عربي (RTL) لإدارة متجر تجزئة متكامل: بيع بنقاط البيع، مخزون بأصناف متعددة (موبايلات، أجهزة، كمبيوترات، سيارات وقطع غيار وزيوت)، صيانة وورشة، أقساط وعملاء وموردين، خزائن ومصروفات وإيرادات أخرى، تقارير ومراجعة، وطباعة فواتير وباركود. يعمل كتطبيق سطح مكتب عبر Electron مع قاعدة بيانات SQLite محلية، ويمكن تشغيله كواجهة ويب عبر Vite مع تخزين محلي، وهناك خادم Express/Prisma اختياري للعمل عبر الشبكة.

> **English summary** — A production-oriented Arabic POS/retail management suite built with React 18 + TypeScript + Vite + Tailwind (shadcn/ui), packaged as an Electron desktop app with better-sqlite3 storage, an offline-first data layer with a browser fallback, and an optional Express + Prisma/PostgreSQL API. Business rules and money math live in a framework-free `src/domain` layer; see [ARCHITECTURE.md](ARCHITECTURE.md).

---

## المحتويات

- [المزايا الرئيسية](#المزايا-الرئيسية)
- [المعمارية](#المعمارية)
- [التقنيات](#التقنيات)
- [المتطلبات](#المتطلبات)
- [التشغيل السريع](#التشغيل-السريع)
- [السكربتات](#السكربتات)
- [الاختبارات والبوابات الجودة](#الاختبارات-والبوابات-الجودة)
- [بناء وتوزيع تطبيق سطح المكتب](#بناء-وتوزيع-تطبيق-سطح-المكتب)
- [طبقة البيانات والتخزين](#طبقة-البيانات-والتخزين)
- [خادم الـAPI الاختياري](#خادم-الـapi-الاختياري)
- [الأسئلة الشائعة وحل المشكلات](#الأسئلة-الشائعة-وحل-المشكلات)

## المزايا الرئيسية

| الوحدة | الوصف |
|---|---|
| نقطة البيع (POS) | بحث بالباركود، سلة، خصومات، طرق دفع متعددة، تعليق/استئناف، طباعة فاتورة حرارية |
| المخزون | أصناف بأصناف فرعية (جديد/مستعمل/قطع غيار/إكسسوارات)، دفعات FIFO، جرد، تالف، تحويل بين المخازن |
| المبيعات والمرتجعات | سجل مبيعات، إلغاء/مرتجع، أرقام فواتير متصاعدة ومستقرة، مراجعة فروق النقدية |
| الصيانة | أوامر صيانة، قطع مستخدمة من المخزون، إيراد الصيانة، متابعة الحالة |
| الأقساط | خطط تقسيط، جداول سداد، حالات (نشط/مكتمل/متأخر)، متابعة التحصيل |
| الشركاء | عملاء وموردون، حسابات وأرصدة، سجل حركات |
| المالية | خزائن وورديات، مصروفات، إيرادات أخرى، تقفيل وردية |
| التقارير | مبيعات، أرباح، هامش، أداء أصناف، تقارير زمنية، تصدير |
| النظام | مستخدمون وأدوار وصلاحيات، نسخ احتياطي واستعادة، تشخيص، سجل مراجعة، إعدادات، مساعدة |

## المعمارية

المشروع مقسّم إلى طبقات بحدود واضحة يمكن التحقق منها آليًا:

```
src/domain/          قواعد العمل والحسابات النقية (بدون React ولا تخزين)
src/services/        تنسيق حالات الاستخدام (بيع، طباعة، نسخ احتياطي)
src/data/            منافذ البيانات ومهيئاتها (localStorage / SQLite / HTTP)
src/repositories/    واجهات مستودعات البيانات
src/pages, components, contexts, hooks, layouts   واجهة المستخدم
electron/            العملية الرئيسية، IPC، SQLite، الترحيلات
server/              خادم Express + Prisma اختياري
```

التفاصيل الكاملة وخريطة التبعيات المسموحة في [ARCHITECTURE.md](ARCHITECTURE.md)، ويُفرض التحقق منها بالأمر `npm run check:architecture`.

## التقنيات

- **الواجهة:** React 18، TypeScript 5.8 (strict)، Vite 5، Tailwind CSS، shadcn/ui (Radix)، TanStack Query، React Router، Recharts.
- **سطح المكتب:** Electron 33، better-sqlite3، electron-builder.
- **الاختبارات:** Vitest 3 (اختبارات وحدة وثبات وفساد تخزين)، Playwright (E2E).
- **الخادم الاختياري:** Express، Prisma، PostgreSQL، JWT.

## المتطلبات

- Node.js 20 أو أحدث وnpm 10.
- نظام يدعم بناء وحدات أصلية لـbetter-sqlite3 (على Windows: أدوات البناء لـNode، أو استخدم النسخ المبنية مسبقًا).
- للتوزيع: بيئة تبني حِزم Electron لكل نظام.

## التشغيل السريع

```bash
git clone https://github.com/alf-2006/elahmed-retail-suite-main.git
cd elahmed-retail-suite-main
npm install
npm run dev        # تشغيل Vite + Electron مع إعادة التحميل
```

لتشغيل الواجهة في المتصفح فقط (تخزين localStorage):

```bash
npm run dev        # ثم افتح الرابط المعروض
npm run build:web  # أو بناء نسخة الويب إلى dist/
```

## السكربتات

| الأمر | الوظيفة |
|---|---|
| `npm run dev` | تشغيل بيئة التطوير (Vite + Electron) |
| `npm run build` | بناء نسخة Electron (`vite build --mode electron`) |
| `npm run build:web` | بناء نسخة الويب إلى `dist/` |
| `npm run typecheck` | فحص أنواع الواجهة (`tsc -p tsconfig.app.json`) |
| `npm run typecheck:server` | فحص أنواع الخادم |
| `npm run lint` | ESLint على المشروع |
| `npm test` | اختبارات Vitest |
| `npm run test:e2e` | اختبارات Playwright |
| `npm run check:architecture` | التحقق من حدود الطبقات |
| `npm run dist:win` | بناء مثبّت Windows (NSIS + portable) |

## الاختبارات والبوابات الجودة

خط الأنابيب في `.github/workflows/ci-cd.yml` يشغّل على كل PR إلى `main`/`develop`:

1. `npm run typecheck` — صفر أخطاء أنواع مطلوب.
2. `npm run check:architecture` — منع استيراد الطبقات المحظورة.
3. `npm run lint` — الأخطاء تُفشل البناء، والتحذيرات مسموحة مؤقتًا (دَين `any` القديم يُقلَّص تدريجيًا).
4. `npm test` — اختبارات الوحدة والثبات.
5. `npm run build:web` — التأكد من نجاح البناء.
6. مهمة خادم منفصلة تشغّل Prisma والاختبارات على PostgreSQL.
7. تدقيق أمني `npm audit --audit-level=high --omit=dev`.

محليًا قبل أي دفع:

```bash
npm run typecheck && npm run check:architecture && npm run lint && npm test
```

## بناء وتوزيع تطبيق سطح المكتب

```bash
npm run dist:win      # Windows: مثبّت NSIS + نسخة portable
npm run build         # بناء فقط إلى dist/ وdist-electron/
```

إعدادات التغليف في `electron-builder.yml`. تتضمن النسخة عملية Electron الرئيسية وpreload وقاعدة SQLite محلية تُنشأ تلقائيًا عند أول تشغيل، مع ترحيلات للبيانات القديمة.

## طبقة البيانات والتخزين

- في Electron: تُقرأ وتُكتب البيانات عبر IPC إلى SQLite (`electron/`)، مع نسخ احتياطي واستعادة وفحص سلامة.
- في المتصفح: تعود الطبقة تلقائيًا إلى `localStorage` عبر `src/lib/repoAbstraction.ts` مع كاش وتزامن بين التبويبات.
  النسخة المنشورة على Vercel تعمل بهذا الوضع فقط (لا يوجد backend مربوط): كل البيانات محفوظة في متصفح المستخدم، والنقل بين الأجهزة يتم بالتصدير/الاستيراد من الإعدادات ← النسخ الاحتياطي. التفاصيل في [docs/web-local-storage.md](docs/web-local-storage.md).
- كل كتابة تمر عبر `src/data/*` و`src/repositories/*`، لا من داخل المكوّنات.
- الدفعات وFIFO: الحساب النقي في `src/domain/calculations/fifo.ts`، والمحول في `src/services/batchService.ts`.

## خادم الـAPI الاختياري

المجلد `server/` يحتوي خادم Express + Prisma اختياري للعمل عبر الشبكة أو عدة أجهزة:

```bash
cd server
npm install
npx prisma generate
npx prisma db push
npm run dev
```

يحتاج `DATABASE_URL` و`JWT_SECRET` في البيئة. لا يؤثر غيابه على تشغيل تطبيق سطح المكتب.

## الأسئلة الشائعة وحل المشكلات

**البناء يتوقف عند خطوة Terser أو يظهر `xsel`:** بيئة بلا واجهة رسومية قد تفشل في بناء نسخة Electron؛ استخدم `npm run build:web` للتحقق السريع، أو نفّذ بناء Electron على جهاز بسطح مكتب.

**فشل تثبيت better-sqlite3:** تأكد من توفر أدوات بناء Node المتوافقة مع إصدار Node، ثم `npm rebuild better-sqlite3`.

**الاختبارات تفشل بسبب تخزين قديم:** امسح بيانات التطبيق المحلية أو استخدم أدوات التشخيص في صفحة `DiagnosticsPage`.

---

المشروع خاص بـ`alf-2006`. راجع [ARCHITECTURE.md](ARCHITECTURE.md) للتفاصيل المعمارية و[CODE_REVIEW_REPORT.md](CODE_REVIEW_REPORT.md) لملاحظات المراجعة.
