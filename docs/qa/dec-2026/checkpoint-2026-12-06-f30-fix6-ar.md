# نقطة حفظ F-30 — fix-6 — 6 ديسمبر 2026

**الحكم التجاري: لا يُباع.** هذه النقطة تغلق بوابة F-30 على مسار المتصفح في هذا الفرع بعد قبول متكرر، لكنها لا تغلق فجوة Electron/SQLite المعبأ على Windows ولا أي حرجة أخرى.

## نقطة البدء

- الفرع: `qa/f30-audit-20261206`.
- رأس البداية: `origin/main` عند `7d430fa`.
- المرجع الحاكم: GitHub؛ لم تُستخدم ملفات حساب سابق كمرجع.
- العيب الذي عولج: قبول F-30 كان متقطعًا؛ تداخلت callbacks الخاصة بـ Web Lock، فدخل تبويب ثانٍ إلى journal recovery نشط، وانتهى خارج النجاح والرفض حتى timeout.

## السبب المثبت

أثبت marker التشخيصي السابق تداخل `request → acquired` بين نافذتين: اكتسبت النافذة الثانية callback قبل انتهاء الأولى. أنشأت الأولى journal، فرأت الثانية journal حديثًا ودخلت `uncertainWrite` برسالة وجود عملية بيع تحتاج مراجعة/ما زالت جارية. أزيل marker بعد التشخيص؛ لا توجد instrumentation تشخيصية مقصودة في المصدر الحالي.

## إصلاح المصدر

- `src/lib/saleWriteJournal.ts`
  - journal يحمل `keys` و`startedAt`.
  - `beginSaleWrites` أصبح async وينتظر journal حديثًا حتى 8 ثوانٍ، ويرفض fail-closed journal بلا `startedAt` أو الأقدم من 15 ثانية أو المنتهي.
  - لا يحذف تبويب آخر journal stale أو journal نشطًا.
  - يحمي مفاتيح السلة ومفاتيح معاملة البيع من كتابات/حذوفات persistence المتأخرة.
  - يسجل الحذف داخل journal مثل الكتابة.
  - إذا فشل rollback جزئيًا، يبقي journal كدليل ويضع `startedAt=0` حتى ترفض إعادة المحاولة فورًا بدل الانتظار خلف حالة غير مؤكدة.
- `src/lib/localStorageHelper.ts`: الكتابة والحذف يمران بمسار journal-aware.
- `src/services/saleTransaction.ts`: ينتظر `beginSaleWrites`.

## Regression المحلي

- `saleTransaction.test.ts`: **8/8 ناجحة** بعد fix-6، وتشمل rollback عند quota failure، حذف السلة داخل transaction، منع تبويب آخر من حذف المسودة، منع الكتابة المتأخرة على مفتاح بيع محمي، ورفض retry الفوري بعد rollback غير مكتمل.
- فشل التشغيل الأول قبل جمع الاختبارات بسبب إعداد Vitest تاريخي يحل `./src/test/setup.ts` إلى `/home/ubuntu/retail-dec/repo/src/test/setup.ts` خارج worktree؛ لم يكن فشل مصدر. أُعيد التشغيل بإعداد مؤقت خارج source ثم حُذف، ونجحت 8/8.

## قبول F-30 على fresh build

الأمر شُغّل على preview ثابت `http://127.0.0.1:4192` مبني من الشجرة الحالية، دون الاعتماد على Service Worker cache:

```bash
F30_LABEL=fix6-stock5 F30_BASE_URL=http://127.0.0.1:4192 \
F30_OUTPUT=/tmp/f30-fix6-stock5 npx playwright test --repeat-each=10 \
--grep='two independent cash confirmations' \
--config=docs/qa/dec-2026/f30-browser/playwright.config.ts

F30_LABEL=fix6-last-unit F30_BASE_URL=http://127.0.0.1:4192 \
F30_OUTPUT=/tmp/f30-fix6-last npx playwright test --repeat-each=10 \
--grep='last unit allows' \
--config=docs/qa/dec-2026/f30-browser/playwright.config.ts
```

النتيجة الفعلية:

- `stock=5`: **10/10 ناجحة**؛ فاتورتان مختلفتان، المخزون 5→3، حركتا درج، والإجمالي المتوقع 87,980 ج.م، مع ثبات الحالة بعد reload.
- `last-unit`: **10/10 ناجحة**؛ بيع واحد ناجح ورفض الثاني بسبب المخزون، المخزون 1→0، فاتورة واحدة، حركة درج واحدة بقيمة 43,990 ج.م، والسلة محفوظة فارغة بعد الإتمام.
- المجموع: **20/20**. الأدلة الخام في `/tmp/f30-fix6-stock5` و`/tmp/f30-fix6-last` داخل بيئة العمل الحالية.

## فحوص المصدر

- `npm run typecheck`: ناجح.
- `npm run lint`: ناجح بلا errors؛ 13 warning قديمًا خارج نطاق هذا الإصلاح.
- `npm run check:architecture`: ناجح.
- `npm run check:contract`: ناجح.
- `npm run build:web`: ناجح، وسجل Service Worker precache عدد 124 ملفًا.
- `git diff --check`: ناجح.

## حدود لا يجوز تجاوزها

هذا قبول متصفح على Linux وبناء fresh، وليس قبول Electron/SQLite متزامنًا على Windows، وليس اختبار installer Windows حقيقي، وليس اختبار طابعة حرارية حقيقية. قبول Electron غير المعبأ السابق كان لبيعتين متتاليتين فقط، ولا يثبت نافذتين متزامنتين على `retail_prod.sqlite`. لذلك يبقى الحكم التجاري العام **لا يُباع**، وتبقى F-07 مفتوحة لغياب أثر تاريخي يثبت سبب فقد 15,700 وتكرار رقم الفاتورة، كما تبقى بوابات Windows والمثبت والطابعة والسر المرخّص خارج هذه البيئة.

## الخطوة التالية

تثبيت التغييرات في commit مع trailer الإسناد المطلوب، push إلى الفرع، فتح PR، انتظار CI الأخضر على رأس PR، ثم الدمج وإعادة تشغيل CI على `main` وتسجيل SHA وروابط التشغيل. بعد ذلك ننتقل إلى F-19 ثم باقي الحرجيّات وبقية نطاق F-01…F-33 دون إعلان جاهزية للبيع.
