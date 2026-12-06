# نقطة حفظ round 3 — 2026-12-06

## الرأس والبوابة

- مرجع الحقيقة بعد البوابة: PR #304 مدمج في `main` عند `14872db7a420fa84f73de768e154fbf73871d532`.
- CI `main` بعد الدمج: run `47608461022` أخضر؛ Frontend/Backend/Security وDeploy Production نجحت، وDeploy Staging متخطّي كما يفرض إعداد البوابة.
- هذا التغيير حدّث harness/fixtures الخاصة بقبول النسخ الاحتياطي، ولا يغيّر منطق المنتج الخاص بالاستعادة.
- فحوص الجودة المحلية على التغيير: `typecheck` ناجح، `lint` ناجح بلا أخطاء مع 13 تحذيرًا غير حاجب، `check:architecture` ناجح، `check:contract` ناجح، `git diff --check` ناجح، و`npm run build:web` ناجح.

## backup / restore — المثبت

- اختبارات Vitest المركزية: **72/72** عبر 12 ملفًا، وتشمل اكتمال النسخة، checksum، رفض JSON/manifest غير السليم، atomic rollback بعد فشل كتابة، partial/full semantics، عدم تسريب الأسرار، الصلاحيات، F-16 backup ثم restore ثم fresh-module read، الطباعة، الباركود، وضغط الفواتير.
- قبول Web/Chromium على build الإنتاجي بعد إصلاح harness: **4/4** في:
  - full manifest restore مع تطابق sales/customers/wallets/partners.
  - edited checksum وtruncated JSON وpartial/native ناقصة مرفوضة بلا تغيير.
  - rollback ذري بعد فشل كتابة customer في منتصف الاستعادة.
  - native backup كامل يستبدل sales/customer ويحافظ على إعدادات backup/app.
- سبب فشل المحاولة الأولى كان في harness لا المنتج: الاختبار كان يستورد `/src/lib/backupRestore.ts` من preview ثابت لا يخدم ملفات المصدر. أُصلح ببناء manifest حتمي داخل browser باستخدام Web Crypto، دون تخفيف assertions.
- قبول SQLite على دالة الاستعادة الفعلية: **7/7** في `src/test/electron/backupRestoreAcceptance.test.ts`، وتشمل قاعدة سليمة، ملفًا فاسدًا، ملفًا مبتورًا، جدولًا ناقصًا، عمودًا ناقصًا، rollback بعد فشل INSERT، وorphan foreign-key مع الحفاظ على حالة الاتصال.

## الحجم والأداء — المثبت والحدود

- SQLite volume baseline نجح من حيث الصحة مع fixture: **5,000 منتج، 30,000 فاتورة، 75,000 سطر**، وWAL.
- قياسات SQL فقط على Linux sandbox:
  - exact product search: median `0.0056ms`، p95 `0.008ms`.
  - prefix search: median `0.5725ms`، p95 `0.616ms`.
  - date-range report: median `41.7769ms`، p95 `42.208ms`.
  - line-item integrity: median `9.6418ms`، p95 `9.8673ms`.
- الدليل الخام: `round3-20261206/volume-baseline.json`.
- مسبار Chromium للـlocalStorage بنفس عدد السجلات أنتج payload حجمه `10,781,968` بايت وفشل صراحة بـ`QuotaExceededError`. الدليل الخام: `round3-20261206/volume-browser.json`.
- هذا يثبت حدًا فعليًا لمسار Web/localStorage عند هذا الحجم، ولا يثبت أن SQLite أو واجهة React نفسها فشلت. كما أنه ليس قبولًا لتزامن عدة أجهزة أو backend/server storage. يبقى هذا قيدًا معماريًا مفتوحًا لا أصفه كنجاح أداء Web.

## الطباعة — المثبت والحدود

- قبول `barcode-print-pdf.spec.ts`: **5/5** على Chromium، ويغطي PDF/preview لمسار ملصقات الباركود.
- اختبارات print layout وinvoice printer: ضمن حزمة 72/72، وتغطي A4 و58mm و80mm، نصوص عربية طويلة، القيم، barcode، وthermal CSS.
- لا يوجد في Linux sandbox طابعة حرارية فعلية، ولا Windows spooler/installer. لا أدّعي إثبات الطباعة المادية أو Windows.

## ما بقي مفتوحًا

- F-07 التاريخية: لا أثر خام يثبت سبب فقد 15,700 أو تكرار رقم الفاتورة؛ قبول synthetic والحواجز الحالية لا يغلقان السبب التاريخي.
- F-17/F-24: الإصلاحات وregression وقبول Web/Linux مثبتة ضمن حدودها، لكن Windows packaged و`retail_prod.sqlite` الحقيقي وتزامن الأجهزة والوقائع التاريخية غير مثبتة.
- F-19: قبول Web/Cairo والحarness التاريخي الحالي مثبتان ضمن الحدود الموثقة، لكن packaged Windows/Electron الحقيقي غير مثبت.
- localStorage volume limit: مفتوح لمسار Web الكبير؛ يحتاج قرار مصدر/معمارية (SQLite/IndexedDB/server أو حد مدعوم معلن) قبل ادعاء أن Web يتحمل هذا الحجم.
- React lint warnings (`CartContext` dependencies وFast Refresh exports) غير حاجبة، لكنها polish فني لم يُصلح في هذه الموجة.

## الحكم التجاري

Round 3 لا يعيد عيبًا قابلًا للإصلاح في مسارات backup/SQLite/print المختبرة بعد إصلاح harness، لكنه يثبت حدودًا خارجية ومشكلة سعة Web عند payload كبير. مع بقاء F-07 التاريخية وبوابات Windows/الطابعة/التزامن مفتوحة: **الحكم لا يُباع**.

## الخطوة التالية الدقيقة

1. متابعة جرد F-01…F-33 بندًا بندًا على `main` بعد PR #304، وعدم اعتبار round 3 نهاية النطاق.
2. عند كل إصلاح source قابل لإعادة الإنتاج: regression، قبول السيناريو الأصلي، PR، CI الرأس، ثم CI `main` جديد.
3. استكمال polish/التوثيق/installer، مع إبقاء حدود localStorage وWindows والطابعة والتاريخية صريحة في التقرير النهائي.
