# نقطة حفظ F-19 — 6 ديسمبر 2026

**الحكم التجاري: لا يُباع.** لم يظهر عيب مصدر قابل لإعادة الإنتاج في بوابة F-19 الحالية على المسار المتاح، لكن ذلك لا يغلق كل حدود Electron/Windows ولا أي حرجة أخرى.

## المرجع الحاكم

- GitHub هو مرجع الحقيقة.
- `origin/main`: `cdbfafed103963c2263127a51b1408d8231969c6`.
- CI main الأخير بعد توثيق F-30: run `47603575044`، أخضر بالكامل.
- قبول F-19 compiled Web أُعيد حرفيًا من `origin/main`، fresh immutable builds، لا development server ولا Service Worker cache.

## إعادة التنفيذ الحالية

الأمر المستخدم:

```bash
ref=$(git rev-parse origin/main)
bash docs/qa/dec-2026/f19-web/run-comparison.sh "$ref" "$ref" /tmp/f19-web-main-1796528332
```

النتيجة:

- contemporary build من `cdbfafe`: **3/3**.
- candidate build من نفس الرأس immutable: **3/3**.
- الإجمالي: **6/6**.
- الحالات: due 150 مع tenders ضخمة، due 180 مع tenders ضخمة، وحد التغيير الشامل `100180` المقبول.
- البيئة: Chromium compiled preview، `ar-EG` و`Africa/Cairo`، fresh build، synthetic records فقط.
- الحالات المرفوضة لم تُحدث فاتورة أو درجًا أو مخزونًا؛ المسار العادي المقبول أنشأ بيعًا وحركة درج واحدة صحيحة، مع إعادة فتح التبويب والتحقق من القراءة العامة.
- warnings الخاصة بـPostCSS module type ليست فشلًا وظيفيًا.

## اختبارات المصدر المعزولة

تم تشغيل كل suite في worker مستقل، وعلى `TZ=UTC` و`TZ=Africa/Cairo`:

- `CheckoutSidebarTenderRegression`: 6/6 لكل منطقة.
- `CheckoutSidebarTenderCommit`: 2/2 لكل منطقة.
- `cairoCalendarRegression`: 8/8 لكل منطقة.
- `cairoCalendar`: 27/27 لكل منطقة.
- `dayRevenue`: 3/3 لكل منطقة.

المجموع: **46/46 لكل منطقة، 92/92 عبر المنطقتين**. التشغيل الجماعي السابق مع `singleFork` سبّب تلوث DOM بين ملفي UI؛ أُعيد التشغيل بعزل صحيح، ولم يُعتبر الفشل السابق عيب منتج.

## إصلاح harness التاريخي وإعادة التشغيل

كان `historical-before.spec.ts` يستورد `../historical/e2e/support/app` من worktree تاريخي غير موجود. أُصلح الاستيراد إلى دعم E2E الحالي، وأُصلحت مسارات root/output، وأُعيد بناء `run-historical.sh` ليشغّل current-main fresh compiled build بدل الادعاء بوجود مصدر تاريخي غير متاح. أُضيف `F19_OUTPUT_DIR` لعزل الأدلة الخام.

إعادة التشغيل الحرفية بعد الإصلاح، من current-main compiled Web وبـ`Africa/Cairo`, نجحت **3/3**:

- due 150 مع tender `999999999`: مرفوض، confirm disabled، لا فاتورة، درج `0`، مخزون `2`.
- due 180 مع tender `999999999`: مرفوض، confirm disabled، لا فاتورة، درج `0`، مخزون `2`.
- due 180 مع tender `999999999999`: مرفوض، confirm disabled، لا فاتورة، درج `0`، مخزون `2`.

الأدلة الخام والصور وhashes محفوظة في `f19-historical/current-main-20261206/`. لا يوجد baseline تاريخي قابل لإعادة البناء داخل GitHub الحالي؛ لذلك لا أدّعي before/after تاريخيًا. الأدلة القديمة المحفوظة في هذا المجلد تبقى historical observation غير قابلة لإعادة الإنتاج من المصدر المتاح.

## حدود الدليل

- هذا قبول Web compiled على Linux، وليس قبول Electron/SQLite متزامنًا معبأً على Windows.
- دليل Electron الموجود في `docs/qa/dec-2026/f19-electron` يخص commits قديمة (`3ba95a1`/`c633427`) وليس `origin/main` الحالي؛ لا يُنسب إلى main الحالي ولا يُستخدم لإغلاق بوابة Electron الحالية.
- لم يثبت هذا التشغيل Windows installer أو `retail_prod.sqlite` أو طابعة حرارية فعلية أو crash recovery أو تزامن عدة أجهزة/كاشير.
- F-07 تبقى مفتوحة لغياب أثر تاريخي يثبت سبب فقد 15,700 وتكرار رقم الفاتورة.

## الحكم والخطوة التالية

F-19 Web وhistorical harness الحالي: **مقبولان ضمن حدودهما**، بلا إصلاح مصدر مطلوب بعد هذا التشغيل. F-19 Electron/SQLite المعبأ وWindows: **غير مغلقة** لعدم وجود قبول على الرأس الحالي. الخطوة التالية هي تنفيذ قبول Electron حقيقي على main إن أمكن، ثم الانتقال إلى F-24 وF-17 مع إبقاء الحكم التجاري **لا يُباع**.
