# نقطة حفظ F-30 — fix-6 — 6 ديسمبر 2026

**الحكم التجاري: لا يُباع.** أُغلقت بوابة F-30 على مسار المتصفح بعد قبول متكرر، وثُبتت على main بعد دمج PR #297 ثم PR #298، لكنها لا تغلق فجوة Electron/SQLite المعبأ على Windows ولا أي حرجة أخرى.

## نقطة البدء

- الفرع: `qa/f30-audit-20261206`.
- رأس الإصلاح الحاكم: `afa7c5b`، ثم دمج PR #297 في main عند `c019e8d`، ثم دمج PR #298 في main عند `0b214a99ed8183fd596d7998cda230a47c457fed`.
- المرجع الحاكم: GitHub؛ لم تُستخدم ملفات حساب سابق كمرجع.
- العيب الذي عولج: قبول F-30 كان متقطعًا؛ تداخلت callbacks الخاصة بـ Web Lock، فدخل تبويب ثانٍ إلى journal recovery نشط، وانتهى خارج النجاح والرفض حتى timeout.

## السبب المثبت

أثبت marker التشخيصي السابق تداخل `request → acquired` بين نافذتين: اكتسبت النافذة الثانية callback قبل انتهاء الأولى. أنشأت الأولى journal، فرأت الثانية journal حديثًا ودخلت `uncertainWrite` برسالة وجود عملية بيع تحتاج مراجعة/ما زالت جارية. أزيل marker بعد التشخيص؛ لا توجد instrumentation تشخيصية مقصودة في المصدر الحالي.

## إصلاح المصدر

- `src/lib/saleWriteJournal.ts`
  - journal يحمل `keys` و`startedAt`.
  - `beginSaleWrites` أصبح async وينتظر journal حديثًا حتى 8 ثوانٍ، ويرفض fail-closed journal بلا `startedAt` أو الأقدم من 15 ثانية أو المنتهي.
  - يتحقق من claim بعد `setItem`؛ لأن localStorage لا يوفر compare-and-swap، فإن callback الذي يجد journal مختلفًا يعيد المحاولة بدل أن ينجح ظاهريًا بنفس رقم الفاتورة.
  - لا يمنع persistence الطبيعي لمسودة السلة عندما لا يوجد recovery journal؛ الحماية cross-tab تعمل فقط أثناء وجود journal فعلي.
  - لا يحذف تبويب آخر journal stale أو journal نشطًا.
  - يحمي مفاتيح السلة ومفاتيح معاملة البيع من كتابات/حذوفات persistence المتأخرة.
  - يسجل الحذف داخل journal مثل الكتابة.
  - إذا فشل rollback جزئيًا، يبقي journal كدليل ويضع `startedAt=0` حتى ترفض إعادة المحاولة فورًا بدل الانتظار خلف حالة غير مؤكدة.
- `src/lib/localStorageHelper.ts`: الكتابة والحذف يمران بمسار journal-aware.
- `src/services/saleTransaction.ts`: ينتظر `beginSaleWrites`.

## Regression المحلي

- `saleTransaction.test.ts`: **10/10 ناجحة** بعد fix-6 وإصلاح claim race وحماية persistence، وتشمل rollback عند quota failure، حذف السلة داخل transaction، persistence الطبيعي للمسودة، منع تبويب آخر من حذف المسودة، منع الكتابة المتأخرة على مفتاح بيع محمي، رفض retry الفوري بعد rollback غير مكتمل، وإعادة المحاولة بعد فقدان reservation أمام تبويب منافس.
- فشل التشغيل الأول قبل جمع الاختبارات بسبب إعداد Vitest تاريخي يحل `./src/test/setup.ts` إلى `/home/ubuntu/retail-dec/repo/src/test/setup.ts` خارج worktree؛ لم يكن فشل مصدر. أُعيد التشغيل بإعداد مؤقت داخل worktree ثم حُذف، ونجحت 10/10.

## قبول F-30 على fresh build

الأمر شُغّل على preview ثابت `http://127.0.0.1:4192` بعد fresh build من الرأس النهائي، دون الاعتماد على Service Worker cache. محاولة الرأس الأول بعد إضافة `startedAt=0` سجلت `stock=5` عند 9/10: نافذتان أظهرتا نجاحًا بنفس `ACC-000001` لكن الحفظ الفعلي كان فاتورة واحدة؛ هذا أثبت race claim الثاني ولم يُقبل.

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
- المجموع على `afa7c5b`: **20/20**. الدليل الخام الأحدث في `/tmp/f30-afa7c5b-stock5` و`/tmp/f30-afa7c5b-last`؛ أما `/tmp/f30-pr6071fcd-stock5` فيحفظ محاولة 9/10 التي كشفت race claim قبل الإصلاح الثاني. أُعيدت فحوص regression المتعلقة بالتوقيت: `installmentIdentity` نجح **10/10** على UTC بعد جعل الاختبار حتميًا بـfake timers، وF-23 نجح **7/7** بما فيها offsets ‎-1/0/+1ms وSQLite.

## PR وCI النهائيان

- PR #297 دمج إصلاح F-30 المصدرية عند `c019e8d`، وكان CI الخاص به أخضرًا.
- PR #298: https://github.com/alf-2006/elahmed-retail-suite-main/pull/298 — تغيير اختبار فقط؛ أزال اعتماد `installmentIdentity` على millisecond ساعة النظام، ولم يغيّر عقد `[lastClosedAt, closedAt)` ولا مصدر `shiftData`.
- رأس PR #298: `38d4605`، وفحوص PR Frontend/Backend/Security/Vercel خضراء.
- بعد الدمج: main عند `0b214a99ed8183fd596d7998cda230a47c457fed`، وCI الأخضر هو run `47602881542`: Frontend وBackend وSecurity وbuild وDeploy Production ناجحة.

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

إغلاق توثيق F-30 على هذا الحد المتاح، إيقاف preview بعد انتهاء التحقق، ثم بدء بوابة F-19 بتوقيت القاهرة: إعادة تنفيذ حرفية، إصلاح مصدر إن ظهر عيب، regression، PR/CI على الفرع، دمج، وCI جديد على main. لا إعلان جاهزية للبيع.
