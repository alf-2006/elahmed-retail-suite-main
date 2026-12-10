# بحث F-07 التاريخي — 2026-12-10

## النتيجة

يوجد في تاريخ الريبو دليل خام قابل للمراجعة على سيناريو synthetic يفقد قيمة 15,700 من صفوف المبيعات على baseline، بينما تبقى حركة النقد والمخزون وaudit موجودة، ثم يحفظ candidate البيع مع sale row وsale item وcash deposit وstock movement وaudit reference. هذا الدليل يثبت آلية في سيناريو اختبار محدد. لا يثبت أنه الأثر التاريخي الأصلي لحادثة المتجر، ولا يثبت duplicate invoice تاريخية بعينها. لذلك تبقى F-07 مفتوحة ولا يوجد إغلاق تجاري.

## نطاق البحث والأوامر

نُفّذ البحث على `main@9bf23d218c5098095053a580c6fe2274a9e37907` وعلى كل Git refs المتاحة محليًا. شمل البحث النصوص المتتبعة، مسارات F-07، fixtures، الاختبارات، النسخ الاحتياطية، ملفات SQLite/DB، وGit history. الأوامر الأساسية كانت:

```sh
git grep -n -I -E 'ACC-000005|15700|15,700|duplicate invoice|duplicate invoices|drawer movements|حركات الدرج|invoiceNumber' -- . ':(exclude)node_modules'
git ls-files | grep -Ei '(^|/)(fixtures?|backups?|backup|snapshots?|seed|test-data|data|database|\.sqlite|\.db|\.jsonl|\.csv)(/|\.|$)'
git log --all --oneline -S'ACC-000005' -- .
git log --all --oneline -S'15700' -- .
git log --all --oneline -S'15,700' -- .
git log --all --oneline -G'ACC-000005|15700|15,700|duplicate invoice|drawer' -- .
git rev-list --objects --all | grep -Ei 'ACC-000005|backup|fixture|snapshot|sqlite|\.db$|\.csv$|\.jsonl$'
```

ثم أُعيدت التصفية على `docs/qa/dec-2026/f07*` و`docs/qa/dec-2026/f30*` و`e2e` و`src/test` و`scripts` و`server` و`sample_backup.json` بحثًا عن نفس العبارات. سجل البحث العام كان 3,129 سطرًا، وسجل التصفية 1,359 سطرًا. بصمة سجل البحث العام المؤقت هي `sha256:71fa7c12bb0bd3eeb10a7d719c88b72a4a4104383eae527f0ad021bb253d926c`. بصمة سجل التصفية المؤقت هي `sha256:4c868d87ada2f4831a491c73df690a66cc3148f9f996723c8c05312d9e733646`.

## الأثر الخام الموجود

في `docs/qa/dec-2026/f07-value/README.md` يصف الدليل baseline Linux Electron synthetic: ظهر إيصال `ACC-000001 / 15,700`، لكن الصف المحفوظ ظل عملية 100 القديمة. حركة النقد ونقص المخزون و` sale_completed` audit أشارت إلى معرف لا يملك sale أو sale-item row. تكرر النمط مع البيع التالي. في candidate حُفظت `ACC-000003` و`ACC-000004` مع الصفوف المرتبطة.

في `docs/qa/dec-2026/f07-move/README.md` يصف الدليل restore synthetic: بعد restore ظهرت رسائل نجاح `ACC-000001` و`ACC-000002`، بينما بقيت قاعدة البيانات عند صفّي بيع فقط. زادت حركات الدرج وaudit، وظهرت مراجع غير مرتبطة بصفوف sale. هذا يشرح mismatch بين UI acknowledgement والدفتر في baseline.

في `docs/qa/dec-2026/f07-desktop/README.md` يظهر candidate packaged-unpackaged Linux Electron synthetic بعد الإصلاح مع 13/13 مبيعات، أرقام `ACC-000001` إلى `ACC-000013` مميزة، وصفوف sale/item/stock/audit/drawer مترابطة. الملف نفسه يحدد أن packaged Windows وواقعة العميل التاريخية خارج النطاق.

## علاقة الأثر بإصلاحات المصدر

يرتبط الأثر بترتيب إصلاحات موثق في Git. `9ed59c0` أضاف رفض acknowledgement غير الموثق واختبار F-07 للحفظ. `3616874` حافظ على هوية receipt ورفض lookup الغامض وأصلح duplicate receipt identity. `ca24fe6` أضاف cross-tab storage lock والتحقق بعد الكتابة لمنع إسقاط sale عند read-modify-write متزامن. `3ac7342` أضاف acceptance لرقم الفاتورة وdurable sales وحركات الدرج والقراءات الجديدة.

هذه العلاقة تفسر آلية synthetic وتثبت وجود regression coverage، لكنها لا تنسب حادثة 15,700 الأصلية أو رقم duplicate تاريخي إلى commit بعينه. لا توجد في Git refs المفحوصة قاعدة متجر حقيقية أو raw backup تاريخي مستقل يربط حادثة العميل بـsale ID وinvoice counter وحركات الدرج قبل/بعد. لا تُغلق F-07.

## القرار والخطوة التالية

نتيجة البحث هي **raw synthetic mechanism evidence، لا historical incident proof**. يبقى الحكم التجاري **لا يُباع**. الخطوة التالية هي إعادة تنفيذ السيناريو الأصلي بعد دمج #269 بدليل خام مستقل، ثم توثيق النتيجة. يجب أن يظل فرق synthetic مقابل historical واضحًا في التقرير النهائي.
