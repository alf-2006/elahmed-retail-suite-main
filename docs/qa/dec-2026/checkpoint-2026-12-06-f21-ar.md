# checkpoint موجة F-21 — قائمة قطع الصيانة ومسارها الحقيقي

**التاريخ:** 2026-12-06

**الفرع:** `fix/f21-repair-parts-ui-20261206` من `origin/main@92e1e6a554d02dcfec06d3932dbc5fe8c7e34fb1`

**الحالة:** **مغلقة ضمن Web/local فقط** بعد PR #340، الدمج squash عند `1c034d35fb0e7d411b69dee8167e42fc7708db82`، وCI `main` run `47651255516` بحالة `success`. لا يمتد الإغلاق إلى Electron/SQLite native أو Windows.

## نطاق القبول

اختبرت الصفحتين الحقيقيتين دون mock لمسار persistence:

- `src/pages/RepairPartsPage.tsx`: الإضافة من النموذج الحقيقي، حفظ `RepairPart` في `localStorage` عبر `addRepairPart`، ظهور toast النجاح، إغلاق الحوار، ظهور الصف في الجدول، ثم unmount/remount وبقاء القطعة.
- `src/pages/Maintenance.tsx`: إنشاء تذكرة حقيقية عبر `addRepairTicket`، منع إدارة قطع التذكرة قبل وجود تذكرة محفوظة، فتح التذكرة المحفوظة، اختيار قطعة من select الحقيقي، حفظ `RepairTicketPart` عبر `addTicketPart`، ثم خصم الكمية من مخزون `mobileSparePartsDB` الحقيقي.

## الدليل الخام المحلي

الاختبار المستقل:

- `src/test/pages/RepairPartsAndMaintenanceF21Acceptance.test.tsx`: **3/3**.
  1. إضافة قطعة `شاشة F21` بكمية 4 وتكلفة 800 وسعر بيع 1200؛ إثبات سجل واحد في `STORAGE_KEYS.REPAIR_PARTS`، ثم `getRepairParts()` وإعادة التركيب مع بقاء الصف.
  2. حقن `QuotaExceededError` على مفتاح قطع الصيانة أثناء الحفظ الحقيقي؛ بقي `repair-parts-form-modal` مفتوحًا، ظهرت رسالة خطأ destructive، ولم تُنشأ قطعة وهمية.
  3. إنشاء تذكرة `عميل F21`/`iPhone F21`، إثبات أن قسم/زر القطع غير موجود قبل الحفظ، ثم اختيار `بطارية F21` من المخزون بكمية 3، وحفظ صف مرتبط بـ`ticket_id` و`part_id` مع `qty=1` و`unit_cost=400` و`source=accessories`، وانخفض مخزون القطعة إلى 2، مع صف واحد في `REPAIR_TICKET_PARTS`.

اختبارات العقد والبيانات المساندة: **24/24** عبر `repairsData.test.ts` و`repairPartsCost.test.ts` و`repairPartsSplit.test.ts` و`repairPartText.test.ts` و`itemPrices.test.ts` وقبول F-21. بوابات الكود: `typecheck` أخضر، `lint` أخضر، `check:architecture` أخضر، و`git diff --check` أخضر.

## نتيجة إعادة التنفيذ وقرار المصدر

إعادة التنفيذ على الصفحة الحقيقية نجحت في المسار الطبيعي وفي فشل الحصة. لم يظهر عيب مصدر قابل لإعادة الإنتاج، ولذلك لم يُضف إصلاح تخميني إلى `repairsData.ts` أو الصفحات؛ أضيف قبول مستقل يثبت السلوك الحالي وحدود الفشل.

## الحدود الصريحة

هذا قبول **Web/local فقط** يعتمد `localStorage` وواجهات مخزون الويب. لا يثبت Electron/SQLite native أو `retail_prod.sqlite` أو Windows packaged أو جهاز متجر حقيقي أو طابعة حرارية أو تزامن عدة أجهزة. لم تُحسب حالات `better-sqlite3` المحلية كخضراء: ما زال العائق البيئي `invalid ELF header` قائمًا في ملفات SQLite المحددة في checkpoint F-14. لذلك لا يوسّع هذا الدليل F-21 إلى Electron/SQLite/Windows.

الحكم التجاري العام يبقى: **لا يُباع**. تبقى الحرجيات التاريخية F-07 وF-17 وF-24 وحدود F-19/F-30 وF-18 التاريخية والبوابات الخارجية مفتوحة أو جزئية حسب التقرير الحي.

## بوابة الإغلاق التي اكتملت

أُنشئ commit واحد وPR واحد لـF-21، ونجحت فحوص الرأس بالكامل، ثم دُمج PR #340 squash عند `1c034d35fb0e7d411b69dee8167e42fc7708db82`. نجح CI `main` run `47651255516` في Security وBackend وFrontend/typecheck/lint/tests/build، مع تخطي Deploy Staging، وإتمام Deploy Production دون نشر فعلي لغياب artifact deployment. لذلك تُسجل F-21 **مغلقة ضمن Web/local** فقط.

الخطوة التالية خارج إغلاق F-21: إعادة تشغيل `windows-qa-installer.yml` على `main` النهائي وتوثيق artifact وSHA256 ونتيجة smoke، مع بقاء حد hosted/unsigned صريحًا وعدم اعتباره قبول متجر حقيقي.
