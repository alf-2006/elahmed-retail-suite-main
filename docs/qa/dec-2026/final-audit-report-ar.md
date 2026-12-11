# التقرير الختامي الصارم — الأحمد Retail Suite

**تاريخ التقرير:** 2026-12-06

**مرجع الحقيقة:** `origin/main@cbbf31ddc3471fbb2c1efa64a3432bdb20ba83d1`، PR #363 مدمج، وCI main run `47694454720` أخضر عند تحديث هذا التقرير.

**الحالة:** تقرير ختامي مقيد بالأدلة المنفذة والحدود المعلنة؛ ليس إعلان جاهزية للبيع.

**الحكم التجاري: لا يُباع.** يبقى هذا الحكم ما دامت حرجة مفتوحة أو راجعة، أو بوابة تشغيل خارجية مطلوبة بلا دليل فعلي قابل للمراجعة.

## 1. معيار الإغلاق

لا تُغلق واقعة قابلة للإعادة إلا بإصلاح مصدر عند الحاجة، واختبار regression مستقل، وإعادة تنفيذ حرفية للسيناريو الأصلي بدليل قبل/بعد، ثم خضرة CI الرأس وCI جديد أخضر على `main`. يميز هذا التقرير بين: ما ثبت على Web/local، وما ثبت في Windows hosted QA، وما بقي مفتوحًا بسبب غياب أثر تاريخي أو بيئة native/إنتاجية.

## 2. جدول الحرجيات

| القضية | المثبت حاليًا | الناقص المحدد | الحكم |
|---|---|---|---|
| F-07 | قبول Web/Chromium اصطناعي `1/1` على 13 بيعًا متتابعًا `ACC-000001..013` بإجمالي 16,900، وقبول الهوية/المرتجع `2/2`؛ ومحاولة Electron الأقدم موثقة كغير محسوبة بعد عدم فتح النافذة خلال 25 ثانية | الأثر الخام للواقعة الأصلية: sale IDs، سجل الدرج، النسخة قبل/بعد، وسبب فقد 15,700 وتكرار الرقم | مغلقة بحدود §32 (آلية مصلحة + تاريخية غير قابلة للإثبات موثقة)؛ الحكم التجاري لا يُباع للبوابات الخارجية |
| F-17 | إصلاح/اختبارات مسار التفعيل ووقت محقون ضمن Web/local | قبول native/Windows packaged للساعة والتلاعب بها على جهاز تشغيل فعلي وإصدار إنتاجي | مفتوحة حرجة/حد native |
| F-19 | قبول توقيت القاهرة بعد إصلاح حد التاريخ ضمن Web/local | Electron/SQLite المعبأ وWindows الميداني؛ لا يثبت Windows hosted smoke وحده ذلك | جزئية ومفتوحة خارجيًا |
| F-23 | قبول مستقل لإيداع الدرج وإعادة الحساب ضمن العقد المقبول | لا يثبت هذا كل قراءات الداشبورد التاريخية أو أجهزة متعددة | مغلقة ضمن حدود الدليل |
| F-24 | اختبارات synthetic للتكلفة/FIFO/المرتجع والتالف، واختبار clean-store لا ينشئ سجلات demo | إعادة تنفيذ المسار التاريخي على native/packaged مع دفتر إنتاج يفسر التكلفة الصفرية/خسارة 50,000 | مفتوحة حرجة |
| F-30 | قبول Web/local للتزامن/العداد، وWindows hosted smoke عام | تزامن أجهزة متجر حقيقي و`retail_prod.sqlite`/WAL عبر عدة أجهزة | جزئية؛ لا تغلق بوابة المتجر |

## 3. المطابقة النهائية F-01…F-33 — 2026-12-06

| المعرف | المثبت | الناقص المحدد | الحكم الحالي |
|---|---|---|---|
| F-01 | PR #344، `F01F32WebLocalAcceptance.test.tsx`: شرح إعدادات الفاتورة، حفظ/قراءة شكل legacy، وترحيل aliases `shopName`/`legalSuffix`/`branchName` عبر `normalizeSettings` | لا يثبت كل أشكال بيانات المتجر القديمة في production المعبأ؛ الحد مقصور على العقد المقبول Web/local | مغلقة Web/local فقط |
| F-02 | PR #239 عرّب اسم الفرع الافتراضي | قبول Server/WAL فعلي وتزامن server؛ لا تُعد ترجمة الاسم دليل تزامن | مفتوحة جزئيًا |
| F-03 | PR #241 ومسار الإيداع يثبتان التأكيد، الإلغاء وعدم تسجيل حركة عند الإلغاء ضمن Web/local | جهاز خزنة/نقد حقيقي | مغلقة Web/local فقط |
| F-04 | PR #251 أصلح اللفظ، وقبول المحفظة يثبت تحديث الرصيد بعد الإيداع/السحب وإعادة الفتح ضمن Web/local | قبول native/متعدد الأجهزة ودفتر تاريخي | جزئية ضمن البيئة |
| F-05 | PR #240/#248 واختبار قبول الاستيراد يثبتان عدم مضاعفة الهوية في إعادة الاستيراد ضمن المسار المقبول | أثر تاريخي الـ280 صنفًا/الإعادة القديمة وبيانات متجر حقيقية | مغلقة ضمن Web/local فقط |
| F-06 | قبول الاستيراد يثبت إغلاق الحوار بعد النجاح وبقاءه عند `QuotaExceededError` | صفحة/دفتر إنتاج خارجي | مغلقة Web/local فقط |
| F-07 | انظر جدول الحرجيات و§32 | نسبة الواقعة التاريخية غير قابلة للإثبات (موثقة)؛ تنفيذ الاستعادة داخل Windows المعبأ ضمن بوابة المتجر | مغلقة بحدود §32 |
| F-08 | PR #238 يثبت إصلاح حد وقت الإقفال؛ قبول الجلسة يثبت السلوك ضمن الوردية | قبول native مستقل يثبت أرقام الإقفال وتحديث الجلسة تلقائيًا بعد إعادة الفتح | جزئية |
| F-09 | PR #344، `CheckoutSidebarCreditF09.test.tsx` **2/2**: بيع آجل حقيقي، دين عميل **1,500**، خفض المخزون، درج نقدي بلا حركة، وإعادة قراءة الحالة؛ ومنع البيع الآجل للعميل النقدي | لا يثبت Electron/SQLite أو جهاز متجر حقيقي | مغلقة Web/local فقط |
| F-10 | قبول مستقل يثبت عرض «متبقي للدفع» ومنع الإجمالي السالب | لا توسعة إلى native/طابعة | مغلقة Web/local |
| F-11 | PR #255 وقبول البيع يثبتان بقاء رسالة النجاح حتى اختيار «بيع جديد» وإعادة الطباعة | لا يثبت ذلك جهاز متجر حقيقي | مغلقة Web/local |
| F-12 | قبول `1/1`: 41 فاتورة/3 صفحات، وترقيم الصفحات، و`expectedCash=4100` داخل الوردية بعد تصحيح fixture الزمن | لا يثبت أحداثًا خارج الوردية؛ ذلك غير مدعى | مغلقة ضمن فترة القبول فقط |
| F-13 | PR #344، `PurchaseInvoicesUnlinkedAcceptance.test.tsx` **2/2**: رفض آمن بلا فاتورة/دين/حركة/مخزون، وتأكيد بند حر بقيمة **250** ينتج فاتورة واحدة، دين مورد كامل **250**، حركة purchase واحدة، وصفر مخزون/دفعات/FIFO؛ وقبول تقرير المقدم **1/1** مستقل | لا يثبت Electron/SQLite أو Windows؛ مسار البند الحر مصنف خدمة/مصروف لا صنف مخزني ضمن القبول | مغلقة Web/local فقط |
| F-14 | PR #338، merge `a2a99e68...`، CI main `47649371271`؛ quota للشراء/الصيانة/المصروف/المرتجع مع رسالة وصفر سجل وهمي وإعادة محاولة برقم فريد | Electron/SQLite native وWindows packaged | مغلقة Web/local فقط |
| F-15 | PR #321 وCI main `47643789487`؛ قبول العجز/الزيادة/المطابقة ونافذة التأكيد على صفحة الإقفال | لا يثبت خزنة فعلية أو جهاز نقد | مغلقة Web/local فقط |
| F-16 | `f16BackupRestoreRestartAcceptance.test.ts` `1/1`، وbackup suites ضمن نتيجة الجولة الثالثة؛ استعادة عميل/بيع/دين/إعدادات ثم قراءة fresh modules | قبول native/قاعدة إنتاج وتزامن النسخ على أجهزة | مغلقة Web/local؛ حدود native مفتوحة |
| F-17 | اختبارات وقت/تفعيل synthetic فقط | قبول Electron/SQLite المعبأ وWindows الفعلي لسيناريو الساعة | مفتوحة حرجة |
| F-18 | قبول الإعدادات يثبت حفظًا ثانيًا بقيم مختلفة واستبدال القديمة والانعكاس بعد remount؛ قبول افتتاح المورد 1,100 يثبت الافتتاح فقط | حركة شراء/دفع حقيقية تفسر انحراف المورد التاريخي 1,100؛ لا أثر خام | مغلقة جزئيًا |
| F-19 | قبول تاريخ القاهرة Web/local وإصلاح حد الفترة | packaged/native/Windows ميداني | جزئية |
| F-20 | PR #325 وCI main `47628077275`: quota على checkout الحقيقي مع rollback، واتساق Reports/Dashboard: 15,800 إجمالي، 150 مرتجعات، 15,650 صافي، و999 خارج الفترة مستبعد؛ حد كتابة العداد عولج لاحقًا في PR #326 وCI `47629500791` | حدود المستدعين/الأجهزة غير المثبتة | مغلقة Web/local فقط |
| F-21 | اختبار `RepairPartsAndMaintenanceF21Acceptance.test.tsx` `3/3`، والمساند `24/24`؛ PR #340 عند `1c034d35...` وCI main `47651255516` | Electron/SQLite native، `retail_prod.sqlite`، متجر/طابعة حقيقية | مغلقة Web/local فقط |
| F-22 | PR #344، `InstallmentsF22Acceptance.test.tsx` **2/2**، هوية العقد **6/6**، وهوية الفاتورة **1/1**؛ العقد مربوط بعميل CRM واسم المحل ظاهر في القالب، ولا ينشئ سجل `SALES` أو فاتورة POS | التصميم مستقل عن POS؛ لا يثبت Electron/SQLite، ولا يوسّع الدليل إلى أجهزة أو طابعة حقيقية | مغلقة Web/local بتصميم مستقل مثبت |
| F-23 | قبول الإيداع وإعادة حساب الدرج ضمن العقد المقبول | لا يغلق قراءة تاريخية أخرى أو multi-device | مغلقة ضمن حدود الدليل |
| F-24 | `saleTenderCommit`/FIFO واختبارات التالف synthetic، و`cleanStoreKpi` يثبت صفر demo بعد migration/reopen | packaged/native مع دفتر يثبت سبب التكلفة الصفرية وخسارة التالف التاريخية | مفتوحة حرجة |
| F-25 | clean-store/KPI يقيس الحالة الجديدة بعد migration؛ اختبارات المؤشرات لا تعيد بناء دفتر المتجر التاريخي | أثر يثبت إزالة خلط الأرصدة التاريخية وبيع demo 50,000 من الداشبورد القديم | مفتوحة جزئيًا |
| F-26 | قبول إعدادات الفاتورة/المعاينة يثبت الحفظ ومخرجات القالب ضمن Web/local | طابعة فعلية أو متجر حقيقي | مغلقة Web/local فقط |
| F-27 | PR #333 وCI main `47643789487`؛ قبول `2/2` يثبت النقر/RTL والتمييز المرئي الحصري و`aria-selected` | لا يثبت packaged/طابعة | مغلقة Web/local فقط |
| F-28 | قبول مسار زر المسح والتحذير والإلغاء يثبت عدم المسح عند الإلغاء ضمن البيئة المقبولة | لا يثبت دفتر متجر حقيقي أو recovery خارجي | مغلقة ضمن المسار المقبول |
| F-29 | قبول فتح الدليل من المسار الحقيقي `8/8`، وPR #335 يضم الدليل العربي | تدريب كاشير ميداني ومثبت Windows/أول يوم موقّع | مفتوحة جزئيًا |
| F-30 | اختبارات Web/local للعداد/الكتابة؛ Windows QA العام أثبت packaged smoke فقط | قبول تنافس أجهزة حقيقي و`retail_prod.sqlite` متعدد الأجهزة | جزئية |
| F-31 | PR #344 أصلح `src/services/invoicePrinter.ts` ليعرض `Sale.employee` بصيغة `الكاشير: ...`؛ regression مستقل، وقبول UI `F31CashierIdentityAcceptance.test.tsx` يثبت قبل/بعد: الحقل موجود لكن HTML لم يعرضه، وبعد الإصلاح يظهر `الكاشير: كاشير F31 الحقيقي` في بيع حقيقي | لا يثبت طابعة فعلية أو Windows متجر؛ الدليل HTML/Web/local | مغلقة Web/local فقط |
| F-32 | PR #344، `F01F32WebLocalAcceptance.test.tsx`: البحث بالاسم في `CustomerSelector` يعيد customer ID حقيقيًا، و`prepareSalesForExport` يحتفظ بـ`customerName`/`customerId` والمبلغ **320** في صف تقرير المبيعات | لا يُدّعى أن كل واجهات التقارير الإنتاجية تعرض بيانات العميل؛ الدليل يثبت المسار والـexport المقبولين فقط | مغلقة Web/local فقط |
| F-33 | PR #335، قبول مصفوفة الأدوار `14/14` عبر الإجراءات المالية ضمن Web/local، CI main `47645164256` | Server RBAC وElectron/SQLite packaged وتعدد الأجهزة | مغلقة Web/local فقط |

## 4. الجولة الثالثة — نتائج قابلة للمراجعة

- **Backup/restore/permissions:** تشغيل مستقل على `origin/main` لسبع مجموعات اختبار أعطى **38/38**: اكتمال backup، checksum وقبول الملف السليم ورفض الملف المعدل/بلا checksum، atomic rollback عند `QuotaExceededError`، full/partial restore، fresh-module restart في F-16، وعدم تصدير session/recovery code. اختبار الصلاحيات أعطى **6/6**: اكتشاف users في صيغتي manifest وlocalStorage، منع الاستعادة دون صلاحية users والسماح بالنسخ التي لا تحتوي users.
- **نسخة احتياطية تالفة:** التعديل بعد الإنشاء رُفض بنتيجة `ok=false` وسبب متعلق بالبصمة؛ وفشل الكتابة في منتصف restore أعاد المفاتيح القديمة بدل ترك حالة جزئية. هذا قبول localStorage، وليس تلف ملف SQLite إنتاجي.
- **الصلاحيات:** النتيجة الرقمية هي `backupPermissions.test.ts` **6/6**. لا تُحوّل إلى إثبات صلاحيات Windows filesystem أو server ACL.
- **الحجم والأداء:** `scripts/volume-harness.mjs` لم ينتج تقريرًا رقميًا. التشغيل الموصوف (`100` منتج، `500` فاتورة، `3` قياسات) فشل قبل إنشاء قاعدة البيانات بالرسالة الحرفية: `better_sqlite3.node: invalid ELF header`. لذلك لا يوجد رقم حجم/زمن صالح للنشر، ولا يجوز اختراع median/p95 أو حجم SQLite. السبب حد native في Sandbox، وليس نتيجة أداء.
- **الطباعة:** `printLayout.test.ts` أعطى **4/4**: فاتورة بيع وإيصال صيانة على عرضي `58mm` و`80mm` مع نص عربي طويل، التفاف الكلمات، وعدم قيم CSS الثابتة المخالفة. هذه معاينة HTML/CSS فقط. لم يُنفذ قبول A4 رقمي صريح في الجولة، ولم تُوصل طابعة 58/80 أو A4 حقيقية؛ A4 والطابعة الفعلية غير مثبتين.
- **عيب سعة التخزين:** إصلاح F-20 جعل فشل الحصة مرئيًا وذرّيًا، مع rollback وصفر فاتورة/حركة/خصم مخزون، ثم إعادة المحاولة بعد تحرير الحصة. أصلح حد عداد الفاتورة أيضًا لمنع نجاح بيع برقم غير مثبت. الإثبات Web/local؛ benchmark SQLite/native وسلوك جهاز متجر ممتلئ غير مثبت.

## 5. packaged/hosted وF-07/F-17/F-24

بعد دمج تغيير المصدر في `invoicePrinter.ts`، أُعيد تشغيل `windows-qa-installer.yml` على `main@e2be806b05644fafcb6c93e8126afa01b6fec84c` في run [47657791357](https://github.com/alf-2006/elahmed-retail-suite-main/actions/runs/47657791357). artifact ID هو `15991850395`، والـinstaller `ElAhmedRetail-QA-NOT-FOR-SALE-3.1.2-rc.1-x64-Setup.exe` حجمه **112,889,828 bytes** (`107.66 MiB`) وSHA256 هو `4e2ed8a04b78b7d7c54288129263ecb17bd6985cf198710958197e5e69722027`، وطابق `SHA256SUMS.txt` و`qa-manifest.json` بعد تنزيل artifact محليًا.

نجح smoke المعبأ: تثبيت NSIS صامت، `packaged=true`، SQLite integrity، write/reopen، startup migration، تحميل renderer و`preloadIPC=pong`، مع `better-sqlite3 12.6.2` وElectron `33.4.11`. الحزمة `unsigned` و`QA-only` و`publish=never`، ونسخة الترخيص ephemeral ولم تُسجل.

هذا workflow لا ينفذ سيناريوهات الأعمال الخاصة بـF-07 أو F-17 أو F-24؛ لا ينشئ سلسلة الفواتير التاريخية، ولا يحقن التلاعب بالساعة، ولا يعيد تكلفة/FIFO/مرتجع/دفتر التالف على البيانات الإنتاجية. لذلك لا يُنسب smoke العام إلى هذه البنود. قبول Electron/SQLite المحلي الإضافي ما زال محدودًا ببيئة Sandbox بسبب `invalid ELF header`، وF-07 التاريخية بلا أثر خام يثبت سبب فقد **15,700** أو التكرار. لا يثبت هذا التشغيل Windows متجر حقيقيًا، أو توقيعًا، أو طابعة، أو تزامن SQLite متعدد الأجهزة.

## 6. ما ينقص للوصول إلى 10/10

1. استخراج أثر F-07 الخام الذي يثبت سبب فقد 15,700 وتكرار رقم الفاتورة، ثم إصلاح مصدر/regression وإعادة تنفيذ السيناريو إن أمكن؛ وإلا تبقى الواقعة مفتوحة.
2. تنفيذ قبول F-17 native/Windows للساعة والتفعيل، لا synthetic Web فقط.
3. تنفيذ قبول F-24 packaged/native لمسار التكلفة/FIFO/المرتجع والتالف مع دفتر إنتاج يفسر السجلات التاريخية.
4. استكمال الحدود الجزئية المتبقية بالاسم: F-02/F-04/F-08/F-18/F-25/F-29/F-30؛ أما F-01/F-09/F-13/F-22/F-31/F-32 فأغلقت فقط ضمن حدود Web/local الموضحة في الجدول.
5. تشغيل installer على Windows متجر حقيقي، توقيعه، والتحقق من التحديث/التوزيع وفق سياسة الإصدار.
6. توصيل طابعة حرارية فعلية واختبار 58/80 مم، وتنفيذ قبول A4 فعلي؛ المعاينة الحالية ليست طباعة.
7. اختبار تزامن عدة أجهزة وقاعدة `retail_prod.sqlite` مع WAL/locking والنسخ والاستعادة التالفة.
8. تدوير `VITE_LICENSE_SECRET` الإنتاجي خارج Git، ثم تحقق الترخيص والتجربة دون تسجيل السر، وإتمام تدريب الكاشير الميداني وتوقيع checklist اليوم الأول.

## 7. الملخص الختامي

**أُغلق ضمن Web/local:** F-01، F-03، F-05، F-06، F-09، F-10، F-11، F-13، F-14، F-15، F-20، F-21، F-22، F-23، F-26، F-27، F-28، F-31، F-32، F-33، مع حدود كل بند كما في الجدول. وتبقى F-04/F-08/F-12/F-16/F-18/F-19 مثبتة جزئيًا أو بحدودها السابقة.

**ما بقي مفتوحًا أو جزئيًا:** F-02/F-04/F-07 التاريخية/F-08/F-17/F-18 التاريخية/F-19/F-24/F-25/F-29/F-30، إضافة إلى حدود Electron/SQLite وWindows الميداني. Windows hosted QA مغلق فقط كنطاق QA غير موقّع، وليس بوابة متجر.

**البوابات الخارجية بالاسم:** Windows متجر حقيقي، توقيع installer، طابعة حرارية حقيقية وA4، تزامن أجهزة متعددة و`retail_prod.sqlite`، تدوير `VITE_LICENSE_SECRET` خارج Git، تدريب كاشير ميداني، والأثر الخام لواقعة F-07. الرصيد/الائتمان المذكور في نقطة التسليم هو `93,539 Events`؛ لم يحدث شراء أو تغيير خطة أو حساب.

حتى إغلاق هذه الحرجيات والبوابات بدليل قابل للمراجعة، الحكم التجاري النهائي هو: **لا يُباع**.


## 8. موجة الأدلة المتبقية — محاولة 2026-12-06

أُعيد تشغيل بوابات الجودة المحلية بعد آخر `main`: `npm run typecheck` و`npm run lint` و`npm run check:architecture` نجحت. التشغيل الكامل الصحيح باستخدام إعداد Vitest مؤقت بمسارات مطلقة داخل worktree جمع **255 ملفًا / 1,552 اختبارًا**؛ نجح **246 ملفًا / 1,485 اختبارًا**، وفشل **9 ملفات / 67 اختبارًا** قبل تنفيذ assertions بسبب native binary غير صالح (`better_sqlite3.node: invalid ELF header`). الملفات المتأثرة هي: `installmentSqlite.test.ts`، `purchaseReturnSqlite.test.ts`، `shiftDepositReconciliation.test.ts`، `backupRestoreAcceptance.test.ts`، `cleanStoreKpi.test.ts`، `damagedStockIpc.test.ts`، `saleCheckout.test.ts`، `saleIntegrityIpc.test.ts`، و`shiftSummary.test.ts`. لا تُحسب هذه النتيجة خضراء ولا تُنسب إلى عيب منتج؛ لكنها أيضًا لا تثبت قبول Electron/SQLite المحلي.

شغّل `scripts/volume-harness.mjs` على fixture صريح **100 منتج / 500 فاتورة / 3 قياسات**؛ فشل قبل إنشاء SQLite وبلا أرقام بسبب نفس الخطأ الحرفي `better_sqlite3.node: invalid ELF header`. لذلك لا يوجد حجم DB أو median/p95 صالح للنشر. فحص Backend المحلي لم يُشغّل لأن `server/node_modules` غير موجود؛ لم يُنفذ `npm install` كحل صامت، ويظل CI main هو دليل Backend الرسمي.

فحص F-02 أثبت وجود `server/src/index.ts` وPrisma/PostgreSQL في الشجرة، لكنه لم يجد دليلًا أن العميل المنشور يستهلك هذا المسار؛ `src/lib/repoAbstraction.ts` يترك API غير مفعّل ما لم يُضبط `VITE_API_BASE`. لذلك F-02 تبقى مفتوحة: لا يُحوّل وجود Backend منفصل أو WAL المحلي إلى قبول Server/WAL متعدد العملاء.

لم تُغلق F-17/F-19/F-24/F-08/F-30 أو F-18/F-25/F-04/F-29 بهذه الموجة: Windows QA السابق `47657791357` كان smoke عامًا ولم ينفذ business scenarios المطلوبة، والاختبارات native المحلية محجوبة بالـELF الخطأ. قبول F-30 متعدد الأجهزة، F-17 ساعة/ترخيص على packaged، F-24 دفتر FIFO/COGS/تالف packaged، F-08 packaged shift reopen، وF-19 packaged Cairo boundary يحتاج workflow/harness مخصصًا على Windows مع دليل مستقل؛ لا يُستبدل ذلك بالـsmoke العام.

تظل حدود الجولة الثالثة كما هي: backup التالف المثبت حاليًا localStorage لا SQLite إنتاجي، معاينة 58/80 مم **4/4** بلا طابعة، وA4/الطابعة الحقيقية غير مثبتين. لا توجد أرقام أداء مصطنعة. الحكم التجاري: **لا يُباع**.

## 9. تصحيح نتيجة native وBackend — 2026-12-06

الفقرة السابقة عن `invalid ELF header` كانت نتيجة المحاولة الأولى قبل إصلاح البيئة، وليست النتيجة النهائية لهذه الجولة. نُفّذ `npm rebuild better-sqlite3 --build-from-source` ونجح حرفيًا (`rebuilt dependencies successfully`). بعد ذلك أُعيد تشغيل الملفات التسعة المطلوبة باستخدام إعداد Vitest مؤقت ذي مسارات مطلقة داخل worktree، ونجحت **9/9 ملفات و71/71 اختبارًا**: `installmentSqlite`، `purchaseReturnSqlite`، `shiftDepositReconciliation`، `backupRestoreAcceptance`، `cleanStoreKpi`، `damagedStockIpc`، `saleCheckout`، `saleIntegrityIpc`، و`shiftSummary`. ثم أُعيدت الحزمة الكاملة بالمسار المصحح: **255/255 ملفًا و1,552/1,552 اختبارًا**، مدة التشغيل `92.85s`. هذه نتيجة native Linux/Node محلية؛ لا تُحوّلها إلى قبول Windows packaged أو متجر أو أجهزة متعددة.

أُعيد تشغيل `scripts/volume-harness.mjs` على **100 منتج / 500 فاتورة / 3 قياسات** بعد الإصلاح، ونجح مع **1,250 سطرًا**، SQLite `3.51.2`، `journal_mode=wal`، `page_count=84`، `page_size=4096`، `buildMs=12.139`، ونتائج التقرير المتوقعة **168 فاتورة / 837 كمية / إجمالي 13,976.61 / تكلفة 8,716.75 / ربح 5,259.86**. الأزمنة المسجلة: بحث exact median/p95=`0.0069/0.0335ms`، prefix=`0.0289/0.0396ms`، التقرير=`0.5011/0.5401ms`، integrity=`0.1351/0.1372ms`. هذه SQL-only على Linux، ولا تقيس React/IPC/network ولا تصلح ادعاء أداء متجر.

بعد تثبيت `server` dependencies من lockfile، نجح `npm run typecheck:server` و`server npm run build`، ونجحت اختبارات Backend **26/26** في suiteين (`validation.test.ts`, `stockAdjust.test.ts`). لم تُنفذ PostgreSQL/Redis multi-client acceptance لأن لا قاعدة اختبار تشغيلية موصولة في هذه البيئة؛ كما يظل source wiring صريحًا: `src/lib/repoAbstraction.ts:40` لا يفعّل API إلا عند ضبط `VITE_API_BASE`. لذلك F-02 Server/WAL وتزامن العميل المنشور تبقيان مفتوحتين، رغم نجاح بوابة النوع والبناء والاختبارات الوحدية.

رأس GitHub بعد دمج PR #346 التوثيقي هو `main@09c1cd51e779d0df13424d1285a209bb45120b88`، وCI main run `47664242915` أخضر. لم يتغير source أو workflow في PR #346، لذلك لا يلزم Windows QA جديد بسببه؛ آخر Windows QA يبقى run `47657791357` كـhosted/unsigned smoke فقط، وليس قبول business packaged. الحكم التجاري لم يتغير: **لا يُباع**.

## 10. موجة native/Electron الموسعة — 2026-12-06

بعد نجاح Node rebuild، أُعيد بناء `better-sqlite3` لـElectron `33.4.11` عبر `npx @electron/rebuild -f -w better-sqlite3 --version 33.4.11 --arch x64`، والنتيجة الحرفية `Rebuild Complete`. شُغّل `scripts/qa-backup-electron.cjs` عبر Electron الحقيقي (Electron `33.4.11`، modules `130`) على schema الإنتاج المؤقت؛ نجحت **6/6**: healthy full-schema exact match (**51 جدولًا**، SHA `dce370fecd9f4d85f2ff33329cb52a788583ab46f8acdf6c7e3541d8893b2b02`)، corrupt رفض بلا تغيير، truncated رفض بلا تغيير، partial/missing-table رفض بلا تغيير، mid-restore trigger rollback مع SHA قبل/بعد `a66265591d0261fa6dfd6d3e13f01cf5548b0ed41870ccdd9e22890b5c08b5a0`، ثم retry ناجح. هذا قبول Electron/SQLite محلي حقيقي للنسخ/الاستعادة والتالف، لكنه ليس Windows hosted packaged ولا متجرًا.

بعد انتهاء harness أُعيد `better-sqlite3` إلى Node عبر `npm rebuild better-sqlite3 --build-from-source` ونجح. قياس volume الموسع المؤقت على **100 منتج / 500 فاتورة / 500 سطر / 3 قياسات** سجّل WAL، SQLite `3.51.2`، `page_count=21` و`page_size=4096`: sale commit median/p95=`0.0586/0.3027ms`، backup=`1.3776/2.4268ms`، restore+integrity=`1.0991/1.5803ms`. هذه أرقام SQLite-only وليست React/IPC/network أو Windows.

قبول التزامن native المؤقت على نفس ملف SQLite/WAL أثبت حالة 2 وحدات: commitان، خصم نهائي `0`، فاتورتان فريدتان، `integrity_check=ok`؛ وحالة آخر وحدة: commit واحد ورفض واحد، فاتورة واحدة، `integrity_check=ok`. الحد الصريح: الاختبار sequential داخل العملية وليس عمليتي Electron/OS مستقلتين أو أجهزة متعددة، لذلك F-30 لا تُغلق packaged.

الاختبارات المستهدفة بعد إعادة ABI إلى Node: F-17/F-19 المنطقية **5 ملفات/85 اختبارًا**، F-24/F-08/F-04 native **7 ملفات/47 اختبارًا**، F-18/F-25/F-29/F-30 الحالية **7 ملفات/38 اختبارًا**، وقبول الطباعة الرقمي A4/58/80 **5 ملفات/45 اختبارًا**. A4 يثبت CSS/layout ومقاييس `A4` والهوامش وعدم قص المحتوى؛ لا يثبت print-to-PDF أو طابعة حقيقية. F-17/F-19/F-24/F-08/F-29 تبقى مفتوحة كـpackaged business acceptance لعدم وجود harness مستقل يقود التطبيق المعبأ لكل سيناريو.

ما لم يُنفذ بعد في هذه الموجة: عميلان متزامنان فعليًا ضد PostgreSQL/Prisma مع `VITE_API_BASE`، تدفق F-29 الكامل (تثبيت جديد ثم تجربة/ترخيص ثم إعداد ثم بيع أول ومساعدة)، ودفتر F-18/آلية انحراف `1,100` وF-25 demo مقابل الحقيقي على التقارير الكاملة. لا يجوز تحويل الاختبارات الحالية أو harness المؤقت إلى إغلاق لهذه البنود. الحكم التجاري: **لا يُباع**.

## 11. تحديث بوابة Windows بعد PR #363 — 2026-12-06 22:08 EET

بعد خضرة رأس PR #363 في run `47694156672` ودمجه إلى `main@cbbf31ddc3471fbb2c1efa64a3432bdb20ba83d1`، نجح CI الرئيسي `47694454720`. أُعيد تشغيل workflow `windows-qa-installer.yml` على هذا الرأس في run `47694763705`، وانتهى **FAILURE** في خطوة smoke الخاصة بالمثبت المعبأ.

إضافة retry في `scripts/qa/windows-smoke.cjs` تستخدم القراءة المستقلة الحقيقية نفسها (`better-sqlite3`، `readonly: true`، ملف `retail_prod.sqlite` الحقيقي) حتى 10 محاولات بفاصل 100ms، دون SQL كتابة صناعية، ودون تخفيف assertion أو استبدال مسار IPC. نتيجة التشغيل لم تحقق قبول packaged: سجل الـhandler داخل artifact يثبت:

- `db-sync:products:add`: `changes:1` وصف كامل للصف `qa-packaged-product`.
- `db-sync:product_batches:add`: `changes:1` وصف كامل للصف `qa-packaged-batch`.
- بعدها فشل smoke عند `sendSync` التالية برسالة Playwright الحرفية: `page.evaluate: Target page, context or browser has been closed` في `windows-smoke.cjs:136:49`، مع stack من `runPackagedBusinessAcceptance`، وليس برسالة SQLite أو exception من handler.

الـartifact `windows-qa-startup-diagnostics-cbbf31ddc3471fbb2c1efa64a3432bdb20ba83d1` يحتوي `windows-startup.log` (2517 bytes). السجل يثبت `Database initialized` و`Data migration completed` و`IPC handlers registered` و`did-finish-load`، ثم traces الإدخالين، ولا يحتوي `Fatal startup error` أو `Uncaught exception` أو native crash. عملية Electron لم تُثبت كسبب أصلي؛ رسالة إغلاق السياق ظهرت أثناء smoke قبل cleanup.

الاستنتاج المسموح: #363 أضاف حد انتظار محدودًا، لكنه **لم يثبت** أن القراءة المستقلة ترى صف الدفعة على Windows hosted، ولم يغلق قبول Electron/SQLite المعبأ أو F-19/F-24/F-30. لا يجوز إعلان root fix أو packaged acceptance، ولا يجوز استنتاج أن handler فشل: الكتابة داخل اتصال handler نجحت بدليل `changes:1`. تبقى الفرضية التشغيلية المقيدة هي مشكلة visibility/reader lifecycle في مسار القارئ readonly المستقل أو إغلاق السياق على Windows hosted، من غير root cause مثبت.

حدود التشغيل: Windows GitHub-hosted فقط، unsigned QA installer، ليس Windows متجرًا حقيقيًا، ولا طابعة أو توقيعًا أو تزامن أجهزة متعددة. يحتفظ GitHub بسجل run `47694763705` والـartifact؛ لا تُحذف محاولات الفشل السابقة. الحكم التجاري لم يتغير: **لا يُباع**.


## 12. Windows QA #22 — per-attempt raw trace — 2026-12-06 23:20 EET

على `main@3e0877dda3d9d9e34a7d72142eb5c68e2d30dd0d`، وبعد دمج PR #365 وCI main `47700309348` الأخضر، شُغّل Windows QA #22 في run [47701272422](https://github.com/alf-2006/elahmed-retail-suite-main/actions/runs/47701272422). النتيجة **FAILURE** في `Smoke test actual installed executable on hosted Windows VM`، exit code 1. تخطيتا `Measure installer, hash and write provenance manifest` و`Upload unsigned QA installer and provenance`، ولذلك **لا يوجد SHA256 للمثبت في هذا التشغيل** ولا يجوز اختراع واحد.

الـartifact الوحيد هو `windows-qa-startup-diagnostics-3e0877dda3d9d9e34a7d72142eb5c68e2d30dd0d`، GitHub artifact ID `16009208517`، وحجم archive في GitHub `1,181 bytes`. بعد تنزيله: `windows-startup.log` = 2,517 bytes وSHA256 `d1f8c54411c02cf3ae94a83570df75381e862638b12e3ea60ddae0aebb33b914`؛ `windows-read-retry.log` = 578 bytes وSHA256 `4f799ffe99b2ba5358f04d8f9b14ecfbc0959bed47b4d3589a696af5ce8f1098`. SHA256 لأرشيف artifact ZIP الذي نُزّل محليًا هو `bb4c55cd080a5a7b07101d0bd231132508acbe3e5222b85608190e0c7e52d03c`؛ هذا **هاش artifact archive، وليس هاش installer**.

الـraw trace الكامل من `windows-read-retry.log` (القارئ المستقل readonly الحقيقي، بلا كتابة صناعية) هو:

```text
product-after-ipc-insert: attempt 1, 24ms, row {id: qa-packaged-product, quantity: 2}
batch-after-ipc-insert: attempt 1, 7ms, null
batch-after-ipc-insert: attempt 2, 7ms, row {id: qa-packaged-batch, remainingQty: 2}
damage-product-after-ipc-insert: attempt 1, 9ms, null
damage-product-after-ipc-insert: attempt 2, 4ms, row {id: qa-packaged-damage-product, quantity: 2}
```

إجمالي القراءات المسجلة **5**: المنتج 1/1، الدفعة 2/2، ومنتج التلف 2/2. هذا يثبت أن retry وصل إلى الصف في القراءة الثانية للدفعة والتلف، لكنه لا يثبت قبول الأعمال المعبأة كاملة: بعد ذلك سجل الـjob traces `changes:1` وصفًا كاملًا لإضافتي المنتج والدفعة ومنتج التلف، ثم `PACKAGED ELECTRON PROCESS EXIT: code=0 signal=null`، وفشل عند تقييم الحالة النهائية برسالة `electronApplication.evaluate: TypeError: The "path" argument must be of type string. Received undefined` في `windows-smoke.cjs:298:37`. startup log لا يحتوي `Fatal startup error` أو `Uncaught exception` أو native crash.

الاستنتاج المقيد: PR #365 أثبت قابلية تسجيل المحاولات وأظهر أن القراءة readonly قد تنتقل من `null` إلى `row` خلال 100ms، لكنه لم يثبت root cause لخروج العملية ولم يحقق smoke ناجحًا. تبقى F-19/F-24/F-30 وبوابة Electron/SQLite packaged مفتوحة؛ لا يُغلق أي critical بهذا التشغيل. الحد هو Windows GitHub-hosted unsigned QA فقط، وليس متجرًا حقيقيًا أو توقيعًا أو طابعة أو تزامن أجهزة متعددة. الحكم التجاري: **لا يُباع**.

## 13. ملحق Windows packaged QA #25–#29 — 2026-12-07

هذا الملحق append-only ويصحح الحالة الزمنية دون إعادة كتابة الأقسام السابقة. مرجع GitHub الحالي هو `main@9aa59b704df9e08da68ff2b59915740fb0d2e2e7` بعد دمج PR #372، وCI الرئيسي `47718687234` أخضر. دُمجت إصلاحات harness المتتابعة: PR #370 (`244f4dc6`) مرر `packagedDatabaseModule` إلى قراءة `dbState`، PR #371 (`a2b224e7`) أضاف breadcrumbs lifecycle/handler، وPR #372 (`9aa59b70`) سجّل خطأ commit التلف واشتَرط `{ok:true,item}`. فحوص الرأس كانت خضراء: #370 run `47714788300`، #371 run `47716607092`، #372 run `47718385842`.

| QA | main/commit | النتيجة الحرفية | artifact diagnostics | installer SHA |
|---|---|---|---|---|
| #25 / `47713722061` | `1f481f4` | `page.evaluate: Target page, context or browser has been closed` عند `sendSync` بعد دفعة التلف؛ 5 قراءات: product 1/1، batch 2/2، damage-product 2/2 | ID `16014412575`، 1,220 bytes؛ `windows-startup.log` SHA `aa5e33ad3cd8dc1e3e1335d4f6bcb84c3f63200da029f25b7544b2aaa52486b8`؛ retry SHA `437364bc7ecf24a9341ca489b782a2d7dcd6a497254e261042a6f09c87f59e6c` | غير موجود؛ manifest متخطٍ |
| #26 / `47715560153` | `244f4dc6` | نفس إغلاق الصفحة عند `windows-smoke.cjs:304` قبل `qa-damage-batch`؛ 5 قراءات: 1/1، 2/2، 2/2 | ID `16016001049`، 1,183 bytes؛ startup SHA `bdd5c35c10e905b9985937aec18dd23b23b3c7e5264d656d08b700ff8018e94e`؛ retry SHA `eee931126740537cf57d97564637e9d0902da8ad0eeddf126b8d172c4761f574` | غير موجود |
| #27 / `47717326632` | `a2b224e7` | لم يكن crash: breadcrumbs أثبتت دخول/خروج `qa-damage-batch` (`changes:1`) وخروج Electron طبيعيًا `code=0`؛ final assertion أثبتت quantity التلف `2` بدل `0` عند `windows-smoke.cjs:341` | ID `16016625963`، 1,266 bytes؛ startup SHA `5c8df9857fd3bc8938296eef586b7720032ef76b6603cdb5b438f10f30e3a831`؛ retry SHA `c82c23dcb2cb8e84494266805a2f899acda72a704131f20e8f1953ee3419c968` | غير موجود |
| #28 / `47719068674` | `9aa59b70` | عاد إغلاق الصفحة عند `windows-smoke.cjs:309:19` قبل handler `qa-damage-batch`؛ لا lifecycle/crash/error في startup | ID `16017160953`، 1,210 bytes؛ startup SHA `96260e63937ceb14e386225966debb206d041362b3d1cc9161db8716af8a891a`؛ retry SHA `8f73df10ffc157eb44b30eb11631630e99b5051532fe4ac11ff3cc7cbf60fbea` | غير موجود |
| #29 / `47719668541` | `9aa59b70` | تكرر نفس إغلاق الصفحة عند `windows-smoke.cjs:309:19` قبل handler `qa-damage-batch`؛ لا lifecycle/crash/error في startup | ID `16016952652`، 1,208 bytes؛ startup SHA `488ab96d9e13977dde5fec6db09dc2aea0f7514c94f12e1319a2938d45e87d4a`؛ retry SHA `211cc0cce8b1d6f4c5549c5b2098fa7df10c47b795322d162038d631aa9c3f65` | غير موجود |

الـraw trace في #25/#26/#28/#29 يثبت أن القراءة المستقلة readonly عادت إلى الصفوف المطلوبة قبل طبقة الفشل: product 1/1، batch null ثم row في المحاولة 2، وdamage-product null ثم row في المحاولة 2، بإجمالي 5 محاولات. #27 يثبت طبقة مختلفة: batch التلف نُفذ بنجاح، ثم أظهر final-state أن خصم التلف لم يثبت. لا يجوز دمج هذه النتائج في «نجاح packaged»؛ هي فشل smoke متكرر/متقلب مع فشل أعمال صريح في #27.

الاستنتاج المقيد: PR #370 أصلح قراءة `dbState` القديمة، وPR #371 أثبت أن بعض التشغيلات تصل إلى handler وتخرج طبيعيًا، وPR #372 منع إخفاء `{ok:false,error}` في التشغيلات اللاحقة. لكن #28 و#29 كررا إغلاق Playwright page/context قبل وصول طلب دفعة التلف، بلا `Fatal startup error` أو `Uncaught exception` أو lifecycle breadcrumb؛ لذلك لا يوجد root cause مصدر مثبت لهذا الإغلاق المتقلب، ولا يصح تسميته native crash. وفي الوقت نفسه، فشل #27 في كمية التلف يمنع قبول الأعمال حتى لو عادت البيئة مستقرة.

في كل هذه التشغيلات تخطيت خطوتا manifest ورفع المثبت؛ كل SHA المذكورة أعلاه تخص ملفات diagnostics الخام فقط، وليست SHA للمثبت. لا توجد packaged acceptance ولا installer SHA نهائية. الحد هو Windows GitHub-hosted unsigned QA، وليس Windows متجرًا حقيقيًا أو توقيعًا أو طابعة أو تزامن أجهزة متعددة. الحكم التجاري لا يتغير: **لا يُباع**.


## 14. ملحق Windows QA #30–#34 وتصحيح root cause — 2026-12-07

هذا الملحق append-only؛ لا يعيد كتابة الأدلة السابقة. بعد PR #377 ثم PR #378/#379، كان Windows QA #33 هو run `47731274624` على `main@71662b6b7c5ccc62cb2e2949160e938e4e242482`. البناء، typecheck، إعادة بناء `better-sqlite3`، وإنشاء NSIS نجحت، لكن smoke فشل. الدليل الخام سجل `product_batches:add begin/trace` مع `changes:1` وصف كامل، ثم response `{}`، وقراءة SQLite المستقلة وصلت إلى الصف في المحاولة الثانية. لا يوجد `logIpcError` أو native crash في `windows-startup.log`، ولم يُحسب installer SHA لأن خطوات manifest/رفع المثبت تخطت.

الفحص المصدر المستقل أثبت السبب الحقيقي في harness: في `scripts/qa/windows-smoke.cjs` كان `sendSync` يعيد `window.evaluate(...)` مباشرة. `window.evaluate` يعيد Promise، ولم تكن مواضع الاستدعاء تنتظرها؛ لذلك كان `JSON.stringify(Promise)` يساوي `{}`، وكانت assertions وقراءات SQLite تتسابق مع اكتمال IPC. هذا يفسر حرفيًا `responseType:"object"` و`responseKeys:[]` و`response:{}`، ولا يثبت فشل IPC أو SQLite. يبقى تطبيع rows المركزي في PR #378/#379 دفاعًا صحيحًا لعقد structured-clone، لكنه ليس إصلاح root cause للحarness.

أُصلح ذلك في PR #380 (`b235630`) ودمج إلى `main@f951fc3efea20808a10f91778568ac4e4cbe22f6` بعد خضرة فحوص الرأس، ثم نجح CI main run `47733573080`. الإصلاح جعل `sendSync` async وانتظر `window.evaluate`، وانتظر كل الاستدعاءات السبعة: products:add، product_batches:add، ثلاثة checkout calls، shift summary، damage product، product_batches:add للتلف، وcommit التلف. regression harness أصبح **4/4**، مع lint/typecheck/diff-check خضراء.

أُعيد Windows QA في run `47733936932` على `main@f951fc3`. النتيجة **SUCCESS**: build، native rebuild، smoke المثبت المعبأ، manifest، ورفع artifacts كلها نجحت. `windows-read-retry.log` سجل المنتج والدفعة ومنتج التلف في **المحاولة الأولى**، ورد batch بمفاتيح كاملة (`id`, `productId`, `inventoryType`, `productName`, `costPrice`, `salePrice`, `quantity`, `remainingQty`, `purchaseDate`, `supplier`, `notes`, `createdAt`, `updatedAt`)، ورد damage بمفاتيح `ok,item`، ثم `electron-process-exit code=0`.

بيانات المثبت من سجل خطوة manifest: الاسم `ElAhmedRetail-QA-NOT-FOR-SALE-3.1.2-rc.1-x64-Setup.exe`، الحجم **112,891,948 bytes**، وinstaller SHA256 **`54a770f6acf07991d1845bd734381b5122cb78689e5f72bcef382461c059025d`**. artifact installer ID هو `16022928446` وحجمه في GitHub **112,904,095 bytes**؛ hash zip artifact هو **`9c6962a068a3eed1535d6569852d8322ffc0a8e5fe0009d024f51e9220d59102`**، وليس hash المثبت. تعذر تنزيل zip installer محليًا ثلاث مرات بـ`unexpected EOF`، لذلك تم اعتماد SHA من `qa-manifest`/سجل workflow لا من إعادة حساب محلية؛ لا يُخلط هاش artifact بهاش المثبت.

هذا قبول packaged hosted/unsigned ناجح لهذا smoke/business harness، وليس قبول متجر حقيقي أو توقيع installer أو طابعة حرارية أو تزامن أجهزة متعددة. F-07 التاريخية (فقد 15,700 والتكرار) تبقى مفتوحة بلا raw evidence، وF-17/F-24/F-19/F-30 لا تُغلق خارج حدود السيناريو المعبأ الذي أثبته هذا التشغيل. الحكم التجاري ثابت: **لا يُباع**.


## 15. موجة أدلة الحرجيات على أساس QA #34 — 2026-12-07

أُعيدت مراجعة `windows-read-retry.log` و`windows-startup.log` لـWindows QA run `47733936932` على `main@f951fc3`. الأثر يثبت أن المسار المعبأ نفذ IPC الحقيقي من renderer إلى main ثم `retail_prod.sqlite`: قراءات المنتج والدفعة ومنتج التلف نجحت جميعًا في **المحاولة الأولى**، ورد `product_batches:add` بمفاتيح الصف الكاملة، ورد `damaged_items:commitStockChange` بمفاتيح `ok,item`، ثم خرج Electron `code=0`.

في `windows-smoke.cjs`، القبول المعبأ الفعلي يشمل بيعين مميزين `QA-WIN-0001` و`QA-WIN-0002`، إعادة محاولة idempotent للثاني، ملخص وردية، ثم مسار تلف FIFO. الأثر النهائي يفرض `sales.length=2`، رقمَي الفاتورة، حركتي نقد، كمية المنتجين إلى `0`، خسارة التالف `200`، و`integrity_check=ok`. لذلك يسجل هذا التشغيل دليلًا مميزًا وقابلًا للمراجعة على **جزء** من F-30 وF-24 داخل عملية Electron واحدة. لا يثبت F-30 تزامن جهازين/عمليتي OS أو `retail_prod.sqlite` عبر أجهزة متعددة، ولا يثبت F-24 دفتر الواقعة التاريخية أو تفسير التكلفة الصفرية وخسارة 50,000.

أُعيد تشغيل suites المحلية بإعداد Vitest مؤقت ذي مسارات مطلقة، بعد أن كشف أمر التشغيل المعتاد عيب إعداد مسار `setup.ts` إلى worktree الأب. النتيجة **15 suite / 119 اختبارًا ناجحًا**، دون تعديل source ودون إضعاف assertion: `multitab`، `saleRepositoryMultitab`، `saleTransaction`، `saleTenderCommit`، `damagedFifo`، `DamagedItemsPage.fifo`، `purchaseFifoBatches`، `licenseFailClosed`، `LicenseGate`، `LicenseGateFailClosed`، `licenseCheckedStore`، `f07InvoiceIntegrityAcceptance`، `salePersistenceF07`، وقيود tender F-19. هذه regression أدلة Web/local أو Node/local؛ لا تُحوّل إلى قبول Windows packaged أو متجر متعدد الأجهزة.

بالنسبة إلى F-17، suites المحلية تثبت fail-closed وقراءة الترخيص ورفض القراءة الفاشلة وفحص الانتهاء عند commit، لكنها لا تعيد تنفيذ تلاعب ساعة على Windows packaged مع بوابة ترخيص إنتاجية. وبالنسبة إلى F-19، smoke يثبت مسار tender/shift العام في بيانات QA فقط، بينما suites المحلية تثبت رفض المبلغ الخيالي وغياب الآثار الجانبية؛ لا توجد إعادة تنفيذ packaged للواقعة التاريخية أو قبول متجر ميداني. تبقى F-17 وF-19 غير مغلقتين كحرجيتين.

بالنسبة إلى F-07، جرى البحث في artifacts المحلية وسجلات GitHub المتاحة ولم يظهر raw trace للواقعة الأصلية يربط sale ID ورقم الفاتورة وحركة الدرج وحالة الدفتر قبل/بعد. اختبارات F-07 الحالية تثبت persistence acknowledgement وسيناريو اصطناعيًا محدودًا فقط؛ لا يجوز استنتاج سبب فقد `15,700` أو تكرار الرقم. تبقى F-07 مفتوحة.

أُعيدت محاولة تنزيل artifact installer لـQA #34 عبر `gh run download 47733936932` مرتين ضمن هذه الموجة، وفشلت حرفيًا بـ`error writing zip archive: unexpected EOF`. كما أن الملف المحلي السابق `/tmp/gh-artifact.1579398678.zip` لا يحتوي end-of-central-directory، لذلك لا يمكن إعادة حساب SHA محليًا من artifact كامل. تبقى installer SHA المعتمدة من manifest/سجل workflow هي `54a770f6acf07991d1845bd734381b5122cb78689e5f72bcef382461c059025d`، بينما `9c6962...d59102` هو hash archive سابق مسجل للـartifact وليس installer hash؛ لا تُدّعى مطابقة محلية جديدة.

الخلاصة الدقيقة: F-30 **جزئية packaged داخل عملية واحدة**، F-24 **جزئية packaged لمسار FIFO/تالف الاصطناعي**، F-17 وF-19 **غير مغلقتين packaged**، وF-07 **مفتوحة لغياب raw evidence التاريخي**. الحد يظل Windows GitHub-hosted unsigned smoke/installer، وليس Windows متجرًا حقيقيًا أو توقيعًا أو طابعة حرارية أو multi-device. الحكم التجاري ثابت: **لا يُباع**.


## 16. تصحيح ترقيم Windows QA ونتيجة #36 — 2026-12-07

**تصحيح append-only مهم:** في الملحقات السابقة استُخدمت تسمية QA #34 خطأً للتشغيل الناجح. المرجع الرسمي من GitHub هو: Windows QA **#34 = run `47731274624`، FAILURE** على `main@71662b6`؛ Windows QA **#35 = run `47733936932`، SUCCESS** على `main@f951fc3`. لا يغيّر هذا التصحيح الأدلة أو الحكم، لكنه يمنع خلط الفشل بالنجاح.

بعد `main@9dc428ed84d3c4e67e04311fa7727d6b5d29b8b2` أُطلق Windows QA **#36، run `47741121451`**. انتهت كل خطوات workflow بنجاح: typecheck، Node/SQLite tests، Electron build، native rebuild، NSIS، تشغيل المثبت المعبأ، smoke، manifest، ورفع artifacts. يظل هذا smoke نفس harness الحالي، ولم يضف قبولًا حرفيًا لـF-30 متعدد الأجهزة، أو F-24 دفترًا تاريخيًا، أو F-17 تغيير ساعة النظام/ترخيص، أو F-19 مرتجع/تدفق tender كامل، أو F-07 raw trace تاريخي.

بيانات #36 القابلة للمراجعة: installer artifact ID `16026341620`، archive size `112,905,777` bytes، وGitHub artifact digest `sha256:c8f07a43339e956a3c34d397f4279aa336207d62edc90fff25e70fc4b50a0eda`. داخل manifest سجل workflow: `ElAhmedRetail-QA-NOT-FOR-SALE-3.1.2-rc.1-x64-Setup.exe`، size **112,893,763 bytes**، installer SHA256 **`e1870caa47a19d9e2d0764bd8088c3ec44f93f268599075f81045f022c60ee20`**. diagnostics artifact ID `16025708226`، archive size `1,847` bytes، وdigest `sha256:bd8923631dea7a3c60e8fe555a4f83cbec4933bad69d0be63a5adbff0d153716`.

الـraw trace لـ#36 سجل attempt 1 للمنتج والدفعة ومنتج التلف، و`batch-handler-complete` بمفاتيح الصف الكاملة، و`handler-complete` للتالف بـ`ok,item`، ثم `page-close` وElectron exit `code=0`. ويثبت `windows-smoke.cjs` نفس حالتي البيع `QA-WIN-0001/0002` وخصم كمية smoke إلى صفر، لكنه لا يغيّر الحدود: عملية Electron واحدة، synthetic IDs، لا أجهزة/عمليات مستقلة، ولا دفتر تاريخي أو ساعة/ترخيص ميداني.

## 17. إعادة hash artifact #35 عبر مسار بديل

حاولت تنزيل artifact installer لـWindows QA **#35 / run `47733936932` / artifact ID `16022928446`** عبر `gh run download` ثم عبر GitHub REST API المباشر. فشل المساران حرفيًا بـ`unexpected EOF`؛ تنزيل REST المباشر ترك ملفًا جزئيًا حجمه `46,514,176` bytes، و`unzip -t` أثبت غياب `End-of-central-directory signature`. لذلك لم يتم اعتبار الملف ZIP سليمًا ولم يُحسب منه hash للـEXE.

الـinstaller SHA المقبولة لـ#35 تبقى فقط القيمة التي ظهرت في manifest/سجل workflow: `54a770f6acf07991d1845bd734381b5122cb78689e5f72bcef382461c059025d`. أما `9c6962...d59102` فهو archive hash مسجل سابقًا وليس installer hash. وبالمقابل، #36 يملك provenance أحدثًا مستقلًا كما في القسم السابق؛ لا تخلط hash archive بـhash المثبت.

## 18. حالة موجة الإغلاق بعد QA #36

F-30 تبقى **جزئية packaged**: smoke يثبت بيعين داخل عملية واحدة وidempotent retry، لا concurrency/store عبر جهازين أو عمليتي OS. F-24 تبقى **جزئية packaged**: smoke يثبت FIFO allocation لمسار تلف اصطناعي، لا دفتر التاريخ أو تفسير تكلفة الصفر وخسارة `50,000`. F-17 تبقى **مفتوحة** لعدم وجود تغيير ساعة النظام داخل packaged مع license gate. F-19 تبقى **مفتوحة** لعدم وجود packaged tender/cancel/return acceptance يطابق السيناريو الأصلي. F-07 تبقى **مفتوحة** لعدم وجود raw trace تاريخي يفسر فقد `15,700` أو تكرار الرقم.

حدود التشغيل: Windows GitHub-hosted VM، installer unsigned، QA-only، وليس Windows متجرًا حقيقيًا أو توقيعًا أو طابعة حرارية أو تعدد أجهزة حقيقي. كما أن CI main بعد دمج PR #382 `47740248768` ناجح في وظائف الكود، لكن Vercel فشل بـ`Deployment rate limited — retry in 24 hours`؛ هذا قيد نشر خارجي ولا يُسجل كفشل source ولا يُعاد تشغيله قبل انتهاء الحد. الحكم التجاري ثابت: **لا يُباع**.


## 19. إعادة hash محلية ناجحة لـQA #36 — 2026-12-07

بعد فشل تنزيل artifact #35 المتكرر، نجح المسار البديل لتنزيل artifact installer لـWindows QA **#36 / run `47741121451` / artifact ID `16026341620`** عبر GitHub REST API. الملف الناتج حجمه `112,905,777` bytes، وSHA256 لأرشيف ZIP المحفوظ محليًا هو:

`c8f07a43339e956a3c34d397f4279aa336207d62edc90fff25e70fc4b50a0eda`

اختبار `unzip -t` مرّ بلا أخطاء، وأثبت وجود central directory وجميع الملفات الستة. بعد استخراج المثبت، كان حجمه `112,893,763` bytes، وحساب SHA256 المحلي أعطى:

`e1870caa47a19d9e2d0764bd8088c3ec44f93f268599075f81045f022c60ee20`

طابق هذا تمامًا `SHA256SUMS.txt` عبر `sha256sum --check`، وطابق `qa-manifest.json` الذي يحمل `sourceSHA=9dc428ed84d3c4e67e04311fa7727d6b5d29b8b2` و`runId=47741121451`. هذه مطابقة installer محلية قابلة للمراجعة لـQA #36، وليست إعادة hash لـQA #35؛ artifact #35 ما زال غير قابل للتنزيل الكامل بسبب `unexpected EOF`.

تبقى provenance #36 hosted/unsigned وQA-only. كما أن فحص `electron/main.ts` يثبت وجود `requestSingleInstanceLock()` مع تعليق مصدر صريح يمنع تشغيل نسختين على SQLite المحلي، لذلك لم يُفتح bypass إنتاجي فقط لإيهام قبول F-30. تزامن أجهزة حقيقي يتطلب مسار Server/WAL متعدد العملاء أو بيئة أجهزة مستقلة، وما زال خارج هذا hosted smoke. الحكم التجاري ثابت: **لا يُباع**.


## 20. QA #25 — فشل assertion F-19 وحدود عقد IPC — 2026-12-07

على `main@4b7157484ce6dd619cbbb465cc760c11f4018908`، وبعد PR #385 (`d5d878dd971185800a1c4ada74d9dee1740822b4`) وCI الرئيسي `47753238046`، أُطلق Windows QA #25 في run `47753587198`. نجح smoke الأساسي، لكن harness الحرج فشل بعد **9m42s** بخروج 1 عند `scripts/qa/windows-critical.cjs:157:10` بالنص الحرفي:

`AssertionError [ERR_ASSERTION]: F-19 imaginary tender was not rejected: {"ok":true,"saleId":"qa-critical-f19-invalid","alreadyCommitted":false}`

diagnostics artifact ID `16030948914`، وZIP صالح بحجم `2218` bytes. التصنيف: خطأ في assertion harness وحدود العقد، لا native crash ولا إثبات عيب source؛ `db-sync:checkout:commit` لا ينفذ `tenderedAmountError` الخاصة بمسار renderer/service في `saleService.ts` و`PaymentStep.tsx`.

الإصلاح الجاري على `fix/qa-critical-f19-ui` يقود POS المعبأ الحقيقي: search، فتح PaymentStep، إدخال `999999999`، إثبات alert وتعطيل زر التأكيد وعدم إنشاء sale، ثم البيع الصحيح من UI وربط الإلغاء والمرتجع بالسجل الناتج. regression الساكن **4/4** وESLint أخضران محليًا. لم يُدمج الإصلاح ولم تُعد Windows QA بعد؛ لذلك F-19 مفتوحة. F-07/F-17/F-24 مفتوحة، وF-30 جزئية، والحكم التجاري **لا يُباع**.


## 21. Windows QA #26 — smoke ناجح، critical F-19 تعذر الوصول إلى POS — 2026-12-07

بعد دمج PR #386 عند `main@e7d5475e65b4bbed87a26168fcab936fba4804ef` ونجاح CI الرئيسي `47755682863`، أُطلق Windows QA #26 في run `47756210728`. نجحت كل خطوات البناء وإعادة بناء native وNSIS و**Smoke test actual installed executable**. فشل التشغيل فقط في `Run literal packaged critical harnesses` بخروج 1، ولذلك تخطيت خطوات قياس/hash المثبت ورفعه؛ لا يوجد installer SHA لهذا التشغيل.

النص الحرفي للفشل:

```text
locator.fill: Timeout 30000ms exceeded.
waiting for getByLabel('بحث عن منتج — F1 للتركيز — Enter للإضافة')
at f19TenderVoidReturn (.../scripts/qa/windows-critical.cjs:159:16)
```

التصنيف: **فشل harness في افتراض route البداية، لا عيب UI tender ولا native crash**. `windows-critical-trace.log` سجل `critical-business:page-close` ثم `process-exit` بـ`code=0`، و`windows-startup.log` سجل `did-finish-load` وIPC handlers دون `Fatal startup error` أو `Uncaught exception`. وفي `windows-read-retry.log` نجحت القراءات الثلاث الأولى attempt 1، واكتمل handler batch بمفاتيح الصف، وhandler التلف بـ`{"ok":true,"item"}`. إذن لا يوجد دليل أن F-19 وصل إلى PaymentStep في هذا التشغيل.

Diagnostics artifact ID `16033255956`، archive size `2223` bytes، وZIP صالح بعد `unzip -t`. digest الأرشيف المحلي `sha256:26f4b845b187267de83bdb4d06de01279230d55fb6695008981b53a65a9bbaa0`. الملفات: `windows-startup.log` 3743 bytes، `windows-read-retry.log` 2330 bytes، `windows-critical-trace.log` 662 bytes. لا يُخلط digest الأرشيف مع installer SHA.

الإصلاح التالي على فرع `fix/qa-critical-f19-pos-navigation` ينقر رابط `نقطة البيع` داخل renderer المعبأ إن كانت الصفحة على dashboard، ثم ينتظر selector PaymentStep صراحة؛ وأضاف regression ساكنًا لذلك. محليًا ESLint وregression **4/4** أخضران. لا يُعاد تشغيل Windows QA قبل head CI وmain CI لهذا الإصلاح. الحكم التجاري: **لا يُباع**.


## 22. Windows QA run 47759154529 — غياب owner setup/login قبل POS — 2026-12-07

أُعيد تشغيل Windows QA على `main@74ac9634deab0b64275d1705d2cc477767885c66` بعد PR #387 وCI الرئيسي `47758526361`. نجح smoke المعبأ، وفشل critical فقط عند `scripts/qa/windows-critical.cjs:161:16` بالنص الحرفي:

```text
locator.waitFor: Timeout 30000ms exceeded.
waiting for getByLabel('بحث عن منتج — F1 للتركيز — Enter للإضافة') to be visible
```

الـraw trace لم يسجل click POS؛ سجل `critical-business:page-close` ثم Electron `process-exit code=0`. startup lifecycle وقراءات IPC نجحت بلا `Fatal startup error` أو `Uncaught exception`، والـhandler-complete للدفعة والتالف كان سليمًا. سبب الفشل المؤكد من بنية التطبيق هو أن packaged session يبدأ دون مصادقة؛ شاشة owner setup/login لا تعرض رابط POS أصلًا، لذلك محاولة التنقل من dashboard وحدها غير كافية.

Diagnostics artifact ID `16034485322`، الحجم `2227` bytes، ويحتوي startup/read-retry/critical trace؛ لا installer SHA لأن خطوات hash بعد critical تخطت. لا يُصنف هذا كعيب F-19 أو native crash. الإصلاح التالي على `fix/qa-critical-f19-auth-pos` ينفذ owner setup/login عبر selectors الإنتاجية `setup-password` و`setup-confirm` و`setup-submit` أو login `admin` ثم ينقر رابط POS، بلا bypass أو كتابة session صناعية. regression المحلي **4/4** وESLint أخضران. F-19 ما تزال مفتوحة، والحكم **لا يُباع**.


## 23. Windows QA run 47761982299 — PaymentStep وصل، لكن تبويب المنتج خاطئ — 2026-12-07

على `main@7b8f148213e540e0dc08b79ebd882280fb7c5f5c` بعد CI الرئيسي `47761391307`، نجح smoke المعبأ ونجحت المصادقة/الوصول إلى POS. فشل critical عند `scripts/qa/windows-critical.cjs:178:24` بالنص الحرفي:

```text
locator.click: Timeout 30000ms exceeded
locator resolved to <button disabled aria-label="إتمام البيع — ٠ جنيه">
```

هذا ليس رفض tender ولا crash: PaymentStep لم يُفتح لأن السلة بقيت فارغة. السبب الحرفي من مصدر POS أن `selectedTab` يبدأ `mobiles`، بينما harness أنشأ المنتج بـ`source=computer`؛ البحث عبر Enter يعتمد `filteredProducts` للتبويب الحالي، لذلك لم يضف المنتج. diagnostics artifact ID `16034154920`، حجمه `2298` bytes، وZIP سليم؛ archive digest المحلي `sha256:02cd7bd6f10f133a3de5171048e893caa60afb196d63d8e02bb35e7ca1eed9b6`. لا installer SHA لأن قياس المثبت بعد critical تخطى.

الإصلاح الجاري يختار تبويب `كمبيوترات` عبر role `tab` داخل POS قبل البحث والإضافة، مع regression ساكن **4/4** وESLint أخضر. لا يُحسب هذا قبولًا لـF-19 بعد؛ يلزم CI وmain CI وWindows rerun جديد يثبت رفض tender ثم البيع الصحيح والإلغاء والمرتجع. الحكم **لا يُباع**.


## 24. Windows QA run 47766172434 — فشل assertion عقد cashAmount في F-19 — 2026-12-07

أُطلق Windows QA على `main@9a7913dd3fde20d9148e863945447e7a9c7b563c` بعد نجاح CI الرئيسي `47765700134`. نجحت كل خطوات التحقق والبناء وإعادة بناء `better-sqlite3` وبناء NSIS و**Smoke test actual installed executable**. فشل التشغيل فقط في `Run literal packaged critical harnesses on hosted Windows VM` بعد `10m30s`، ولذلك تخطيتا قياس/hash المثبت ورفع installer؛ **لا يوجد installer SHA لهذا التشغيل**.

النص الحرفي للفشل:

```text
AssertionError [ERR_ASSERTION]: Expected values to be strictly deep-equal:
+ actual - expected
+   cashAmount: null,
-   cashAmount: 100,
    id: '9075bb86-a43c-4b1e-a54e-c2327c4716da',
    invoiceNumber: 'ACC-000001',
    paymentMethod: 'cash',
    total: 100
at f19TenderVoidReturn (scripts/qa/windows-critical.cjs:196:10)
```

التصنيف مثبت من المصدر: **فشل assertion في harness، وليس عيب منطق أعمال أو native crash**. عقد الإنتاج يحفظ `cashAmount` كـ`NULL` للبيع النقدي؛ `electron/saleCheckout.ts` يحسب حركة النقد للبيع `paymentMethod='cash'` من `sale.total`، بينما `cashAmount` قيمة اختيارية تُستخدم لتوزيع split. لذلك لم يكن التوقع `cashAmount: 100` صحيحًا، مع بقاء إثبات النقد التجاري المستقل هو صف `safe_transactions` الوحيد المرتبط بالبيع وبمبلغ `100`.

الـdiagnostics artifact هو `windows-qa-startup-diagnostics-9a7913dd3fde20d9148e863945447e7a9c7b563c`، GitHub artifact ID `16036268364`، وحجم archive `2224` bytes. لا أخلط هذا بأرشيف installer، ولا توجد قيمة installer SHA لأن خطوات provenance تخطت بعد فشل critical. لا يُحسب هذا التشغيل قبولًا لـF-19 لأن assertion أوقف المسار قبل void/return، ولا يغلق F-30/F-24/F-17/F-07.

أُصلح harness في `scripts/qa/windows-critical.cjs` ليطابق عقد الإنتاج (`cashAmount: null`) مع إبقاء assertion الصف النقدي الوحيد، وأضيف regression ساكن في `scripts/qa/windows-critical.test.cjs`. النتيجة المحلية: ESLint و`git diff --check` و`node --test scripts/qa/windows-critical.test.cjs` = **5/5**. يلزم الآن PR مستقل، CI رأس أخضر، merge وCI main أخضر، ثم Windows QA جديد؛ الحكم التجاري ثابت: **لا يُباع**.


## 25. Windows QA run 47768860977 — إلغاء بسبب تعليق harness في F-30 — 2026-12-07

أُعيد تشغيل Windows QA على `main@d994a771fcc7efa3c5d1c066d8d95d13aaad692e` بعد PR #390 وCI الرئيسي `47768371013`. نجحت خطوات البناء، native rebuild، NSIS، و**Smoke test actual installed executable**. بقي `Run literal packaged critical harnesses on hosted Windows VM` قيد التنفيذ من `07:10:16Z` حتى ألغاه GitHub عند بلوغ الحد الأقصى **45m0s**؛ النتيجة النهائية **cancelled**، لا failure أعمال ولا قبول packaged. لذلك تخطيت provenance، ولا يوجد installer SHA لهذا التشغيل.

الـdiagnostics artifact: ID `16040600316`، الاسم `windows-qa-startup-diagnostics-d994a771fcc7efa3c5d1c066d8d95d13aaad692e`، الحجم `2193` bytes، وdigest ZIP الذي سجله workflow هو `c4d38643f5826dd186f9ec3de5576818a9e79dfbdc27ecdb558d301837884e15`. يحتوي ثلاثة ملفات. الـraw trace سجل فقط `F30-same-userData-second-launch` بنتيجة `status:0, signal:null, error:null` عند `07:10:24.446Z`، ثم لم يسجل فتح `separate-store` أو أي `F30-separate-store-open-complete` قبل إلغاء التشغيل. سجل lifecycle عند الإلغاء `page-close` ثم `electron-process-exit code=0`; لا `Fatal startup error` ولا `Uncaught exception` ولا native crash.

الاستنتاج المسموح: هذه **مشكلة boundedness/diagnostics في harness F-30**؛ لا يثبت السجل أن التطبيق أو SQLite رفضا البيع، ولا يثبت F-30 packaged acceptance. لم يصل المسار إلى F-24 أو F-19 أو F-17 أو F-07 في هذا التشغيل.

الإصلاح التالي يضيف `withTimeout` صريحًا لمسار فتح `separate-store` بحد `120000ms`، breadcrumb `F30-separate-store-open:timeout` و`F30-separate-store-open-complete`، و`finally` لإغلاق الجلسات الجزئية. regression المحلي بعد التعديل: ESLint، `git diff --check`، و`node --test scripts/qa/windows-critical.test.cjs` = **5/5**. يلزم PR/CI/main وWindows QA جديد؛ الحكم التجاري ثابت: **لا يُباع**.


## 26. Windows QA run 47776456586 — F-30 bounded جزئيًا، والتعليق انتقل إلى critical phase غير محددة — 2026-12-07

أُعيد التشغيل على `main@6699dca8e6be2d8a7c9aad761f0c65b26e74beb3` بعد PR #391 وCI الرئيسي `47775847593`. نجحت build/native rebuild/NSIS وSmoke. ظهر في raw trace `F30-separate-store-open-complete`، كما أُغلقت جلستا F-30 وسجلتا `process-exit code=0`؛ هذا يثبت أن حد فتح `separate-store` منع التعليق السابق في تلك النقطة.

مع ذلك بقي critical harness عالقًا حتى حد GitHub **45m0s** من `08:06:18Z` إلى `08:45:27Z`، وانتهى **cancelled**. لم يصل الأثر إلى `windows-critical.json` أو provenance؛ لا installer SHA. diagnostics artifact: الاسم `windows-qa-startup-diagnostics-6699dca8e6be2d8a7c9aad761f0c65b26e74beb3`، وحجمه سجله GitHub ضمن artifact diagnostics (يُحفظ مع run `47776456586`). الـraw trace لم يسجل أي F24/F19/F17/F07 phase؛ آخر lifecycle عند الإلغاء `critical-business:page-close` ثم `process-exit code=0`، بلا native crash أو Fatal startup error.

الاستنتاج الدقيق: إصلاح PR #391 عالج boundedness الخاص بفتح `separate-store` فقط؛ موضع التعليق التالي غير مثبت بعد، ولا يجوز نسبته إلى F-24 أو F-19 أو SQLite. أضيف الآن `runPhase` مع breadcrumb begin/complete/error وحد 120 ثانية مستقل لكل من F30، فتح critical-business، F24، F19، F17، وF07، لكي يحدد التشغيل التالي المرحلة الحرفية دون انتظار 45 دقيقة. regression المحلي بعد الإضافة: ESLint، diff check، وcritical tests = **5/5**. F-30 ما تزال جزئية، F-24/F-17/F-19/F-07 مفتوحة، والحكم التجاري: **لا يُباع**.


## 27. Windows QA run 47784893262 — F19-phase timed out بعد نجاح F-30 وF-24 — 2026-12-07

أُعيد التشغيل على `main@b49c42066dc2ddf48b2256353d86a8391031c48d` بعد PR #392 وCI الرئيسي `47784305212`. نجحت build/native rebuild/NSIS وSmoke. فشل critical bounded بعد `12m26s` بدل انتظار حد الوظيفة العام.

النص الحرفي من GitHub:

```text
Error: F19-phase timed out after 120000ms
at scripts/qa/windows-critical.cjs:22:14
```

الـraw phase trace حسم الطبقات السابقة: `F30-phase:complete`، `critical-business-open:complete`، `F24-phase:complete`، ثم `F19-phase:begin` عند `09:06:01.118Z`، وبعد دقيقتين `F19-phase:timeout` و`F19-phase:error`. لم يظهر assertion أو native crash. diagnostics artifact ID `16045415722`، الاسم `windows-qa-startup-diagnostics-b49c42066dc2ddf48b2256353d86a8391031c48d`، الحجم `2488` bytes؛ الملفات الثلاثة: startup `3743` bytes، read-retry `2330` bytes، critical trace `1629` bytes. `windows-critical.json` غير موجود لأن critical لم يكتمل، وخطوات installer provenance تخطت؛ **لا يوجد installer SHA**.

القرار الدقيق: F-30 bounded وF-24 packaged current ledger وصلا إلى `complete` في هذا التشغيل، لكن لا يغلقان الحرجية التجارية ضمن حدودهما المعلنة؛ F-19 لم يصل بعد إلى tender assertion. أضيف الآن `runStep` bounded بحد `30s` مع breadcrumbs لخطوات seed product، seed batch، renderer reload، DOM loaded، وroot rendered، لتحديد أول استدعاء معلق حرفيًا في التشغيل التالي. regression المحلي ESLint/diff check وcritical tests = **5/5**. الحكم التجاري: **لا يُباع**.


## ملحق QA #51 — 2026-12-07 — F-30/F-24 وصلتا إلى phase complete وF-19 توقف عند void IPC

التشغيل Windows QA #51 هو `47812889451` على `main@5307424568dd10c578a8d967370fdc524d7fec3b`. نجح `Smoke test actual installed executable`، ثم فشلت خطوة `Run literal packaged critical harnesses` فقط. حد `readyState` الجديد 60 ثانية لم يكن سبب الفشل: raw trace سجل `F30-separate-store-open-complete` و`F30-phase:complete`، ثم `critical-business-open:complete` و`F24-phase:complete`. بعد ذلك نجح owner setup/login، الوصول إلى POS، اختيار `كمبيوترات`، رفض المبلغ الخيالي، والبيع الصحيح عبر PaymentStep.

النص الحرفي للفشل:

```text
Error: F19-void-ipc timed out after 30000ms
at scripts/qa/windows-critical.cjs:22:14
```

بدأ `F19-void-ipc` عند `11:48:52.762Z` وانتهى timeout عند `11:49:22.763Z`. لم يظهر أي `db-sync:sales:upsert begin` أو `before-read` أو `after-read` أو `complete` في startup/read-retry، ولم يظهر `logIpcError`. انتهى التنظيف بـ`page-close` وElectron `process-exit code=0`. هذا يثبت توقفًا عند dispatch/lifecycle للـrenderer قبل وصول handler، لكنه لا يثبت عيبًا في منطق void ولا نجاح void/return، ولا يصنف كـnative crash.

Artifact diagnostics الوحيد هو `windows-qa-startup-diagnostics-5307424568dd10c578a8d967370fdc524d7fec3b`. أحجام الملفات: critical trace `6106` bytes، read retry `2329` bytes، startup `3743` bytes؛ hashes الملفات المحلية موثقة في findings register. تخطيت خطوات قياس/hash المثبت ورفع installer لأن critical فشل؛ لذلك **لا يوجد installer SHA256 لهذا التشغيل**، ولا يجوز خلط hashes ملفات diagnostics مع installer hash.

الإصلاح التالي المميز على `fix/qa-critical-f19-renderer-reset` يعيد تحميل renderer المعبأ بعد البيع الصحيح، ينتظر `readyState` و`#root`، ويثبت ping preflight قبل طلب void، دون تغيير قناة `db-sync:sales:upsert` أو تخفيف assertions. regression المحلي الصحيح `node --test scripts/qa/windows-critical.test.cjs` = **6/6**، و`npm run typecheck` أخضر. يلزم PR/head CI أخضر، merge، main CI أخضر، ثم Windows QA جديد. الحكم التجاري يبقى **لا يُباع**؛ F-19 مفتوحة، F-30/F-24 جزئيتان، F-17/F-07 مفتوحتان، والبوابات الخارجية قائمة.


## ملحق QA #52 — 2026-12-07 — فشل harness في banner separate-store قبل assertions التجارية

بعد دمج PR #399 (`b5b801ff5db9cac35ded3590f3e1a0fa4d710a1c`) ونجاح main CI `47815093309`، أُطلق QA run `47815652719`. نجح smoke المعبأ، لكن critical فشل قبل اكتمال فتح separate-store. الخطأ الحرفي:

```text
locator.innerText: Timeout 30000ms exceeded.
waiting for locator('#qa-build-warning')
at openSession (.../scripts/qa/windows-critical.cjs:106:58)
```

الـraw trace أثبت أن same-userData second launch عاد `status:0`، ثم أُغلقت separate-store وprimary بـ`process-exit code=0`، وبعدها `F30-phase:error`. لم يظهر F30 business assertion ولا `F30-separate-store-open-complete`، ولم يصل المسار إلى F-24 أو F-19. startup log سجل Electron ready وdatabase/migrations/IPC handlers و`did-finish-load` بلا native crash؛ read-retry سجل قراءات diagnostics السابقة attempt 1.

التصنيف: **harness assumption failure** في إلزام وجود `#qa-build-warning` داخل كل جلسة، لا عيب SQLite أو business acceptance مثبت. تخطت provenance بعد فشل critical، لذلك لا يوجد installer SHA لهذا التشغيل. artifact diagnostics والـfile hashes موثقة في findings register، ولا تُخلط مع installer hash.

الإصلاح التالي يميز بين الجلسة الأساسية والجلسة المنفصلة: banner إلزامي في الجلسة الأساسية، وفحصه إن ظهر في separate-store، مع breadcrumb `qa-build-warning-absent` إذا غاب دون تحويله إلى timeout. regression المحلي `6/6` وtypecheck أخضران. يلزم PR/head CI/main CI وWindows QA جديد؛ الحكم **لا يُباع**.


## ملحق QA #53 — 2026-12-07 — F-30/F-24 وPaymentStep وصلوا، وreload سبق void

بعد PR #400 وmain CI `47818414055` على `main@8d274c3e5f9fba4a7ecbccabcadd65b75b03541b`، أُطلق Windows QA run `47819170313`. نجح smoke المعبأ. raw trace أثبت `F30-separate-store-open-complete` و`F30-phase:complete`، ثم `critical-business-open:complete` و`F24-phase:complete`. نجحت المصادقة، الوصول إلى POS، اختيار `كمبيوترات`، رفض tender الخيالي، البيع الصحيح وقراءة البيع.

توقف المسار عند `F19-void-renderer-reset` بالنص الحرفي:

```text
page.reload: Timeout 30000ms exceeded.
Call log: waiting for navigation until "load"
at windows-critical.cjs:263:63
```

لم يصل إلى `F19-void-ipc`، ولم يظهر `db-sync:sales:upsert begin`؛ لذلك لا يوجد دليل packaged على void أو return في هذا التشغيل. لا native crash مثبت؛ lifecycle انتهى page-close ثم process-exit code=0. تخطت provenance بعد critical failure، فلا يوجد installer SHA لهذا التشغيل.

الإصلاح التالي المميز يستخدم `page.reload({ waitUntil: 'commit', timeout: 30_000 })` ثم ينتظر `readyState` و`#root` صراحة؛ assertions التجارية وقناة IPC باقية دون تخفيف. regression المحلي `6/6` وtypecheck أخضرا. الحكم **لا يُباع** حتى PR/CI/main وQA جديد يثبت void/return والـhandler breadcrumbs.


## ملحق QA #54 — 2026-12-07 — navigation commit غير موثوق قبل void

بعد PR #401 وmain CI `47821405222` على `main@ee8dcec8e7423c37b19a9af125d82fcd4b013832`، نجح QA run `47821968077` في smoke وF-30/F-24 وPaymentStep والبيع الصحيح. توقف عند `F19-void-renderer-reset` حتى بعد استخدام `waitUntil:'commit'`.

الخطأ الحرفي:

```text
page.reload: Timeout 30000ms exceeded.
Call log: waiting for navigation until "commit"
at windows-critical.cjs:263:63
```

لم يصل التشغيل إلى `F19-void-ipc` أو handler `db-sync:sales:upsert`، ولا يوجد installer SHA لأن provenance تخطت. الاستنتاج المسموح: اعتماد harness على navigation event غير موثوق في هذا packaged Electron renderer؛ لا يوجد بعد دليل عيب void أو native crash.

الإصلاح التالي المميز يستدعي `window.location.reload()` عبر `page.evaluate` دون انتظار navigation، ثم ينتظر `readyState` و`#root` كما هو، مع إبقاء كل assertions وقناة IPC. regression المحلي `6/6` وtypecheck أخضرا. الحكم **لا يُباع** حتى merge/CI/main وQA جديد يثبت void/return.


# ملحق الحكم النهائي — 2026-12-08 — مقابل main@65f3ce1 وQA #69

## نتيجة بوابات الكود المحلية

أُعيد تشغيل فحوص المصدر بعد تصحيح مسار إعداد Vitest. النتيجة: `npm test -- --maxWorkers=2` = **256/256 ملفًا و1,554/1,554 اختبارًا**؛ `node --test scripts/qa/windows-critical.test.cjs` = **7/7**؛ `npm run typecheck` و`npm run lint` و`npm run check:architecture` و`npm run check:contract` ناجحة. هذا دليل Web/local فقط. أظهر `npm run perf:volume` صحة fixture بحجم 5,000 منتج و30,000 فاتورة و75,000 سطر، و`report_date_range` median `43.03ms` وp95 `45.2217ms`؛ القياس SQL/SQLite ولا يشمل React أو IPC أو الشبكة. لم يُعد تشغيل backup Electron في هذه اللقطة بسبب خطأ بيئي صريح `Cannot find module 'better-sqlite3'` رغم إعلان الحزمة في package manifest؛ لا يُسجل ذلك كفشل backup ولا كقبول جديد.

## جدول الحكم لكل القضايا

| القضية | المثبت القابل للمراجعة | الحد/البوابة المتبقية | الحكم الحالي |
|---|---|---|---|
| F-01 | Web/local وإعدادات الفواتير والـlegacy aliases | شرح legacy مستقل/قبول إنتاجي | جزئية |
| F-02 | ترجمة الفرع/كود backend موجود | PostgreSQL/Prisma/WAL وتزامن فعلي مع `VITE_API_BASE` | مفتوحة جزئيًا |
| F-03 | إيداع/إلغاء Web/local | خزنة فعلية | مغلقة Web/local |
| F-04 | قبول wallet وتحديثه | native ودفتر تاريخي | جزئية |
| F-05 | منع مضاعفة الاستيراد | أثر 280 صنفًا التاريخي | مغلقة Web/local |
| F-06 | إغلاق الحوار عند النجاح وبقاؤه عند quota failure | دفتر إنتاج | مغلقة Web/local |
| F-07 | synthetic identity/return ومحاولة raw trace | لا أثر يثبت فقد 15,700 أو duplicate invoices | **مفتوحة حرجة** |
| F-08 | حد وقت الإقفال | session refresh/native مستقل | جزئية |
| F-09 | واجهة بيع آجل/دين/درج محلية | قبول ميداني للدين/الدرج | مفتوحة جزئيًا |
| F-10 | متبقي للدفع Web/local | حدود خارج Web/local | مغلقة Web/local |
| F-11 | بقاء البيع بعد الإصلاح | جهاز متجر | مغلقة Web/local |
| F-12 | 41 فاتورة/3 صفحات وexpected cash داخل الوردية | خارج الوردية | مغلقة بحد الفترة |
| F-13 | رفض/تأكيد الشراء الحر وآثار UI | Electron/SQLite وقراءة المقدم | مغلقة جزئيًا |
| F-14 | quota للأنواع الأربعة | native/Windows | مغلقة Web/local |
| F-15 | فروع الإقفال ونافذة التأكيد | خزنة فعلية | مغلقة Web/local |
| F-16 | backup/restore محلي و38/38 | native/تزامن أجهزة | Web/local فقط |
| F-17 | fail-closed وexpiry محليًا وQA #69 عبر PaymentStep | Windows packaged clock mutation وترخيص production secret | **مفتوحة حرجة** |
| F-18 | إعدادات وopening balance 1,100 | حركة تفسر الانحراف التاريخي | مغلقة جزئيًا |
| F-19 | Web/local، وQA #69 أثبت UI tender/void/return في hosted unsigned | واقعة تاريخية/Windows متجر/طابعة | جزئية |
| F-20 | quota/net sales/counter guard | أجهزة متعددة/native | مغلقة Web/local |
| F-21 | UI ومساند محلية | Electron/SQLite/Windows/طابعة | مغلقة Web/local |
| F-22 | UI/contract/invoice مستقلة | لا ربط POS تلقائي | جزئية Web/local |
| F-23 | قبول درج وإيداع ضمن الدليل | قراءات تاريخية أخرى | مغلقة بحد الدليل |
| F-24 | QA #69 packaged: FIFO إلى صفر، damage=2، loss=240 | دفتر 50,000 التاريخي وسبب cost-zero | **مفتوحة حرجة** |
| F-25 | clean-store/KPI بعد migration | بيانات تاريخية مختلطة وdemo contamination | مفتوحة جزئيًا |
| F-26 | إعدادات وقالب invoice | طباعة فعلية | مغلقة Web/local |
| F-27 | قبول 2/2 محليًا | packaged/طابعة | مغلقة Web/local |
| F-28 | مسح وتحذير وإلغاء ضمن المسار | دفتر متجر حقيقي | مغلقة ضمن المسار |
| F-29 | دليل cashier و8/8 | تدريب ميداني ومثبت Windows | مفتوحة جزئيًا |
| F-30 | QA #69 packaged distinct userData sessions وبيعان مستقلان | مزامنة multi-device/store حقيقية وWAL | جزئية |
| F-31 | تنظيف السلة وهوية الكاشير في receipt HTML | cashier identity/printing ميداني | جزئية |
| F-32 | بحث customer وexport محلي | إثبات القراءة الأصلية كاملة في كل التقارير | مفتوحة جزئيًا |
| F-33 | RBAC matrix 14/14 محليًا | Server/Electron/multi-device RBAC | مغلقة Web/local |

## الحرجيات والقرار التجاري

QA #69 (`47930227912`) على `main@a0d9073a5f36b6aa7c3e5220d37c7dee7404e8e0` كان تشغيلًا معبأً أخضر كاملًا لسيناريوهاته: smoke وcritical وprovenance ورفع unsigned installer. المثبت هو `ElAhmedRetail-QA-NOT-FOR-SALE-3.1.2-rc.1-x64-Setup.exe`، حجمه `112893229` bytes، وSHA256 `55e111f841d12b0840cdc8984302dbe61c3bb71234b2d135bff9288663a22fc3`، مع artifact digest `sha256:2fe5d8e5d26fdced4f29a036bb904535b1f37a7d924b19487a4cc7759067a4b3`. هذه provenance لحزمة unsigned وليست قبول متجر أو توقيعًا تجاريًا.

وعليه: **الحكم التجاري النهائي هو لا يُباع**. F-07 مفتوحة لأن الأثر الخام لا يثبت فقد 15,700 أو تكرار invoice؛ F-17 مفتوحة بسبب بوابة clock/production-secret خارج الدليل المعبأ الحالي؛ F-24 مفتوحة لأن QA synthetic ولم يعِد بناء حادثة 50,000؛ F-19 جزئية رغم اكتمال سيناريو QA #69؛ وF-30 جزئية لأن distinct userData sessions ليست مزامنة أجهزة/متاجر حقيقية. لا تُحوّل phase complete أو smoke إلى إغلاق تجاري.

## إيه اللي ناقص عشان 10/10؟

1. بوابة Windows Store/جهاز متجر حقيقي مع installer موقّع، واحتفاظ بسجل build/provenance قابل للتدقيق.
2. تزامن PostgreSQL/Prisma/WAL متعدد العملاء والأجهزة والمتاجر على بيئة تشغيل حقيقية، لا distinct local userData فقط.
3. إثبات F-07 من raw records مستقلة تربط sale ID ورقم الفاتورة والعداد وحركات الدرج وحالة backup قبل/بعد؛ إذا تعذر ذلك يبقى الادعاء التاريخي غير مثبت.
4. إعادة بناء دفتر F-24 التاريخي وسبب التكلفة الصفرية/خسارة 50,000، لا synthetic FIFO فقط.
5. تدوير `VITE_LICENSE_SECRET` خارج Git مع اختبار clock rollback على Windows packaged وترخيص production دون كشف السر.
6. طابعة حرارية حقيقية 58mm/80mm وطابعة A4 حقيقية، مع أدلة مخرجات وفشل/استرجاع؛ الاختبارات الرقمية لا تكفي.
7. تدريب cashier ميداني موثق first-day، وقياس UX/IPC/network تحت حمل فعلي، لا SQL timings وحدها.
8. إكمال F-02/F-04/F-08/F-18/F-25/F-29 وبقية حدود Web/local على بيئاتها الخارجية، ثم إعادة إصدار installer تجاري جديد برقم إصدار جديد بعد اجتياز كل البوابات.

حتى إغلاق هذه الحدود بدليل قابل للمراجعة، لا يوجد أساس مسؤول لعبارة «جاهز للبيع».

## ملحق الحالة بعد PR #419 — 2026-12-08 02:07 EET

Main CI run `47949941063` على `main@b1e2781aefb7713d28e0800992d2e4e0c8cd81b0` انتهى **Success**؛ فحوص Frontend/Backend/Security وUnit tests وBuild ورفع artifact ناجحة، وDeploy Production نجح كفحص مع تخطي النشر لغياب أسرار `PROD_HOST/PROD_USER/PROD_SSH_KEY`، وDeploy Staging متخطٍ. لا يغيّر ذلك أي بوابة packaged أو خارجية.

توثيق المستخدم العربي الموسع موجود في `docs/guide/README.md` و`docs/guide/first-day-checklist.md` و`docs/guide/faq-troubleshooting.md` و`docs/guide/shopkeeper-handbook.md` و`docs/guide/operations-backup-license-ar.md`. مسار الواجهة هو `src/components/pos/CashierOnboarding.tsx`، واختبارات الدليل والكاشير هي `src/test/components/CashierOnboarding.test.tsx` و`src/test/pages/HelpPage.test.tsx`. هذه ملفات تشغيل/تعليم للمستخدم وليست بديلًا عن تقرير التدقيق أو التدريب الميداني.

دليل backup Electron السابق الصحيح موثق في النسخة التاريخية من هذا التقرير عند السطر 127: Electron `33.4.11` بعد ABI rebuild، `scripts/qa-backup-electron.cjs` عبر Electron الحقيقي، **6/6** على 51 جدولًا، healthy SHA `dce370fecd9f4d85f2ff33329cb52a788583ab46f8acdf6c7e3541d8893b2b02` وrollback SHA `a66265591d0261fa6dfd6d3e13f01cf5548b0ed41870ccdd9e22890b5c08b5a0`. محاولة Node الحالية ليست تشغيلًا صحيحًا للـharness ولا تُحسب قبولًا.

تم رفع رقم الإصدار المصدري إلى **3.1.3** في `package.json` و`package-lock.json` كسبب مميز لحزمة Windows التالية. لم يُنتج installer 3.1.3 بعد؛ لذلك لا توجد SHA أو digest جديدة يجوز نسبتها إليه. بعد PR/CI/main CI فقط يُشغّل Windows QA مرة واحدة، مع إبقاء اسم الحزمة `unsigned/NOT FOR SALE` والحكم **لا يُباع**.


## 28. PR #421/#422 وWindows QA 3.1.3 — 2026-12-09

أصلح PR #421 (`b1671e3`) تعليق قراءة البيع بعد PaymentStep بإعادة فتح renderer المعبأ على نفس `userData`. دُمج عند `main@ce380a1958bc30546b07e3f8e2b7b555341d08c9`، وانتهى Main CI `48175757336` بنجاح. QA `48176527648` على هذا الرأس نجح smoke ثم أُلغي عند حد 45 دقيقة أثناء `F30-separate-store-open`; لم تُحسب provenance أو SHA.

أضاف PR #422 (`21acb68`) bounded probe لـF30 بمهلة 30 ثانية وتسجيل الحظر جزئيًا. regression المحلي 7/7، وtypecheck/lint خضراء. دُمج عند `main@5b488d058a36b87a59a9117b2e360ef732c9f638`، وMain CI `48185352523` انتهى Success.

Windows QA `48186057535` على `5b488d0` انتهى Success خلال 5m45s. نجحت كل خطوات build وnative rebuild وNSIS وsmoke وcritical وmanifest ورفع artifacts. F30 نفذت جلستين packaged منفصلتين ببيعين مستقلين ودرج `20` لكل متجر. F24 أثبتت FIFO synthetic إلى quantity صفر مع damage quantity `2` وloss `240`. F19 أثبتت رفض tender الخيالي من PaymentStep، ثم البيع النقدي وvoid وreturn. F17 أثبتت رفض expiry وclock rollback داخل مسار الترخيص المعبأ. F07 عثرت على `ACC-000001` الحالي فقط، ولم تجد أثر `ACC-000005` أو حركات الدرج التاريخية.

diagnostics artifact هو ID `16228593984` بحجم `5500` bytes وdigest `sha256:5177345d70c1a9c649bf14cfda3e60d39f8fa5ba100ad1c4837135bfcaede426`. artifact المثبت ID `16228479106` وحجمه `112908113` bytes وdigest `sha256:726e8647a57d0939ca4ebbe2e35e2d9990fdca025b82301c5e6381573e6e4978`. تنزيل ZIP عبر GitHub CLI وREST فشل حرفيًا بـ`unexpected EOF`، لذلك لا توجد installer SHA قابلة لإعادة الحساب محليًا من ZIP كامل. لا يُخلط archive digest مع installer SHA.

تظل F-07 مفتوحة، وF-17/F-19/F-24/F-30 مثبتة فقط ضمن حدود السيناريو hosted/unsigned الموثق. البوابات الخارجية هي Windows متجر حقيقي، التوقيع، الطابعة، تعدد الأجهزة، raw trace التاريخي، وتدوير `VITE_LICENSE_SECRET`. الحكم التجاري **لا يُباع**.


## 29. QA 3.1.3 بعد PR #426 و#427 — 2026-12-10

PR #426 (`f72a45a`) أضاف bounded cleanup بعد فشل فتح جلسة packaged. دُمج عند `main@57dfc4ee97767eaad16427cd0176d364de182ff4`، وانتهى Main CI `48426161190` بنجاح. Windows QA `48426928539` على هذا الرأس نجح حتى Smoke، ثم ظل child separate-store حيًا وانتهى التشغيل `cancelled` عند حد 45 دقيقة. سجل الـtrace timeout في `F30-separate-store-open` ثم `F19-valid-tender-confirm-click`، ولم تُحسب provenance أو installer SHA.

ثبت التشخيص أن `withTimeout` كان يلغي انتظار `Promise.race` فقط، ولا يلغي عملية Electron الداخلية. PR #427 (`a9b6991`) أضاف cancellation hook و`forceCloseApp` bounded مع kill للـchild. regression `windows-critical.test.cjs` نجح 7/7، وفحوص الرأس خضراء. دُمج عند `main@871e67e834697c1545f77b4b546345b15e650f0d`، وانتهى Main CI `48436262454` بنجاح.

Windows QA `48436958751` على `871e67e` انتهى Success خلال 10m42s. نجحت build وnative rebuild وNSIS وSmoke وcritical وprovenance ورفع artifacts. الحزمة unsigned وNOT FOR SALE. artifact installer ID هو `16348954566`، حجمه `112909448` bytes، وarchive digest هو `sha256:b6fb74fc91e8f23b136a92563c532994049ffc18d532a9e8eea7ffb2da034b34`. بعد فشل التنزيل الأول بـ`unexpected EOF`، نجح مسار GitHub artifact API البديل. `unzip -t` والـcentral directory سليمَان. اسم المثبت `ElAhmedRetail-QA-NOT-FOR-SALE-3.1.3-rc.1-x64-Setup.exe`، حجمه `112893575` bytes، وinstaller SHA256 هو `f4a36a74f1033813ef95d21668b9741c7a80abbb5f76586b50602e85b4c81f0a`. القيمة طابقت `qa-manifest.json` و`SHA256SUMS.txt`. archive digest وinstaller SHA قيمتان منفصلتان.

F30 لم يُغلق. same-userData second launch انتهى طبيعيًا، لكن separate-store وصل إلى حد الحظر ولم ينفذ business assertions. F24 نجح على دفتر packaged synthetic حالي: product quantity صفر، الدفعات إلى صفر، وdamage quantity اثنان وestimatedLoss يساوي 240. هذا لا يعيد بناء حادثة الخسارة التاريخية البالغة 50,000. F19 اكتمل عبر PaymentStep المعبأ: رُفض imaginary tender، ثم اكتمل valid sale وvoid وreturn، وظهر `F19-void-ipc:complete` و`F19-return-ipc:complete`. F17 اكتمل ضمن hosted packaged scope لرفض expiry وclock rollback مع بقاء المسودة دون تغيير؛ تغيير ساعة نظام Windows وترخيص production secret ما زالا خارج البوابة. F07 بقيت محاولة فقط، ووجدت السجلات الحالية `ACC-000001` دون raw evidence يثبت فقد 15,700 أو duplicate invoices.

يبقى الحكم التجاري **لا يُباع**. F-07 مفتوحة حرجة. F-17 وF-19 وF-24 وF-30 مثبتة فقط داخل حدود hosted/unsigned المعلنة، ولا تتحول هذه النتائج إلى قبول متجر. البوابات المفتوحة هي Windows متجر حقيقي، توقيع المثبت، الطابعة الحرارية 58/80 وA4، مزامنة الأجهزة والمتاجر الحقيقية، تدوير `VITE_LICENSE_SECRET` خارج Git، تدريب الكاشير الميداني، واسترجاع raw trace التاريخي لـF-07. قسم «إيه اللي ناقص عشان 10/10» وجدول F-01..F-33 السابقان يظلان ساريين دون تخفيف.


## 30. ما بعد PR #428 — حالة التوثيق الحالية

دُمج PR #428 التوثيقي عند `main@3d5106fb30fdfa7195f626af7277fe79a6985c0d`. Main CI `48442271444` انتهى Success. نجحت وظائف Backend Tests وFrontend typecheck/lint/unit/build وSecurity Audit وDeploy Production كفحص، بينما Deploy Staging متخطٍ. تحذير Node 20 ظهر كـannotation غير حاجب.

هذا الدمج يحفظ أدلة Windows QA `48436958751` ونسخة 3.1.3 وinstaller SHA وإثباتات F24/F19/F17، مع بقاء F-07 مفتوحة حرجة وF-30 جزئية/محظورة. لا يغيّر الدمج الحكم التجاري. الحكم يظل **لا يُباع**.

الخطوة التالية ليست قبولًا تجاريًا. يلزم بحث تاريخي مستقل لـF-07 بأثر خام يثبت فقد 15,700 أو duplicate invoices، أو سجل عدم قابلية إثبات موثق بالأوامر والنطاق والنتائج. يلزم أيضًا مسار مستقل لـF-30 ينفذ separate-store business assertions فعلية أو يثبت قيد boundary بدليل trace يحدد ما يمنع assertions وما يتطلبه تغيير المنتج. لا تُعاد Windows QA قبل source/harness change مميز.

البوابات الخارجية الباقية هي Windows متجر حقيقي، توقيع المثبت، طابعة حرارية 58/80 وA4، مزامنة أجهزة ومتاجر حقيقية، تدوير `VITE_LICENSE_SECRET` خارج Git، تدريب الكاشير الميداني، والأثر الخام التاريخي لـF-07 إن لم يظهر.

## 31. Windows QA `48669399160` بعد PR #434 — 2026-12-11

دُمج PR #434 عند `main@5cfc286d068a81d4701e80902a32b9b9ade6ae33`، وانتهى Main CI `48668887345` بنجاح. Windows QA `48669399160` على `main` نجح في smoke وcritical وprovenance ورفع المثبت خلال 9m38s.

### حزمة 3.1.3-rc.1 وprovenance

diagnostics artifact هو `16467790634`، حجمه `9832` bytes، وarchive digest هو `sha256:32ee16f541eb6befc4c00d79dbd4837a074c1f5cba05af9039bfbe300fcce8ee`. installer artifact هو `16467835512`، حجمه `112913407` bytes، وarchive digest هو `sha256:f1f6825d737e8702bd19be47de177867c8f73574bb1f260d8e244444a429ce94`. نجح `unzip -t` وفحص central directory.

المثبت المستخرج هو `ElAhmedRetail-QA-NOT-FOR-SALE-3.1.3-rc.1-x64-Setup.exe` بحجم `112893330` bytes. installer SHA256 المعاد حسابها محليًا هي `360316fa66542a3dda58ad8ec73564f445453d9e6245af8fe0376500c56e7e96`، وطابقت `qa-manifest.json` و`SHA256SUMS.txt`. الحزمة unsigned وNOT FOR SALE، وarchive digest منفصل عن installer SHA.

### الحكم على الحرجيات

| الحرجة | نتيجة QA 48669399160 | الحكم الحالي |
|---|---|---|
| F-07 | `attempted`؛ وجد `ACC-000001` الحالي ولم يجد `ACC-000005` أو حركات الدرج التاريخية، ولا raw evidence لفقد `15700` أو duplicate invoices | مفتوحة حرجة وقت §31؛ حُسمت في §32 |
| F-17 | expiry وclock rollback رُفضا داخل PaymentStep المعبأ، مع بقاء المسودة دون تغيير | مثبتة ضمن hosted/unsigned scope؛ بوابة OS wall-clock وproduction secret مفتوحة |
| F-19 | imaginary tender مرفوض، ثم sale وvoid وreturn مكتملة، مع `F19-void-ipc:complete` و`F19-return-ipc:complete` | مثبتة ضمن hosted/unsigned scope؛ لا يثبت الواقعة التاريخية |
| F-24 | FIFO current ledger إلى quantity صفر، دفعتان `remainingQty=0`، damage `2` وestimatedLoss `240` | مثبتة ضمن hosted/unsigned scope؛ لا تعيد بناء حادثة `50000` |
| F-30 | full-kill sequential: store A وB نفذا business assertions فعلية، وكل منهما `sales=1,cash=20` | دليل packaged sequential ناجح بحدوده؛ لا مزامنة أجهزة/متاجر حقيقية |

سجل trace F-30 إغلاق primary ثم `F30-sequential-store-a-business-complete` و`F30-sequential-store-b-business-complete` وprocess exit code `0` لكل جلسة. هذا يثبت local stores منفصلة بعد full-kill. لا يثبت shared-store synchronization.

snapshot F-07 الخام صدر من SQLite read-only، وسجل schema وrow counts. counts ذات الصلة هي `sales=2` و`sale_items=2` و`safe_transactions=2` و`stock_movements=3` و`audit_logs=2` و`products=3` و`product_batches=5` و`damaged_items=1` و`return_records=1` و`shift_closings=0`. النتيجة تبقى حالة QA الحالية، لا raw historical trace للحادثة.

الحكم التجاري **لا يُباع**. F-07 كانت حرجة ومفتوحة وقت §31 (حُسمت لاحقًا في §32 بحدودها)، والبوابات الخارجية ما زالت تشمل Windows متجرًا حقيقيًا، توقيع المثبت، طباعة 58/80 وA4، مزامنة الأجهزة والمتاجر، تدوير `VITE_LICENSE_SECRET` خارج Git، تدريب الكاشير الميداني، والأثر التاريخي الخام لـF-07.


## 32. تقييم إغلاق F-07 — 2026-12-11

التقييم الكامل في `docs/qa/dec-2026/f07-closure-assessment-2026-12-11.md`. الخلاصة الحاكمة:

- **الآلية مثبتة ومصلحة**: PR #269 أعاد إنتاج الإقرار الكاذب حرفيًا على `132cacaf` (عُرض `ACC-000001`/15,700، والملتزم 200، والدرج 15,900، و15,700 بلا صف بيع بعد استعادة في ملف جديد غاب فيه العداد)، ثم أثبت الإصلاح على `c633427a` (`ACC-000003`/15,700 ملتزمًا، والدفتران 15,900، وتسوية 16,000 بعد إعادة الفتح)، مع قبول 13 بيعًا فريدًا `ACC-000001..013` بإجمالي 16,900 على Chromium وLinux Electron.
- **regression قائم في CI**: `salePersistenceF07.test.ts` (4)، `f07InvoiceIntegrityAcceptance.test.ts` (1)، `invoiceNumberCounter.test.ts`، رفض الرقم المكرر القديم في المرتجع، و`e2e/receipt-identity-F07.spec.ts` و`e2e/sales-persistence-F07.spec.ts`؛ وأضيف `f07HistoricalSequenceAcceptance.test.ts` الذي يعيد التسلسل التاريخي (11 بيعًا، حذف العداد، 15,700، بيع ثالث عشر) ويثبت `ACC-000012` ثم `ACC-000013` وبقاء 15,700 ووجود `ACC-000005` مرة واحدة.
- **عدم قابلية الإثبات موثقة**: بحث PR #430 على كل Git refs وبحث مستقل عبر GitHub API في 2026-12-11 (issues وPRs وcommits والشجرة الكاملة 2,263 مسارًا و`sample_backup.json` والبذور وartifacts وسجلات تشغيلات QA الثلاث) — كلها صفر أثر متجر تاريخي. لا تُنسب الواقعة الأصلية سببيًا إلى الآلية.
- **الحكم**: F-07 **مغلقة بحدود**: آلية مصلحة مثبتة + واقعة تاريخية غير قابلة للإثبات موثقة. تنفيذ سيناريو الاستعادة داخل مثبت Windows المعبأ نفسه يبقى ضمن بوابة Windows المتجر الحقيقي. أي رقم مكرر أو إقرار كاذب أو بيع مفقود جديد يعيد فتحها فورًا.
- **الحكم التجاري يبقى لا يُباع**: البوابات الخارجية قائمة كما هي — Windows متجر حقيقي، توقيع المثبت، طابعات 58/80 وA4، مزامنة أجهزة ومتاجر حقيقية، تدوير `VITE_LICENSE_SECRET` خارج Git، تدريب كاشير ميداني، وتجربة 14 يومًا ومفاتيح GX الموقعة والدليل العربي قبل البيع. F-17 وF-19 وF-24 وF-30 تبقى بحدود §31 دون توسعة.
