# سجل مطابقة بلاغات الأحمد Retail Suite — نسخة الاستلام

المرجع الحاكم: المرفق `findings-33-register-for-manus.md`، المستلم 2 ديسمبر 2026 الساعة 09:43 بتوقيت القاهرة، SHA-256: `bc9b3c8d3b58aefb3c5523efa7b51f9f899ffd1599346d5b0e413b6c0f7cb6a9`. يُرجع رقم السطر إلى هذا الملف، لا إلى ملف البصمة الأول في بيئة الحساب الآخر. المرفق سجل منقول لا دفتر حركات خام. افصل المطابقة التاريخية عن اختبار الفرع وعن قبول المنتج بعد الدمج.

| معرف | وصف البلاغ المرجعي | PR أو أثر مطابق بالوصف | حدود المطابقة أو معيار الحسم |
|---|---|---|---|
| F-01 | إعدادات بلا شرح ولاحقة «ش. ذ. م. م» (سطر 38) | [#237](https://github.com/alf-2006/elahmed-retail-suite-main/pull/237) — ترك اللاحقة فارغة افتراضياً | تطابق جزئي؛ شرح الإعدادات وإبقاء بيانات المتاجر القديمة يحتاجان قبول واجهة. |
| F-02 | مصطلحات WAL/Server واسم Main Branch (سطر 38) | [#239](https://github.com/alf-2006/elahmed-retail-suite-main/pull/239) — تعريب الفرع الافتراضي | لا يعالج مصطلحي WAL/Server؛ لا تُرحَّل أسماء المتاجر القديمة. |
| F-03 | إيداع بلا تأكيد ونوافذ بلا aria-modal (سطر 33) | [#241](https://github.com/alf-2006/elahmed-retail-suite-main/pull/241) — حوارات المحافظ والموردين والعملاء | الإيداع إجراء مستقل عن خصائص الحوار؛ افحص المعاينة والإلغاء وعدم تسجيل حركة. |
| F-04 | رصيد المحفظة لا يتحدث، و«استرداد» بدل «استيراد» (سطر 34) | [#251](https://github.com/alf-2006/elahmed-retail-suite-main/pull/251) يطابق شق الألفاظ | تحديث الرصيد يحتاج فحصاً مستقلاً بعد إيداع وسحب وإعادة فتح. |
| F-05 | 280 صنفاً تدخل بتكلفة صفر عند رفض عنوان «سعر التكلفة»؛ إعادة استيراد 4 منتجات أظهرت 8 (سطر 21) | [#240](https://github.com/alf-2006/elahmed-retail-suite-main/pull/240) لعناوين الأسعار؛ [#248](https://github.com/alf-2006/elahmed-retail-suite-main/pull/248) لمسار الاستيراد | تطابق جزئي؛ 280 عدد أصناف وليس سعر صنف. افحص ثبات الهوية والدفعة عند إعادة الاستيراد. |
| F-06 | حوار الاستيراد يبقى مفتوحاً وصفحة مخزون غير موصولة (سطر 35) | [#248](https://github.com/alf-2006/elahmed-retail-suite-main/pull/248) يصل المسار القديم؛ [#251](https://github.com/alf-2006/elahmed-retail-suite-main/pull/251) يغير نصوصاً فقط | إغلاق الحوار بعد نجاح الحفظ حالة منفصلة، يجب ألا يغلق عند الخطأ. |
| F-07 | سبع فواتير ACC-000001؛ 15,700 غائبة والعداد 1؛ مرتجع غير مستهدف في 6/7؛ رقم 13 كرر ACC-000005 مع رقم 11 (سطر 9) | [#250](https://github.com/alf-2006/elahmed-retail-suite-main/pull/250) اختبار فقط؛ [#227](https://github.com/alf-2006/elahmed-retail-suite-main/pull/227) و[#246](https://github.com/alf-2006/elahmed-retail-suite-main/pull/246) و[#247](https://github.com/alf-2006/elahmed-retail-suite-main/pull/247) تتعلق بالكتابة | الواقعة لم تتكرر في محاولة مخصصة 000001→000003. لا تنسب فقد الفاتورة لجذر غير مثبت. |
| F-08 | أرقام إقفال مضاعفة أو لا تتحدث في الجلسة (سطر 22) | [#238](https://github.com/alf-2006/elahmed-retail-suite-main/pull/238) يعالج حد وقت الإقفال في Electron | مطابقة جزئية؛ لا يغلق عرض الأرقام أو تحديث الجلسة تلقائياً. |
| F-09 | لا بيع آجل (سطر 38) | غير مطابقة — تحتاج تحقق | [#245](https://github.com/alf-2006/elahmed-retail-suite-main/pull/245) يشرح جلسة التبويب ولا يعالج البيع الآجل. تحقق من حفظ دين العميل وعدم زيادة الدرج نقداً. |
| F-10 | باقي سالب مربك (سطر 38) | [#230](https://github.com/alf-2006/elahmed-retail-suite-main/pull/230)/[#242](https://github.com/alf-2006/elahmed-retail-suite-main/pull/242) مرتبطان بحارس الدفع؛ ليسا إثباتاً لشكل النقص | اختبر المبلغ الأقل من المستحق وعبارة «متبقي للدفع» وعدم إنشاء بيع. |
| F-11 | رسالة نجاح البيع تختفي بسرعة (سطر 38) | [#255](https://github.com/alf-2006/elahmed-retail-suite-main/pull/255) — انتظار «بيع جديد» وإعادة طباعة | يلزم بقاء الشاشة وعدم تعديل سلة مخفية أو تكرار العملية. |
| F-12 | غياب ترقيم الصفحات لقائمة المبيعات الطويلة؛ وقراءة ارتفع تصنيفها لمهم لتأثير على expectedCash (سطر 38) | قائمة المبيعات: ابحث عن إثبات تنقّل الصفوف؛ لا صلة مثبتة بين الترقيم وexpectedCash | شق expectedCash: غير مطابقة — تحتاج تحقق. لا تدّع أن ترقيم السجل يغير الدرج. |
| F-13 | شراء غير مربوط يرفع دين المورد دون مخزون أو تحذير؛ قراءة أخرى: مقدم تقسيط 2,000 غائب من التقارير (سطر 23) | [#236](https://github.com/alf-2006/elahmed-retail-suite-main/pull/236) لشق الشراء فقط | شق المقدّم: غير مطابقة — تحتاج تحقق. افصل قبض النقد عن إثبات الإيراد دون احتسابه مرتين. |
| F-14 | لا مرتجعات مشتريات؛ قراءة أخرى: قائمة قطع غيار الصيانة فارغة (سطر 24) | [#256](https://github.com/alf-2006/elahmed-retail-suite-main/pull/256) لمرتجع الشراء فقط | F-21 تكرار للشق الأول وفق المرجع؛ قطع الغيار: غير مطابقة — تحتاج تحقق. |
| F-15 | رسالة «عجز خزنة» مضللة (سطر 38) | غير مطابقة — تحتاج تحقق | [#252](https://github.com/alf-2006/elahmed-retail-suite-main/pull/252) يشرح دفتر المورد وليس دليل إصلاح لرسالة الخزنة. |
| F-16 | العملاء يُستعادون بصورة صحيحة (سطر 41) | ليست عيباً؛ أغلقت تاريخياً بإعادة اختبار بحسب المرفق | لا تُحسب إصلاحاً جديداً. اختبار استعادة النسخ في الجولة الثالثة مستقل. |
| F-17 | إرجاع الوقت ستة أشهر يحيي تجربة منتهية؛ قراءة تتعلق بمنطق التفعيل أيضاً (سطر 10) | [#228](https://github.com/alf-2006/elahmed-retail-suite-main/pull/228) + [#243](https://github.com/alf-2006/elahmed-retail-suite-main/pull/243) | قرار دفاعي بسجل اختبار منتهٍ ووقت محقون فقط؛ لا تعد محاكاة البوابة إثبات تشغيل جهاز كامل أو إصدار متجر. |
| F-18 | إعدادات لا تثبت/لا تنعكس؛ وقراءة أخرى: انحراف رصيد مورد ديمو 1,100 (سطر 25) | [#249](https://github.com/alf-2006/elahmed-retail-suite-main/pull/249) اختبار للمسار الأول فقط | الرصيد: غير مطابقة — تحتاج تحقق. افحص الحركات المنشئة للرصيد لا الرقم فقط. |
| F-19 | الأصلي: مبلغ مستلم خيالي. هذا هو F-24 في البريف فقط (سطر 11) | [#230](https://github.com/alf-2006/elahmed-retail-suite-main/pull/230) تغيّر المصدر؛ [#242](https://github.com/alf-2006/elahmed-retail-suite-main/pull/242) تغطية وعرض | تطابق موثق للهوية، وليس إغلاقاً. البلاغ يورد 999,999,999 و999,999,999,999 وباقيين 999,999,849 و999,999,819؛ لا تفترض اقتراناً لم يحدده المصدر. |
| F-20 | فشل صامت عند امتلاء التخزين؛ صافي تقرير 15,800 مقابل داشبورد 15,650 (سطر 26) | [#231](https://github.com/alf-2006/elahmed-retail-suite-main/pull/231) إنذار، [#247](https://github.com/alf-2006/elahmed-retail-suite-main/pull/247) تراجع، [#229](https://github.com/alf-2006/elahmed-retail-suite-main/pull/229) صافي | إثبات منفصل لعدم خسارة البيانات ولخصم المرتجعات. |
| F-21 | مكرر لـF-14 في غياب مرتجع المشتريات (سطر 24) | إحالة إلى F-14 و[#256](https://github.com/alf-2006/elahmed-retail-suite-main/pull/256) | لا يُحصى عيباً جديداً ولا ادعاء بإغلاق F-14. لا تربطه بقطع الغيار دون دليل مستقل. |
| F-22 | عقد تقسيط بلا بيع/عميل مربوط؛ واسم المحل يختفي من الفاتورة بعد حفظ الإعدادات (سطر 27) | [#234](https://github.com/alf-2006/elahmed-retail-suite-main/pull/234) يخص CRM فقط | اختبار الإعدادات/الطباعة مستقل عن التقسيط. غير مطابقة — تحتاج تحقق لربط PR إصلاح اسم المحل. |
| F-23 | (أ) إقفال 1,550 بدلاً من 6,550 بعد إيداع 5,000؛ (ب) داشبورد 709,813.40 مقابل تقارير 657,113.35 (سطر 13) | (أ) [#222](https://github.com/alf-2006/elahmed-retail-suite-main/pull/222) و#238 لهما صلة بالدرج/الحد الزمني؛ (ب) [#229](https://github.com/alf-2006/elahmed-retail-suite-main/pull/229) يتعلق بصافي التقارير | لا دليل أن [#229](https://github.com/alf-2006/elahmed-retail-suite-main/pull/229) يصلح الإيداع. سجل دليل كل قراءة وطبقة تشغيلها على حدة. |
| F-24 | الأصلي: تكلفة مخزون صفر وخسارة تالف 50,000 دون حركة تالف، منسوبة في البلاغ للبذرة/الديمو (سطر 14) | [#244](https://github.com/alf-2006/elahmed-retail-suite-main/pull/244) اختبار فقط؛ لا تربطه بمبلغ الدفع في البريف | الهوية مطابقة؛ لم تثبت آلية التسرب بإصلاح إنتاج. لا تحذف حركة اعتماداً على مبلغها. |
| F-25 | ربح داشبورد 8,850 يشمل بيع ديمو 50,000 (سطر 28) | [#261](https://github.com/alf-2006/elahmed-retail-suite-main/pull/261) للديمو الجديد؛ [#244](https://github.com/alf-2006/elahmed-retail-suite-main/pull/244) اختبار مؤشرات | لا دليل من إنشاء مسار معزول جديد على إصلاح أرصدة تاريخية مختلطة. |
| F-26 | إعدادات الفاتورة بلا إشعار حفظ (سطر 38) | غير مطابقة — تحتاج تحقق | [#249](https://github.com/alf-2006/elahmed-retail-suite-main/pull/249) يخص التبويب العام ولا يثبت إشعار إعدادات الفاتورة. |
| F-27 | اختيار منتج بلا تمييز بصري (سطر 38) | غير مطابقة — تحتاج تحقق | [#254](https://github.com/alf-2006/elahmed-retail-suite-main/pull/254) تحذير بيانات الويب، لا تمييز المنتج؛ [#232](https://github.com/alf-2006/elahmed-retail-suite-main/pull/232) يقفل الشبكة وقت الدفع فقط. |
| F-28 | زر مسح بيانات المتجر مدفون — وليس مسح سلة البيع (سطر 38) | غير مطابقة — تحتاج تحقق | افحص اكتشاف الإجراء للمالك، التحذير وإلغاء المسح دون تعديل متجر حقيقي؛ لا تخلط مسح الديمو بمسح دفاتر حقيقية. |
| F-29 | لا إرشاد لكاشير جديد (سطر 38) | [#257](https://github.com/alf-2006/elahmed-retail-suite-main/pull/257) كتيب وتدريب وأول يوم | يجب أن يَفتح الدليل الحقيقي دون فقد العميل أو الدفع الجاري. |
| F-30 | بيعتان متزامنتان تزيدان العدد من 21 إلى 22 بدلاً من 23 (سطر 15) | [#227](https://github.com/alf-2006/elahmed-retail-suite-main/pull/227) دمج الكتابات، [#246](https://github.com/alf-2006/elahmed-retail-suite-main/pull/246) تسلسل تأكيد البيع، [#247](https://github.com/alf-2006/elahmed-retail-suite-main/pull/247) مرتبط بالتراجع | ينبغي وجود فاتورتين مستقلتين وأثرين صحيحين بعد إعادة الفتح؛ التنافس الحقيقي لا يحاكى بمجرد استدعاءين متتابعين. |
| F-31 | انتقال سلة بعد الخروج؛ وظهور اسم الكاشير «admin» (سطر 29) | [#233](https://github.com/alf-2006/elahmed-retail-suite-main/pull/233) لتنظيف السلة | اسم الكاشير شق مستقل؛ افحص هوية الموظف على البيع والإيصال. |
| F-32 | لا بحث عميل بالاسم؛ مذكورة أيضاً ضمن أولوية الإصلاح (سطر 38) | غير مطابقة — تحتاج تحقق | [#232](https://github.com/alf-2006/elahmed-retail-suite-main/pull/232) يقفل شبكة المنتجات وقت الدفع؛ لا يثبت إصلاح البحث رغم نسبته التاريخية إلى F-32. |
| F-33 | الصلاحيات سليمة بحسب إعادة التقييم التاريخية (سطر 41) | ليست عيباً؛ [#262](https://github.com/alf-2006/elahmed-retail-suite-main/pull/262) دليل دفاعي إضافي | لا تُعتبر تصديقاً على كل الإجراءات المالية أو كل الأدوار في النسخة اللاحقة. |

### مراجع مستقلة حتى لا تضيع الأدلة خلف اختلاف الأرقام

- **TIME (سطر 12؛ F-19 في البريف فقط، الرقم الأصلي للتوقيت غير محدد — غير مطابقة — تحتاج تحقق):** بيع 00:30 بتوقيت القاهرة يختفي بعد 02:00. [#229](https://github.com/alf-2006/elahmed-retail-suite-main/pull/229). تقارن البطاقة والتقرير ومجموعة الفواتير نفسها، بتوقيت المتجر لا من إعداد جهاز الاختبار وحده.
- **TENDER (F-19 الأصلي، سطر 11؛ F-24 في البريف):** قبول 999,999,999 وحفظ باقي خيالي. [#230](https://github.com/alf-2006/elahmed-retail-suite-main/pull/230) تغيّر المصدر؛ [#242](https://github.com/alf-2006/elahmed-retail-suite-main/pull/242) يضيف تغطية ويعدل العرض. يلزم رفض الحفظ وغياب أية حركة ثم بيع طبيعي صحيح.
- **KPI (F-24 الأصلي، سطر 14):** تكلفة مخزون صفر وخسائر تالف وهمية 50,000 منسوبة لتسرب الديمو في الإفادة. [#244](https://github.com/alf-2006/elahmed-retail-suite-main/pull/244) اختبار فقط. يلزم تمييز مستند خسارة حقيقي من اصطناعي ومقارنة دفتر مستقل، وعدم استنتاج أصل مبلغ بعينه من قيمته.
- **DEMO-0003 (سطر 18، إضافية خارج الـ33):** التاسع من ثمانية بإجمالي 112,410؛ مثال إضافي سبع إضافات لمخزون ست. [#261](https://github.com/alf-2006/elahmed-retail-suite-main/pull/261). الحرجة تشمل تحققاً عند إضافة الصنف وعند اعتماد الفاتورة وعدم الأثر عند رفضها. عند اكتشاف عيب مشابه في POS الحقيقي يسجل كعيب مستقل لا يُغلق بإصلاح الديمو.

التوزيع التاريخي المنقول: 6 حرجة، 10 مهمة، 3 بسيطة، 12 UX، 2 ليستا عيباً. لا يستخدم هذا التوزيع لإجبار الأوصاف المركبة على ستة إدخالات حرجة؛ لا يتكرر عدّ F-32 ولا تدخل DEMO-0003 في عدّ الـ33. تتغير **حالة الإصلاح** مع الأدلة وCI، ولا يتغير **وصف البلاغ** بأثر رجعي.

### فهرس الفروع والأدلة على GitHub

| الطلب | الفرع | رأس الفرع عند الاستعلام | الحالة على GitHub عند الاستعلام |
|---|---|---|---|
| [#222](https://github.com/alf-2006/elahmed-retail-suite-main/pull/222) | `fix/electron-shift-drawer` | `6acc387d3650` | MERGED |
| [#227](https://github.com/alf-2006/elahmed-retail-suite-main/pull/227) | `fix/sales-multitab-merge` | `ca24fe69f28a` | MERGED |
| [#228](https://github.com/alf-2006/elahmed-retail-suite-main/pull/228) | `fix/license-clock-rollback` | `77e2c3709c4d` | MERGED |
| [#229](https://github.com/alf-2006/elahmed-retail-suite-main/pull/229) | `fix/reports-net-sales-consistency` | `f2899d5ab9c0` | OPEN |
| [#230](https://github.com/alf-2006/elahmed-retail-suite-main/pull/230) | `fix/checkout-tendered-max` | `7f8b051051f3` | MERGED |
| [#231](https://github.com/alf-2006/elahmed-retail-suite-main/pull/231) | `fix/storage-full-monitor` | `c33440d0fb6f` | MERGED |
| [#232](https://github.com/alf-2006/elahmed-retail-suite-main/pull/232) | `fix/pos-lock-grid-during-payment` | `de780549e2d0` | MERGED |
| [#233](https://github.com/alf-2006/elahmed-retail-suite-main/pull/233) | `fix/cart-scope-user` | `c9000f262823` | OPEN |
| [#234](https://github.com/alf-2006/elahmed-retail-suite-main/pull/234) | `qa-dec/F22` | `1cc6d5f4e32a` | OPEN |
| [#236](https://github.com/alf-2006/elahmed-retail-suite-main/pull/236) | `qa-dec/F13` | `c3189be042e1` | MERGED |
| [#237](https://github.com/alf-2006/elahmed-retail-suite-main/pull/237) | `qa-dec/F01` | `825e601ceb0d` | MERGED |
| [#238](https://github.com/alf-2006/elahmed-retail-suite-main/pull/238) | `qa-dec/F08` | `ea706a2f6250` | MERGED |
| [#239](https://github.com/alf-2006/elahmed-retail-suite-main/pull/239) | `qa-dec/F02` | `662de26e0f1a` | MERGED |
| [#240](https://github.com/alf-2006/elahmed-retail-suite-main/pull/240) | `qa-dec/F05` | `12de449b4bc2` | MERGED |
| [#241](https://github.com/alf-2006/elahmed-retail-suite-main/pull/241) | `qa-dec/F03` | `996c6ebd710d` | MERGED |
| [#242](https://github.com/alf-2006/elahmed-retail-suite-main/pull/242) | `qa-dec/F19` | `8d0cf5e3d0a5` | OPEN |
| [#243](https://github.com/alf-2006/elahmed-retail-suite-main/pull/243) | `qa-dec/F17` | `2c69f64869d0` | OPEN |
| [#244](https://github.com/alf-2006/elahmed-retail-suite-main/pull/244) | `qa-dec/F24` | `6e530e95a137` | OPEN |
| [#245](https://github.com/alf-2006/elahmed-retail-suite-main/pull/245) | `qa-dec/F09` | `2f55d13a3e4e` | MERGED |
| [#246](https://github.com/alf-2006/elahmed-retail-suite-main/pull/246) | `qa-dec/F30` | `41f0d37a94be` | OPEN |
| [#247](https://github.com/alf-2006/elahmed-retail-suite-main/pull/247) | `qa-dec/F20` | `daa13bf84ab0` | OPEN |
| [#248](https://github.com/alf-2006/elahmed-retail-suite-main/pull/248) | `qa-dec/F06` | `9c8ec7abef0d` | OPEN |
| [#249](https://github.com/alf-2006/elahmed-retail-suite-main/pull/249) | `qa-dec/F18` | `855962c83d98` | OPEN |
| [#250](https://github.com/alf-2006/elahmed-retail-suite-main/pull/250) | `qa-dec/F07` | `1cd8a1543c51` | OPEN |
| [#251](https://github.com/alf-2006/elahmed-retail-suite-main/pull/251) | `qa-dec/F04` | `58a4be05c7cc` | OPEN |
| [#252](https://github.com/alf-2006/elahmed-retail-suite-main/pull/252) | `qa-dec/F15` | `f58395d4ddfa` | MERGED |
| [#254](https://github.com/alf-2006/elahmed-retail-suite-main/pull/254) | `qa-dec/F27` | `145ce577ee5c` | OPEN |
| [#255](https://github.com/alf-2006/elahmed-retail-suite-main/pull/255) | `qa-dec/F10` | `9a82fa324e13` | OPEN |
| [#256](https://github.com/alf-2006/elahmed-retail-suite-main/pull/256) | `qa-dec/F14` | `8d469c68ed55` | OPEN |
| [#257](https://github.com/alf-2006/elahmed-retail-suite-main/pull/257) | `qa-dec/GUIDE` | `a2c962510eb0` | OPEN |
| [#261](https://github.com/alf-2006/elahmed-retail-suite-main/pull/261) | `qa-dec/DEMO` | `8cc9824b6dcd` | OPEN |

ملاحظة الإثبات: يورد المصدر التاريخي 62 فاتورة و9 مرتجعات و31 إقفالاً مطابقاً في الجولة الثانية (سطر 48)؛ هذه واقعة منقولة ولا تُقدَّم كإعادة تشغيل في الحساب الحالي. الخلاف بين تسمية «الحرجة الستة» وعدد الأوصاف في الأسطر 9–15 مسجل كما هو، لا يُسوّى بإسقاط حالة. فهرس حالة GitHub لقطة زمنية لا يتجدد تلقائياً.

## تصحيح حالة #256 بعد successor #285 — 2026-12-05

السجل التاريخي أعلاه يذكر #256 بحالته وقت الاستلام. الحالة الحالية على GitHub هي أن #256 القديم أُغلق كـ`superseded`، وأُعيد تأسيس الإصلاح في successor [#285](https://github.com/alf-2006/elahmed-retail-suite-main/pull/285) فوق `main` ثم دُمج squash عند `57007ee21a676394c3ca52ed718ec598a450893a` بعد نجاح CI على PR وCI على `main` run `47570723247`.

يثبت #285 إصلاح مصدر مرتجعات مشتريات الموردين مع FIFO/provenance، الذرية والـrollback، تسوية دين المورد، رد الزيادة النقدية، منع التكرار، backup/restore، ومساري Web وElectron/SQLite الاصطناعيين. فشلت Frontend في CI الأول بسبب استدعاء reconciliation قبل وجود جداول SQLite legacy؛ أُصلح ذلك بحارس schema في `electron/purchaseReturnDb.ts`، ثم نجحت حزمة CI الثانية.

تُحدّث بذلك حالة F-14/F-21 إلى: **إصلاح مصدر واختبار وقبول اصطناعي مثبت لمسار مرتجع الشراء، لا إثبات للواقعة التاريخية أو سبب أرصدة الموردين، ولا إثبات لتزامن SQLite الحقيقي على أجهزة متعددة**. لا تُربط نتيجة #285 بشق قائمة قطع غيار الصيانة أو بأي خسارة تاريخية دون دليل مستقل.


## تصحيح حالة F-20/#247 بعد successor #291 — 2026-12-06

أُغلق #247 القديم كـ`superseded` بعد إعادة تأسيسه على `main` الحالي ودمج successor [#291](https://github.com/alf-2006/elahmed-retail-suite-main/pull/291) عند `8f98a95d79dc796b2ead8bd961e594a74fad3423`. الإصلاح يثبت browser storage journal/rollback مع `CUSTOMER_DEBTS`، ويوصل Electron checkout فعليًا عبر `db-sync:checkout:status` و`db-sync:checkout:commit` داخل SQLite transaction ذرية تشمل invoice/items وFIFO والمخزون والحركات والتدقيق والخزنة وتنظيف draft، مع idempotency ومنع retry بعد الكتابة غير المؤكدة.

الدليل: targeted regression **4 suites / 26 tests**، full Vitest **236 suites / 1506 tests**، typecheck وarchitecture وdiff check وbuild:web خضراء، وPlaywright **3/3**. CI PR #291 أخضر، وCI main run `47577986555` أخضر. هذا يغلق عيب F-20 القابل لإعادة الإنتاج ضمن Web وElectron/SQLite الاصطناعي، لكنه لا يثبت Windows packaged installer أو طابعة حرارية حقيقية أو SQLite multi-device concurrency. لا يثبت أيضًا سبب أي واقعة تاريخية غير موثقة؛ الحكم التجاري العام يبقى **لا يُباع** بسبب الحرجيات والبوابات المفتوحة.

## تقييم #249/#250 مقابل main — 2026-12-06

- **#249 / F-18:** PR اختبار فقط (`SettingsPageF18.test.tsx`) بلا إصلاح مصدر أو قبول browser جديد على main الحالي؛ لم يُدمج وأُغلق كـsuperseded/non-mergeable. لا تُنسب له حالة إصلاح إنتاجي.
- **#250 / F-07:** PR اختبار E2E فقط لبيعين متتاليين على متجر اصطناعي جديد. يثبت اتساقًا محدودًا لذلك السيناريو ولا يثبت سبب فقد 15,700 التاريخي أو واقعة تكرار الفاتورة، مع فشل Vercel القديم بسبب `build-rate-limit`. لم يُدمج وأُغلق، وتبقى F-07 مفتوحة.

الحكم التجاري لا يتغير: **لا يُباع**. لا يجوز استخدام اختبارات synthetic أو CI قديم لإغلاق واقعة تاريخية بلا أثر.

## تحديث F-07 بعد قبول `600489c` — 2026-12-06

أُعيد تشغيل المسار الاصطناعي الحالي من `qa/f07-audit-20261206@600489c` على Web/Chromium: **1/1**، 13 بيعًا متتابعًا، 13 إغلاقًا وإعادة فتح، `ACC-000001..013`، وإجمالي 16,900 ج.م مع ربط كل إيداع درج وحركة مخزون بمعرّف البيع. ونجح قبول الهوية/المرتجع **2/2**، كما نجحت حزمة regression المركزة **5 suites / 18 tests**. لم يظهر عيب مصدر جديد في هذه المسارات.

محاولة قبول Electron/SQLite من `git archive HEAD` الحالي بُنيت بالطريقة القياسية ووصلت إلى تهيئة SQLite، لكنها لم تفتح نافذة التطبيق داخل harness بعد 25 ثانية حتى مع تعطيل GPU؛ لذلك لا تُحسب قبولًا ولا فشل أعمال. قبول Electron المنشور على `c633427a` يبقى دليلًا لذلك commit الأقدم فقط. لا يوجد أثر خام للواقعة التاريخية (رقم فاتورة، sale ID، مرجع حركة درج أو نسخة منقحة من الدفتر)، ولذلك لا يمكن نسبة فقد 15,700 أو تكرار الرقم إلى سبب دون تخمين. **F-07 التاريخية مفتوحة، والحكم التجاري لا يُباع.**

## تحديث F-20 بعد دمج #325 — 2026-12-06

دُمج PR #325 عند `d6546ca0026e1402a355c710d779fbbfd74bb688` بعد خضرة CI الرأس المقوى `47627788915`. اكتمل CI `main` بعد الدمج في run `47628077275` بحالة `success`، مع خضرة Frontend وBackend وSecurity؛ لم تُعتبر خطوات النشر الخارجي شرطًا لقبول المنتج، وسُجل حد Vercel/النشر كعائق خارجي غير مطلوب عند الحاجة.

بذلك تُسجل F-20 **مغلقة Web/local فقط**: إصلاح المصدر في كتابة عداد الفاتورة ضمن journal المعاملة، وقبول فشل حصة التخزين على `CheckoutSidebar` الحقيقي مع rollback وعدم الآثار الوهمية ثم نجاح إعادة المحاولة، وقبول اتساق ReportsPage وDashboard على مجموعة البيانات والفترة نفسيهما (15,800 إجمالي، 150 مرتجعات داخل الفترة، 15,650 صافي، واستبعاد 999 خارج الفترة). لا يمتد الحكم إلى Windows packaged أو Electron/SQLite المعبأ على Windows أو طابعة حرارية فعلية أو تزامن SQLite متعدد الأجهزة.

كان حد عداد الفاتورة مفتوحًا في نقطة F-20 السابقة: `persistInvoiceSequence` كان يبتلع فشل كتابة مفتاح العداد، مع فجوة تسلسل موثقة 74 ثم 75 بلا فاتورة وهمية. أُعيد اختبار هذا الحد وأُصلح المصدر في التحديث التالي، مع إبقاء حدود المستدعين خارج POS والبيئات غير المثبتة صراحة.

## تحديث حد عداد الفاتورة والإصدار — 2026-12-06

أُصلح المصدر في `src/services/saleService.ts` و`src/lib/invoiceNumbering.ts` بحيث لا يُبتلع فشل كتابة عداد الفاتورة، وتُظهر `CheckoutSidebar` سبب الفشل للمستخدم وتمنع إتمام البيع. أضيف قبول مستقل على `CheckoutSidebar` الحقيقي داخل `src/test/components/CheckoutSidebarRealStock.test.tsx`: حقن `QuotaExceededError` على `gx_invoice_counter_sales` ينتج رسالة مرئية، ولا فاتورة أو حركة أو خصم مخزون أو درج أو طباعة، ثم بعد تحرير الحصة وقراءة تخزين جديدة ينجح البيع برقم فريد `ACC-000074`. أصبحت suite القبول **5/5**.

هذه نتيجة Web/local فقط. المستدعون خارج journal البيع (المصروفات والصيانة والمشتريات) يرثون الآن الفشل الصريح ويحتاج كل منهم قبول UI مستقلًا؛ لا يُسجل إغلاقهم من هذا الاختبار. رُفعت النسخة إلى `3.1.2`، ونجح `build:web`، لكن تغليف NSIS على Linux وصل إلى `win-unpacked` ثم فشل حرفيًا بسبب `wine process failed ENOENT`؛ لا يُعد ذلك قبول Windows.

أُنشئ PR #326 عند الرأس `4662f52`، ونجح CI الرأس بالكامل، ثم دُمج عند `447a988549b222e285b15e8c207cfc6057f7b7ae`. اكتمل CI `main` بعد الدمج في run `47629500791` بحالة `success`، مع خضرة Frontend وBackend وSecurity وDeploy Production. لذلك يُسجل حد العداد **مغلقًا Web/local فقط**، بينما تبقى حدود المستدعين خارج POS وWindows/Electron packaged والطابعة وSQLite multi-device والوقائع التاريخية مفتوحة.

## تحديث F-22 بعد قبول UI المستقل — 2026-12-06

أُعيد قبول F-22 على صفحة `Installments` الحقيقية Web/local في `src/test/pages/InstallmentsF22Acceptance.test.tsx`: إنشاء عقد تحويل بمرجع مستقل، عميل `عميل F22`، مقدم 2,000 وإجمالي أجل 12,000، ثم إثبات `customerId` فعلي في العقد وCRM، وعدم إنشاء سجل `SALES` أو فاتورة بيع وهمية. كما أُعيد بناء HTML الفاتورة بعد حفظ `APP_SETTINGS` والتحقق من اسم المحل واللاحقة والعنوان واسم العميل.

النتيجة الخام: **3 ملفات / 9 اختبارات ناجحة**، منها F-22 UI **2/2**، وهوية العقد **6/6**، وهوية الفاتورة **1/1**. نجحت `typecheck` و`lint` و`check:architecture` و`git diff --check`.

القرار الدقيق: F-22 **مغلقة جزئيًا ضمن Web/local** في ربط عقد التقسيط بعميل CRM وظهور هوية المحل على قالب فاتورة محفوظة الإعدادات. صفحة المصدر تصف عقد التقسيط صراحة بأنه مستقل وغير مرتبط بفاتورة بيع؛ لذلك لا يُدعى ربط تلقائي بين العقد وفاتورة POS، ولا يُخلط المقدم مع إيراد مبيعات. لا يثبت هذا Windows packaged أو SQLite المعبأ أو طابعة حرارية فعلية أو تزامن عدة أجهزة، ولا يثبت أي واقعة تاريخية.

دُمج PR #327 عند `32829181c89989bb31707484b77840a104f326c9` بعد خضرة CI الرأس بالكامل، ثم نجح CI `main` في run `47632434539`. تشغيل Windows QA المستقل `47630070513` على `447a988` فشل في اختبار `HelpPage.test.tsx` قبل بناء NSIS، مع `1 failed | 244 passed` وغياب artifacts؛ لذلك تبقى بوابة Windows مفتوحة ولا تُنسب نتيجة فشلها إلى F-22.


## تحديث Windows QA بعد إصلاح CRLF وharness والاحتفاظ بالـartifact — 2026-12-06

فشل Windows QA الأول في run `47630070513` قبل بناء NSIS بسبب عدم العثور على heading «قائمة فحص اليوم الأول» في `HelpPage.test.tsx`. أكد فحص المصدر أن `GuideDocument` كان يستخدم `split('\\n')` مع مطابقة صارمة لأسطر Markdown؛ أُصلح المصدر في PR #329 عبر parser يطبع `\\r\\n` و`\\r` و`\\n`، وأضيف regression CRLF مستقل يثبت العنوان و21 checkbox والروابط. نجح القبول المحلي **4/4** (regression `2/2` وHelpPage `2/2`) مع typecheck/lint/architecture/diff خضراء.

بعد ذلك وصل run `47634718832` على `main@0949b461` إلى بناء unsigned NSIS وإعادة بناء `better-sqlite3`، لكنه كشف عيبًا مستقلاً في harness عند `scripts/qa/windows-smoke.cjs:41:40`: `electronApplication.evaluate: ReferenceError: require is not defined`. أُصلح في PR #330 باستخدام require من main module داخل سياق Electron evaluate مع regression Node `1/1`، ثم نجح CI `main` run `47635964683` بعد الدمج عند `fd1c55c3`.

كشفت نتيجة Windows QA الناجحة `47636274915` أن workflow كان ينشئ manifest على runner ولا يرفع artifact. أضيف رفع مضبوط في PR #331 بعد smoke/manifest، مع `if-no-files-found: error` واحتفاظ 7 أيام، ثم نجح CI `main` run `47637515846` بعد الدمج عند `03cc00df`.

أُعيد تشغيل `windows-qa-installer.yml` على `main@03cc00df646fdc24142f5f1cdfa6c487f18479e3` في run `47637758940` ونجحت كل خطوات `qa-installer`: typecheck، اختبارات Node/SQLite، build Electron، rebuild native SQLite، NSIS، تثبيت وتشغيل packaged smoke، manifest، ورفع artifact. artifact هو [windows-qa-installer-03cc00df646fdc24142f5f1cdfa6c487f18479e3](https://github.com/alf-2006/elahmed-retail-suite-main/actions/runs/47637758940/artifacts/15983230076)، معرّفه `15983230076`، حجمه `112,903,242` bytes، وصالح حتى `2026-12-13`.

الـinstaller داخل artifact اسمه `ElAhmedRetail-QA-NOT-FOR-SALE-3.1.2-rc.1-x64-Setup.exe` وحجمه `112,892,299` bytes (`107.66 MiB`). SHA256 المثبت هو `3e0168c39a504cb08e11d46497779e4de5ef972b47f9ff7fbafa25c542574eb2`؛ نزّلته محليًا عبر API، ونجح `sha256sum --check` في مطابقة `SHA256SUMS.txt`، كما طابق `qa-manifest.json` source SHA `03cc00df` وrun `47637758940`. SHA256 ZIP artifact المسجل من `upload-artifact` هو `5ca033f70ce8d31b88476afd16d0ed949e4fa12408143c2ff97ddf2cd83a9903`.

يثبت smoke أن الحزمة packaged وأن SQLite integrity وwrite/reopen عبر WAL نجحا على Windows hosted VM. لا يثبت ذلك كمبيوتر محل حقيقيًا، أو طابعة حرارية فعلية، أو تزامن SQLite متعدد الأجهزة، أو توقيعًا/إصدارًا صالحًا للبيع. لذلك تبقى هذه بوابة **مغلقة فقط ضمن QA hosted غير الموقّع**، ويبقى الحكم التجاري العام **لا يُباع**.


## تحديث F-27 بعد قبول Web/local — 2026-12-06

كان الوصف التاريخي لـF-27 «اختيار منتج بلا تمييز بصري». أعادت PR [#333](https://github.com/alf-2006/elahmed-retail-suite-main/pull/333) تنفيذ القبول على `POSProductGrid` الحقيقي. قبل الإصلاح، كان النقر على بطاقة ثانية يضيف المنتج دون نقل `selectedIndex`؛ فشل السيناريو لأن `aria-activedescendant` بقي `product-0`. أصلح المصدر النقر ليحدّث الاختيار قبل التفعيل، وأضاف اختبار القبول المستقل `src/test/components/POSProductGridSelection.test.tsx`.

النتيجة بعد الإصلاح **2/2**: اختيار افتراضي وتمييز `ring-2 ring-primary` و`aria-selected` صريح، ثم نقل الاختيار بالنقر وبـRTL `ArrowLeft` مع بقاء التمييز حصريًا. نجحت بوابات `typecheck` و`lint` و`check:architecture` و`git diff --check`. دُمجت PR #333 عند `3300561a7ae31f149ea5a8c034dca66b56c595a5` بعد خضرة CI الرأس، ثم نجح CI `main` في run [47643789487](https://github.com/alf-2006/elahmed-retail-suite-main/actions/runs/47643789487). الحالة الدقيقة: **مغلقة ضمن Web/local**؛ لا يمتد الدليل إلى Electron/SQLite المعبأ أو Windows ميدانيًا أو طابعة حرارية فعلية، ولا يغيّر الحكم التجاري العام الذي يبقى **لا يُباع**.


## تحديث F-33 بعد قبول Web/local — 2026-12-06

أضيف قبول مستقل لمصفوفة الأدوار والإجراءات المالية في `src/test/rbac/financialPermissionsAcceptance.test.tsx`: الكاشير، المحاسب، موظف المخزون، والمالك عبر المبيعات والمرتجعات والتقسيط والمصروفات والهالك والإيراد الآخر والمحافظ والموردين وإقفال الوردية وفواتير الشراء. نجحت الاختبارات الجديدة **3/3**، ومع `routeGuards.test.tsx` القائم **11/11**، بإجمالي **14/14**. دُمجت الموجة في PR #335، ونجح CI `main` run `47645164256` على `55b263c`. الحالة **مغلقة ضمن Web/local** فقط؛ لا تثبت Server RBAC أو Electron/SQLite المعبأ أو أجهزة متعددة. الحكم التجاري العام **لا يُباع**.

## تحديث F-13r1 — قبول رفض الشراء غير المرتبط على UI الحقيقي — 2026-12-06

أعاد اختبار `src/test/pages/PurchaseInvoicesUnlinkedAcceptance.test.tsx` تنفيذ المسار الحقيقي في `PurchaseInvoicesPage`: بند حر/خدمة غير مربوط بصنف مخزني، ظهور التحذير ونافذة مراجعة أثر المخزون، ثم اختيار «العودة للتعديل». النتيجة **1/1**: لا فاتورة، لا حركة أو دين مورد، ولا تغيير مخزون/تخزين عند الرفض. اختبار `PurchaseInvoicesPage.test.tsx` القائم نجح **2/2** أيضًا. الحالة الدقيقة لـF-13: **مغلقة جزئيًا**؛ حد الرفض الآمن Web/local مثبت، لكن هذا لا يغلق قبول التأكيد الصريح أو كل قراءة المقدم، ولا يثبت Electron/SQLite أو Windows. الحكم التجاري العام **لا يُباع**.


## تحديث F-14 — قبول مستدعي العدادات خارج journal البيع — 2026-12-06

أضيفت موجة مستقلة على فرع F-14 من `origin/main@ba46e607b020370ebc9f67d2e0d3ad2952f2e2e9`. حقن `QuotaExceededError` على مفتاح عداد كل نوع (`purchase`, `repair`, `expense`, `return_`) أثبت في `src/test/data/nonSaleInvoiceCounterQuota.test.ts` عدد **4/4**: فشل مرئي على مستوى المستدعي بلا سجل وهمي، ثم نجاح بعد تحرير الحصة بأرقام فريدة. قبول المرتجع يثبت صراحة بقاء حركات المخزون والخزنة صفرًا عند فشل حجز الرقم. أضيف قبول UI مستقل لصفحة المصروفات في `src/test/pages/ExpensesQuotaAcceptance.test.tsx` بعد إصلاح المصدر، ونجح **1/1**؛ اختبار العداد الأساسي نجح **5/5**.

إصلاح المصدر: إصدار `EXP-*` قبل ترحيل المصروف للخزنة، التقاط exception في `Expenses.tsx`، وحجز `RET-*` قبل الخزنة والمخزون في مساري المرتجع. الحالة **جاهزة للإغلاق Web/local وليست مغلقة رسميًا** حتى خضرة CI الرأس ثم الدمج ثم CI `main`. التشغيل الشامل بالconfig ذي المسار المطلق نجح **241 ملفًا / 1,469 اختبارًا**، وفشل **20 اختبارًا في 3 ملفات SQLite** قبل بدء الاختبار بسبب `better-sqlite3 ... invalid ELF header`: `installmentSqlite.test.ts`, `purchaseReturnSqlite.test.ts`, وحالات SQLite في `shiftDepositReconciliation.test.ts`. هذا حد بيئي native موثق، ولا يُحسب قبول Electron/SQLite. الحكم التجاري العام يبقى **لا يُباع**.


## إغلاق F-14 بعد CI `main` — 2026-12-06

اكتملت بوابة موجة F-14: PR **#338** دُمج squash عند `a2a99e68debf499cd1ff7ebb3141791fc202abc3` بعد خضرة CI الرأس، ثم نجح CI `main` في run **47649371271** (Backend Tests، Frontend typecheck/lint/tests/build، Security Audit، وDeploy Production حسب الحالة). تُسجل F-14 الآن **مغلقة ضمن Web/local فقط**: الإصلاح والقبول يغطيان عدادات المشتريات والصيانة والمصروفات والمرتجعات تحت `QuotaExceededError`، مع رسالة مرئية وعدم سجل وهمي وإعادة محاولة برقم فريد، وبحد صريح أن Electron/SQLite native وWindows packaged غير مثبتين في البيئة المحلية. الحكم التجاري العام يبقى **لا يُباع** بسبب الحرجيات التاريخية والبوابات الخارجية المفتوحة.


## تحديث F-21 — قبول UI الحقيقي لقائمة قطع الصيانة — 2026-12-06

أُعيد فصل شق قائمة قطع الصيانة عن وصف F-14 التاريخي. في `src/test/pages/RepairPartsAndMaintenanceF21Acceptance.test.tsx` نجح قبول Web/local المستقل **3/3** على `RepairPartsPage` و`Maintenance`: إنشاء/إعادة تحميل قطعة، فشل quota مرئي مع بقاء الحوار وصفر سجل وهمي، ثم إنشاء تذكرة حقيقية واختيار قطعة من المخزون وربط `part_id` و`ticket_id` وخصم الكمية. نجحت اختبارات البيانات والعقود المساندة **24/24**، مع خضرة typecheck/lint/architecture/diff check.

لم يظهر عيب مصدر قابل لإعادة الإنتاج في المسار الحالي، لذلك لا تُنسب موجة F-21 إلى إصلاح مصدر غير موجود. الحالة قبل الدمج: **قبول Web/local جاهز لبوابة PR/CI**. لا يثبت هذا Electron/SQLite native أو `retail_prod.sqlite` أو Windows packaged أو جهاز متجر حقيقي أو طابعة أو تزامن متعدد الأجهزة؛ الحكم التجاري العام **لا يُباع**.


### إغلاق F-21 ضمن Web/local — 2026-12-06

دُمج PR #340 بعد خضرة CI الرأس بالكامل، squash عند `1c034d35fb0e7d411b69dee8167e42fc7708db82`. نجح CI `main` في run `47651255516` (Security وBackend وFrontend/typecheck/lint/tests/build)، مع تخطي Deploy Staging وعدم وجود نشر فعلي مطلوب لقبول الكود. لذلك F-21 **مغلقة ضمن Web/local فقط**. لا يثبت ذلك Electron/SQLite native أو Windows packaged أو جهاز متجر/طابعة حقيقية أو تزامن أجهزة؛ الحكم التجاري العام يظل **لا يُباع**.


## Windows QA النهائي بعد main@3687383d — 2026-12-06

نجح run `47652277838` لكل مراحل Windows QA: typecheck، اختبارات Node/SQLite، Electron/native rebuild، NSIS، تثبيت وتشغيل smoke، manifest، ورفع artifact. artifact ID `15989435559` ورابطه [windows-qa-installer-3687383d7d0dc7407ab215243f513a8b59b58ff3](https://github.com/alf-2006/elahmed-retail-suite-main/actions/runs/47652277838/artifacts/15989435559). installer `ElAhmedRetail-QA-NOT-FOR-SALE-3.1.2-rc.1-x64-Setup.exe` حجمه `112,890,040` bytes، وSHA256 `c838a408285d0b74b2908b16185dc5d6479b30f1afc2a73cda9c5f3a14d3314c`، ونجح التحقق المحلي `sha256sum --check`.

يثبت smoke packaged/SQLite integrity وwrite-reopen/WAL وstartup migration وrenderer/preload IPC على Windows hosted VM فقط. الحزمة unsigned وQA-only؛ لا يثبت Windows متجر حقيقيًا أو طابعة أو تزامن أجهزة أو إصدارًا صالحًا للبيع. الحكم التجاري العام **لا يُباع**.


## المطابقة النهائية المؤرخة 2026-12-06

هذا القسم هو الحالة الحالية على `origin/main@237f4b767250789118af3ba3cd3c2b5e4bdffe88`، ولا يعدّل أي وصف تاريخي أو لقطة PR في الأقسام السابقة. الدليل المفصل والحدود التجارية موجودان في `final-audit-report-ar.md`.

| المعرف | المثبت الحالي | الناقص/الحد الخارجي المحدد | الحكم |
|---|---|---|---|
| F-01 | PR #237 وقبول إعدادات Web/local | شرح/legacy مستقل | جزئية |
| F-02 | PR #239 لترجمة الفرع | Server/WAL وتزامن فعلي | مفتوحة جزئيًا |
| F-03 | PR #241 وقبول الإيداع/الإلغاء | خزنة فعلية | مغلقة Web/local |
| F-04 | PR #251 وقبول تحديث المحفظة | native/دفتر تاريخي | جزئية |
| F-05 | PR #240/#248 وقبول عدم مضاعفة الاستيراد | أثر 280 صنفًا التاريخي | مغلقة Web/local |
| F-06 | قبول إغلاق الحوار عند النجاح وبقائه عند quota failure | دفتر إنتاج | مغلقة Web/local |
| F-07 | قبول synthetic `1/1` لـ13 بيعًا و`2/2` للهوية/المرتجع | أثر فقد 15,700 وتكرار الرقم | مفتوحة حرجة |
| F-08 | PR #238 وحد وقت الإقفال | تحديث session/native المستقل | جزئية |
| F-09 | PR #245 لجلسة التبويب | UI بيع آجل/دين/درج | مفتوحة جزئيًا |
| F-10 | قبول «متبقي للدفع» | لا حدود خارج Web/local | مغلقة Web/local |
| F-11 | PR #255 وبقاء نجاح البيع | جهاز متجر | مغلقة Web/local |
| F-12 | قبول 41 فاتورة/3 صفحات و`expectedCash=4100` داخل الوردية | خارج الوردية غير مثبت | مغلقة بحد الفترة |
| F-13 | رفض شراء حر على UI `1/1` بلا أثر | تأكيد الشراء ودين المورد وقراءة المقدم | مغلقة جزئيًا |
| F-14 | PR #338، `a2a99e68`، CI `47649371271`، quota للأنواع الأربعة | native/Windows | مغلقة Web/local |
| F-15 | PR #321 وCI `47643789487`، الفروع الثلاثة ونافذة التأكيد | خزنة فعلية | مغلقة Web/local |
| F-16 | F-16 `1/1` وbackup الجولة `38/38` | native/تزامن أجهزة | Web/local فقط |
| F-17 | synthetic time/license tests | native/Windows packaged | مفتوحة حرجة |
| F-18 | استبدال إعدادات وافتتاح مورد 1,100 | حركة تفسر الانحراف التاريخي | مغلقة جزئيًا |
| F-19 | Cairo Web/local | packaged/native/Windows ميداني | جزئية |
| F-20 | PR #325/#326: quota، net sales 15,650، counter guard | أجهزة متعددة/native | مغلقة Web/local |
| F-21 | PR #340، `1c034d35`، CI `47651255516`، UI `3/3` ومساند `24/24` | Electron/SQLite/Windows/طابعة | مغلقة Web/local |
| F-22 | UI `2/2`، contract `6/6`، invoice `1/1` | لا ربط تلقائي بعقد POS | جزئية Web/local |
| F-23 | قبول الدرج والإيداع | القراءات التاريخية الأخرى | مغلقة بحد الدليل |
| F-24 | synthetic FIFO/cost/return وclean-store | native/packaged ودفتر 50,000 | مفتوحة حرجة |
| F-25 | clean-store/KPI بعد migration | الأرصدة التاريخية المختلطة | مفتوحة جزئيًا |
| F-26 | إعدادات وقالب الفاتورة | طباعة فعلية | مغلقة Web/local |
| F-27 | PR #333 وCI `47643789487`، قبول `2/2` | packaged/طابعة | مغلقة Web/local |
| F-28 | مسح/تحذير/إلغاء ضمن المسار | دفتر متجر حقيقي | مغلقة ضمن المسار |
| F-29 | فتح الدليل الحقيقي `8/8` وPR #335 | تدريب ميداني ومثبت Windows | مفتوحة جزئيًا |
| F-30 | Web/local وWindows hosted smoke عام | multi-device/`retail_prod.sqlite` | جزئية |
| F-31 | تنظيف السلة | هوية الكاشير/طباعة ميدانية | جزئية |
| F-32 | المسار الحالي لا يثبت القراءة الأصلية كاملة | بحث اسم العميل في UI/التقارير | مفتوحة جزئيًا |
| F-33 | PR #335 ومصفوفة `14/14` | Server/Electron/multi-device RBAC | مغلقة Web/local |

### الجولة الثالثة والـpackaged — الحالة الحالية

- اختبارات backup/restore/permissions/print على `origin/main`: **38/38**، منها permissions **6/6**، و`printLayout` **4/4** على 58/80 مم. لا يوجد قبول A4 فعلي ولا طابعة حقيقية.
- ملف backup المعدل مرفوض بالبصمة، وrestore يفشل ذريًا عند quota ويعيد الحالة السابقة. هذه localStorage وليست قاعدة إنتاج SQLite.
- `volume-harness.mjs` لم ينتج أرقامًا: التشغيل المحدد فشل حرفيًا قبل إنشاء DB بسبب `better_sqlite3.node: invalid ELF header`. لا median/p95 أو حجم صالح للنشر.
- F-20 أصلح فشل quota الصامت وrollback وكتابة عداد البيع ضمن Web/local؛ لا يثبت native volume أو جهاز متجر ممتلئ.
- Windows QA النهائي run `47652277838`، artifact `15989435559`، installer `ElAhmedRetail-QA-NOT-FOR-SALE-3.1.2-rc.1-x64-Setup.exe`، `112,890,040` bytes، SHA256 `c838a408285d0b74b2908b16185dc5d6479b30f1afc2a73cda9c5f3a14d3314c`؛ يثبت hosted unsigned smoke فقط، ولا ينفذ F-07/F-17/F-24 business acceptance.
- لم تُعد Windows QA في موجة التقرير لأن التغيير توثيقي فقط ولم يغير source أو packaged tests؛ المرجع هو run أعلاه. الحكم التجاري: **لا يُباع**.


## تحديث القبولات Web/local — 2026-12-06

دُمجت موجة PR [#344](https://github.com/alf-2006/elahmed-retail-suite-main/pull/344) عند `main@e2be806b05644fafcb6c93e8126afa01b6fec84c` بعد خضرة فحوص الرأس (Frontend/Backend/Security وVercel). ثم نجح CI `main` في run [47657350666](https://github.com/alf-2006/elahmed-retail-suite-main/actions/runs/47657350666). لا توجد PRs مفتوحة بعد الدمج.

- **F-01 — مغلقة Web/local فقط:** `F01F32WebLocalAcceptance.test.tsx` يثبت شرح إعدادات الفواتير، حفظ/قراءة إعدادات invoice legacy-shaped، وترحيل aliases القديمة للمتجر (`shopName`/`legalSuffix`/`branchName`) عبر `normalizeSettings`. الحد: لا يثبت كل legacy store production.
- **F-09 — مغلقة Web/local فقط:** `CheckoutSidebarCreditF09.test.tsx` **2/2** يثبت بيعًا آجلًا حقيقيًا، دين عميل **1,500**، خفض المخزون، درجًا نقديًا بلا حركة، وإعادة قراءة الحالة، مع رفض البيع الآجل للعميل النقدي.
- **F-13 — مغلقة Web/local فقط:** `PurchaseInvoicesUnlinkedAcceptance.test.tsx` **2/2** يثبت الرفض الآمن بلا فاتورة/دين/حركة/مخزون، والتأكيد لبند حر **250** يثبت فاتورة واحدة، دين مورد **250**، حركة purchase واحدة، وصفر مخزون/دفعات/FIFO. قبول تقرير مقدم التقسيط مستقل **1/1**. التصنيف خدمة/مصروف لا صنف مخزني في القبول؛ Electron/SQLite وWindows غير مثبتين.
- **F-22 — مغلقة Web/local بتصميم مستقل مثبت:** `InstallmentsF22Acceptance.test.tsx` UI **2/2**، هوية العقد **6/6**، وهوية الفاتورة **1/1**؛ عقد التقسيط مربوط بعميل CRM ومستقل عن POS، ولا ينشئ `SALES` أو فاتورة POS، والمقدم ظاهر كمؤشر تقرير مستقل.
- **F-31 — مغلقة Web/local فقط:** إصلاح المصدر في `invoicePrinter.ts` أضاف عرض `Sale.employee` بصيغة `الكاشير: ...`، مع regression مستقل وقبول UI `F31CashierIdentityAcceptance.test.tsx`. قبل الإصلاح كان `Sale.employee` محفوظًا لكن HTML receipt لا يعرضه؛ بعد الإصلاح ظهر حرفيًا `الكاشير: كاشير F31 الحقيقي` في إيصال بيع حقيقي. لا يثبت طابعة فعلية.
- **F-32 — مغلقة Web/local فقط:** البحث بالاسم في `CustomerSelector` يعيد customer ID حقيقيًا، و`prepareSalesForExport` يحتفظ بـ`customerName`/`customerId` والمبلغ **320** في صف التقرير. الحد: لا ادعاء بأن كل واجهات التقارير تعرض بيانات العميل فعليًا.

بسبب تغيير مسار الإيصال المعبأ، أُعيد Windows QA على `main@e2be806b...`: run [47657791357](https://github.com/alf-2006/elahmed-retail-suite-main/actions/runs/47657791357)، artifact `15991850395`، installer `ElAhmedRetail-QA-NOT-FOR-SALE-3.1.2-rc.1-x64-Setup.exe` بحجم **112,889,828 bytes**، SHA256 `4e2ed8a04b78b7d7c54288129263ecb17bd6985cf198710958197e5e69722027`، وsmoke ناجح (NSIS install، packaged SQLite integrity/write-reopen، migration، renderer، preload IPC). هذا **QA غير موقّع على GitHub-hosted Windows VM فقط**؛ لا يثبت Windows متجر حقيقيًا، طابعة، توقيعًا، تزامن أجهزة متعددة، أو جاهزية للبيع.

يبقى الحكم التجاري: **لا يُباع**. تظل مفتوحة بالاسم: F-07 التاريخية بلا أثر خام لسبب فقد **15,700**/التكرار، F-17 وF-24 بحدود native/packaged الخاصة بهما، F-02 Server/WAL، F-30 متعدد الأجهزة، Windows متجر حقيقي، طابعة حقيقية، توقيع installer، تدوير `VITE_LICENSE_SECRET` خارج Git، التدريب الميداني، وأثر SQLite/الإنتاج غير المثبت.


## محاولة موجة الأدلة المتبقية — 2026-12-06

- بوابات local quality: `typecheck` و`lint` و`check:architecture` خضراء.
- Vitest بالإعداد المؤقت الصحيح داخل worktree: **246/255 ملفًا** و**1,485/1,552 اختبارًا** نجحت؛ **9 ملفات / 67 اختبارًا** فشلت قبل assertions بسبب `better_sqlite3.node: invalid ELF header`. الملفات: `installmentSqlite`, `purchaseReturnSqlite`, `shiftDepositReconciliation`, `backupRestoreAcceptance`, `cleanStoreKpi`, `damagedStockIpc`, `saleCheckout`, `saleIntegrityIpc`, `shiftSummary`. هذه ليست green ولا تُنسب إلى المنتج؛ هي حد native يمنع قبول Electron/SQLite محليًا.
- `volume-harness` على **100 منتج/500 فاتورة/3 قياسات** فشل قبل إنشاء DB بنفس الخطأ؛ لا أرقام حجم أو median/p95 منشورة.
- Backend المحلي لم يُشغّل لأن `server/node_modules` غير موجود. فحص المصدر وجد Express/Prisma/PostgreSQL كخدمة منفصلة، لكن العميل لا يفعّلها دون `VITE_API_BASE`; لذلك F-02 Server/WAL وتعدد العملاء مفتوحة.
- لم تُضف تغييرات source/workflow في هذه المحاولة، ولم تُغلق F-17/F-19/F-24/F-08/F-30 أو F-18/F-25/F-04/F-29. Windows QA run `47657791357` يظل smoke عامًا فقط، وليس business acceptance.
- الحكم التجاري ثابت: **لا يُباع**.

## تصحيح موجة native وBackend — 2026-12-06

لا تُعامل نتيجة `invalid ELF header` في المحاولة الأولى كحالة نهائية. أُعيد بناء `better-sqlite3` محليًا بنجاح عبر `npm rebuild better-sqlite3 --build-from-source`، ثم نجحت الملفات التسعة المطلوبة **9/9 و71/71 اختبارًا** باستخدام إعداد Vitest ذي المسارات المطلقة. التشغيل الكامل المصحح نجح **255/255 ملفًا و1,552/1,552 اختبارًا**. هذا يثبت قابلية native Linux/Node في هذه البيئة فقط، ولا يغلق Windows packaged أو متجرًا حقيقيًا أو تزامن أجهزة.

نجح `volume-harness` على fixture معلن **100 منتج / 500 فاتورة / 3 قياسات**: **1,250 line items**، WAL، SQLite `3.51.2`، `page_count=84`، `page_size=4096`، `buildMs=12.139`، وmedian/p95 للعمليات: exact `0.0069/0.0335ms`، prefix `0.0289/0.0396ms`، report `0.5011/0.5401ms`، integrity `0.1351/0.1372ms`. التفسير محدود بـSQL على Linux ولا يشمل React/IPC/network.

بعد `npm ci` داخل `server` نجح `typecheck:server` و`server build` واختبارات Backend **26/26**. لم تُشغّل PostgreSQL/Redis multi-client acceptance لغياب قاعدة اختبار موصولة، كما أن `src/lib/repoAbstraction.ts:40` يتطلب `VITE_API_BASE` قبل تفعيل API. F-02 Server/WAL وتزامن العميل المنشور يظلان مفتوحين.

PR #346 التوثيقي دُمج، ورأس `main` هو `09c1cd51e779d0df13424d1285a209bb45120b88`، وCI main run `47664242915` أخضر. لا source/workflow تغيّر في PR، لذلك لا Windows QA إضافي لهذه الوثائق؛ الحكم **لا يُباع** باقٍ، وتبقى F-07 التاريخية، F-17/F-19/F-24/F-30 packaged/Windows، F-02 Server/WAL، والطابعة/التوقيع/التدريب/الأجهزة الخارجية مفتوحة بأسمائها.

## موجة Electron/SQLite والقبولات الموسعة — 2026-12-06

- ABI: `@electron/rebuild` لـElectron `33.4.11` نجح (`Rebuild Complete`)، ثم شُغّل backup harness عبر Electron الحقيقي `modules=130` ونجحت **6/6** حالات healthy/corrupt/truncated/partial/mid-restore rollback/retry على **51 جدولًا**. SHA الحالة الصحية `dce370fecd9f4d85f2ff33329cb52a788583ab46f8acdf6c7e3541d8893b2b02`، وSHA قبل/بعد rollback `a66265591d0261fa6dfd6d3e13f01cf5548b0ed41870ccdd9e22890b5c08b5a0`. بعد ذلك أُعيد Node ABI بنجاح قبل اختبارات Node.
- Volume الموسع المؤقت: **100 منتج / 500 فاتورة / 500 سطر / 3 قياسات**، WAL، SQLite `3.51.2`، 21 صفحة × 4096؛ sale commit median/p95=`0.0586/0.3027ms`، backup=`1.3776/2.4268ms`، restore+integrity=`1.0991/1.5803ms`. هذه SQLite-only وليست أداء التطبيق أو Windows.
- التزامن native المؤقت: حالتا 2 وحدات أعطتا commitين وفاتورتين وكمية `0`، وآخر وحدة أعطت commitًا واحدًا ورفضًا واحدًا، مع `integrity_check=ok` في الحالتين. ليس اختبار عمليتي Electron مستقلتين/أجهزة متعددة، فلا يغلق F-30 packaged.
- targeted evidence بعد إعادة ABI: F-17/F-19 **85/85**، F-24/F-08/F-04 **47/47**، F-18/F-25/F-29/F-30 الحالية **38/38**، A4/58/80 digital **45/45**. هذه تثبت المنطق/الصفحة/CSS والـnative المحلي حيث ذُكر، ولا تثبت packaged business flow أو طابعة/PDF حقيقية.
- الباقي غير المنفذ: PostgreSQL/Prisma multi-client مع `VITE_API_BASE`، full first-day F-29، دفتر F-18/انحراف `1,100`، وF-25 demo مقابل الحقيقي على تقارير كاملة. تبقى هذه البنود مفتوحة صراحة، والحكم **لا يُباع**.


### ملحق أدلة 2026-12-06 — PR #363 وWindows QA run 47694763705

- دُمج PR #363 من `482c46b` إلى `main@cbbf31d`; رأس CI `47694156672` أخضر، ثم CI main `47694454720` أخضر.
- Windows QA `47694763705` على SHA نفسه فشل في smoke المعبأ. artifact التشخيص: `windows-qa-startup-diagnostics-cbbf31ddc3471fbb2c1efa64a3432bdb20ba83d1/windows-startup.log`.
- الدليل المثبت يفصل الطبقات: handler كتب ورأى `products:add changes:1` و`product_batches:add changes:1` مع صفوف كاملة؛ القراءة المستقلة readonly لم تصل إلى assertion الدفعة لأن `sendSync` التالية انتهت بـ`page.evaluate: Target page, context or browser has been closed`.
- لا يحتوي startup log على `Fatal startup error` أو `Uncaught exception` أو native crash. لذلك لا يُسجل هذا كفشل SQL مثبت ولا كـroot cause، ولا يُعد retry قبولًا. F-19/F-24/F-30 وبوابة Electron/SQLite packaged تبقى مفتوحة.
- الحد: hosted Windows unsigned QA فقط؛ لا متجر حقيقي، ولا توقيع، ولا طابعة، ولا multi-device. الحكم: **لا يُباع**.


### ملحق أدلة Windows QA #22 — run 47701272422

- الرأس: `main@3e0877d`; CI main: `47700309348` Success. Windows QA: `47701272422` Failure في smoke، ولا يوجد installer SHA لأن manifest/رفع المثبت تخطيا بعد الفشل.
- artifact الوحيد: `windows-qa-startup-diagnostics-3e0877dda3d9d9e34a7d72142eb5c68e2d30dd0d`، ID `16009208517`، GitHub archive `1,181 bytes`. ZIP المحلي SHA256 `bb4c55cd080a5a7b07101d0bd231132508acbe3e5222b85608190e0c7e52d03c` — ليس installer hash.
- `windows-read-retry.log` سجل 5 محاولات: product `row` في 1، batch `null` ثم `row` في 2، damage product `null` ثم `row` في 2. SHA256 الملف `4f799ffe99b2ba5358f04d8f9b14ecfbc0959bed47b4d3589a696af5ce8f1098`.
- بعد القراءات الناجحة نسبيًا خرج Electron `code=0 signal=null` وفشل التقييم النهائي بـ`TypeError: The "path" argument must be of type string. Received undefined` عند السطر 298. لا fatal/native crash مثبت. لذلك لا packaged acceptance ولا إغلاق F-19/F-24/F-30.

## ملحق Windows QA #25–#29 — 2026-12-07

المرجع الحالي `main@9aa59b704df9e08da68ff2b59915740fb0d2e2e7`، CI main `47718687234` أخضر. PR #370 (`244f4dc6`) أصلح تمرير مسار better-sqlite3 إلى `dbState`، #371 (`a2b224e7`) أضاف breadcrumbs، و#372 (`9aa59b70`) سجّل خطأ commit التلف وفرض `{ok:true,item}`. كل فحوص الرؤوس خضراء في runs `47714788300`, `47716607092`, `47718385842`.

- **QA #25 — run `47713722061`:** smoke failure عند `page.evaluate: Target page, context or browser has been closed` بعد 5 محاولات القراءة (1/1، 2/2، 2/2). artifact ID `16014412575`، 1,220 bytes. لا installer SHA؛ manifest skipped. hashes diagnostics: startup `aa5e33ad3cd8dc1e3e1335d4f6bcb84c3f63200da029f25b7544b2aaa52486b8`، retry `437364bc7ecf24a9341ca489b782a2d7dcd6a497254e261042a6f09c87f59e6c`.
- **QA #26 — run `47715560153`:** نفس stack عند `windows-smoke.cjs:304` قبل `qa-damage-batch`. artifact `16016001049`، 1,183 bytes. لا installer SHA. startup `bdd5c35c10e905b9985937aec18dd23b23b3c7e5264d656d08b700ff8018e94e`، retry `eee931126740537cf57d97564637e9d0902da8ad0eeddf126b8d172c4761f574`.
- **QA #27 — run `47717326632`:** breadcrumbs أثبتت `qa-damage-batch` `changes:1` وElectron exit `code=0`; الفشل assertion النهائي: damage product quantity actual `2`, expected `0` عند line 341. artifact `16016625963`، 1,266 bytes. startup `5c8df9857fd3bc8938296eef586b7720032ef76b6603cdb5b438f10f30e3a831`، retry `c82c23dcb2cb8e84494266805a2f899acda72a704131f20e8f1953ee3419c968`. لا installer SHA.
- **QA #28 — run `47719068674`:** عاد إغلاق page/context عند `windows-smoke.cjs:309:19` قبل handler الدفعة، بلا lifecycle/error. artifact `16017160953`، 1,210 bytes؛ startup `96260e63937ceb14e386225966debb206d041362b3d1cc9161db8716af8a891a`، retry `8f73df10ffc157eb44b30eb11631630e99b5051532fe4ac11ff3cc7cbf60fbea`. لا installer SHA.
- **QA #29 — run `47719668541`:** تكرر نفس failure عند line 309 قبل handler. artifact `16016952652`، 1,208 bytes؛ startup `488ab96d9e13977dde5fec6db09dc2aea0f7514c94f12e1319a2938d45e87d4a`، retry `211cc0cce8b1d6f4c5549c5b2098fa7df10c47b795322d162038d631aa9c3f65`. لا installer SHA.

كل hashes أعلاه hashes لملفات diagnostics، وليست hashes للمثبت. النتيجة الحاكمة: بوابة packaged smoke **مفتوحة**؛ #27 كشف فشل أعمال مستقلًا في خصم التلف، و#28/#29 يثبتان إغلاقًا متقلبًا غير قابل حتى الآن للإسناد إلى source أو تسميته native crash. لا تُغلق F-17/F-19/F-24/F-30، ولا F-07 التاريخية، ولا يُعلن installer acceptance. الحكم: **لا يُباع**.


## Finding F-PACKAGED-IPC-2026-12-07 — harness Promise غير منتظر ثم إصلاحه

- **الدليل الفاشل:** Windows QA run `47731274624` على `main@71662b6b7c5ccc62cb2e2949160e938e4e242482`؛ smoke فشل، و`windows-read-retry.log` سجل `batch-handler-complete` و`handler-complete` كـ`responseType:"object"`, `responseKeys:[]`, `response:{}`، مع قراءة مستقلة تصل إلى الصف في المحاولة الثانية. لم يوجد installer SHA لأن manifest تخطى.
- **root cause المثبت:** `scripts/qa/windows-smoke.cjs` كان يعرف `sendSync` كإرجاع مباشر لـ`window.evaluate(...)`. Playwright `window.evaluate` يعيد Promise؛ الاستدعاءات لم تكن await، فتم تسجيل Promise ككائن فارغ وحدث سباق مع commit. هذا عيب harness، وليس دليلًا على فشل IPC أو SQLite أو native crash.
- **الإصلاح:** PR #380، commit `b235630`، جعل `sendSync` async وانتظر `window.evaluate`، وانتظر كل الاستدعاءات السبعة، وأضاف regression يثبت الرد المحلول. دُمج إلى `main@f951fc3efea20808a10f91778568ac4e4cbe22f6` بعد CI main `47733573080` الأخضر.
- **إعادة التنفيذ الحرفية:** Windows QA run `47733936932` نجح بالكامل. كل readonly reads في `windows-read-retry.log` نجحت attempt 1؛ batch response حمل المفاتيح الكاملة، damage response حمل `ok,item`، وElectron خرج `code=0`.
- **installer provenance:** `ElAhmedRetail-QA-NOT-FOR-SALE-3.1.2-rc.1-x64-Setup.exe`, `112891948` bytes، installer SHA256 `54a770f6acf07991d1845bd734381b5122cb78689e5f72bcef382461c059025d`. artifact installer ID `16022928446`, archive size `112904095` bytes، archive digest `9c6962a068a3eed1535d6569852d8322ffc0a8e5fe0009d024f51e9220d59102` (ليس installer SHA). تنزيل zip محليًا تعثر بـ`unexpected EOF`، لذلك لم تُدّعَ إعادة hash محلية.
- **الحالة:** بوابة smoke/business hosted/unsigned مثبتة لهذا السيناريو فقط. الحكم التجاري العام **لا يُباع**؛ F-07 التاريخية، F-17/F-19/F-24/F-30 ضمن حدودها الخارجية/التجارية، التوقيع، Windows متجر حقيقي، الطابعة، multi-device، وVITE_LICENSE_SECRET خارج Git تبقى مفتوحة حسب السجل.


## Finding F-CRITICAL-WAVE-2026-12-07 — حدود QA #34 وإعادة التنفيذ المحلي

أعيد فحص artifact diagnostics لـQA #34 run `47733936932` على `main@f951fc3`. `windows-read-retry.log` يثبت attempt 1 لكل قراءة، رد batch كامل المفاتيح، رد damage بمفاتيح `ok,item`، وElectron exit `code=0`. كما أن `windows-smoke.cjs` يثبت داخل العملية المعبأة بيعين `QA-WIN-0001/0002`، retry idempotent، خصم الكمية إلى صفر، خسارة تالف `200`، و`integrity_check=ok`. هذا دليل packaged قابل للمراجعة لجزء F-30/F-24 فقط.

حد F-30 الحاسم: السيناريو عملية Electron واحدة على Windows hosted، وليس عمليتي OS أو جهازين مستقلين، ولا يثبت WAL/locking وتزامن `retail_prod.sqlite` متعدد الأجهزة. حد F-24 الحاسم: المسار المعبأ synthetic ولا يعيد دفتر الواقعة التاريخية أو سبب التكلفة الصفرية وخسارة `50,000`. لذلك لا يغلق أي منهما كحرجية تجارية كاملة.

الـregression المحلي بعد إعداد Vitest مؤقت ذي مسارات مطلقة نجح **15 suite / 119 اختبارًا**، وشمل multitab/transaction، FIFO والتالف، tender، license fail-closed/expiry، وF-07 bounded persistence. التشغيل المعتاد فشل أولًا قبل assertions لأن `setup.ts` حُسب من worktree الأب، ثم عُزل ذلك دون تغيير source أو assertions؛ النتيجة المحلية تبقى Web/Node/local فقط.

F-17: pass محلي لفشل الترخيص الآمن وفحص expiry، بلا إعادة تنفيذ Windows packaged لتلاعب الساعة مع ترخيص إنتاجي. F-19: pass محلي لرفض tender الخيالي بلا آثار، بلا قبول packaged للواقعة التاريخية. F-07: لا raw trace تاريخي يربط sale ID/رقم الفاتورة/حركة الدرج/حالة الدفتر قبل وبعد؛ الاختبارات الاصطناعية لا تثبت سبب فقد `15,700` أو التكرار.

إعادة تنزيل artifact installer #34 فشلت مرتين بـ`unexpected EOF`، والملف المحلي السابق غير صالح ZIP. لذلك لا يوجد re-hash محلي جديد للinstaller. SHA المثبتة المعتمدة من manifest/workflow تبقى `54a770f6acf07991d1845bd734381b5122cb78689e5f72bcef382461c059025d`، وhash `9c6962...d59102` يخص archive artifact وليس installer. الحالة: F-07/F-17 مفتوحتان، F-19 مفتوحة، F-24/F-30 جزئيتان فقط؛ الحكم **لا يُباع**.


## Finding F-QA-NUMBERING-2026-12-07 — تصحيح #34/#35 ونتيجة #36

التسمية السابقة في بعض الملحقات كانت غير دقيقة. السجل الرسمي هو: Windows QA **#34 / run `47731274624` = FAILURE** على `main@71662b6`؛ Windows QA **#35 / run `47733936932` = SUCCESS** على `main@f951fc3`. التشغيل الجديد Windows QA **#36 / run `47741121451` = SUCCESS** على `main@9dc428e` بعد دمج PR #382 التوثيقي.

QA #36 أثبت نجاح build/native rebuild/NSIS/packaged smoke/manifest/upload. installer artifact ID `16026341620`، archive size `112905777` bytes، archive digest `sha256:c8f07a43339e956a3c34d397f4279aa336207d62edc90fff25e70fc4b50a0eda`. Manifest سجل installer `ElAhmedRetail-QA-NOT-FOR-SALE-3.1.2-rc.1-x64-Setup.exe` بحجم `112893763` bytes وinstaller SHA256 `e1870caa47a19d9e2d0764bd8088c3ec44f93f268599075f81045f022c60ee20`. diagnostics artifact ID `16025708226`، حجمه `1847` bytes، digest `sha256:bd8923631dea7a3c60e8fe555a4f83cbec4933bad69d0be63a5adbff0d153716`.

Raw trace #36: product/batch/damage reads attempt 1، batch response full keys، damage response `ok,item`، وElectron `code=0`. لكن harness ما زال يثبت عملية Electron واحدة ومسار synthetic فقط: لا F-30 multi-device/OS concurrency، لا F-24 historical ledger، لا F-17 clock mutation داخل packaged license gate، لا F-19 packaged tender/cancel/return scenario كامل، ولا F-07 historical raw trace. لذلك F-30/F-24 جزئيتان فقط وF-17/F-19/F-07 مفتوحة.

إعادة تنزيل artifact #35 (`16022928446`) عبر `gh run download` وREST API فشلت بـ`unexpected EOF`. الملف REST الجزئي `46514176` bytes وفشل `unzip -t` بغياب central directory. لا يوجد re-hash محلي صالح لـ#35؛ تبقى SHA `54a770f6acf07991d1845bd734381b5122cb78689e5f72bcef382461c059025d` قيمة manifest/workflow فقط. `9c6962...d59102` archive hash وليس installer hash.

CI main بعد PR #382 run `47740248768` ناجح في وظائف الكود، مع Vercel failure خارجي `Deployment rate limited — retry in 24 hours`؛ لا يُعامل كفشل source. الحكم **لا يُباع**.


## Finding F-REHASH-2026-12-07 — QA #36 installer re-hash محلي ناجح

تم تنزيل artifact ID `16026341620` الخاص بـWindows QA #36 / run `47741121451` عبر REST API بنجاح. حجم ZIP هو `112905777` bytes، وSHA256 للأرشيف هو `c8f07a43339e956a3c34d397f4279aa336207d62edc90fff25e70fc4b50a0eda`. فحص `unzip -t` مر بلا أخطاء وأثبت سلامة central directory. بعد الاستخراج: المثبت `ElAhmedRetail-QA-NOT-FOR-SALE-3.1.2-rc.1-x64-Setup.exe` حجمه `112893763` bytes، وSHA256 المحلي `e1870caa47a19d9e2d0764bd8088c3ec44f93f268599075f81045f022c60ee20`. أمر `sha256sum --check SHA256SUMS.txt` أعاد `OK`، والقيمة تطابق `qa-manifest.json` تمامًا.

هذه مطابقة installer لـQA #36 فقط، وليست استرجاعًا لـQA #35؛ تنزيل artifact #35 ما زال ينتهي بـ`unexpected EOF` ولا توجد إعادة hash محلية سليمة له. كما أن QA #36 hosted/unsigned smoke محدود بعملية Electron واحدة؛ `requestSingleInstanceLock()` في `electron/main.ts` يمنع عمدًا تشغيل عمليتين محليتين فوق SQLite، ولم يُضف bypass إنتاجي. لذلك لا يغلق هذا finding أي F-item تجاري ولا يثبت F-30 متعدد الأجهزة. الحكم: **لا يُباع**.


## Finding F-19-QA25-2026-12-07 — assertion harness غير صحيحة ثم تصحيح UI

Windows QA #25 (`run 47753587198`) على `main@4b7157484ce6dd619cbbb465cc760c11f4018908` نجح smoke العام ثم فشل harness الحرج بعد 9m42s بخروج 1 عند `scripts/qa/windows-critical.cjs:157:10` بالنص الحرفي: `AssertionError [ERR_ASSERTION]: F-19 imaginary tender was not rejected: {"ok":true,"saleId":"qa-critical-f19-invalid","alreadyCommitted":false}`. diagnostics artifact `16030948914`، ZIP صالح، `2218` bytes.

التصنيف: خطأ في طبقة الاختبار/حدود العقد، وليس native crash ولا إثبات عيب source. `db-sync:checkout:commit` persistence contract ولا ينفذ `tenderedAmountError` في `src/services/saleService.ts` و`src/components/pos/PaymentStep.tsx`. لا تُفسر نتيجة IPC المباشر كقبول UI ولا تُضعف assertion.

التصحيح الجاري على `fix/qa-critical-f19-ui` يستخدم Electron packaged renderer الحقيقي: POS search، `المبلغ المدفوع من العميل`، إثبات alert وتعطيل `تأكيد الدفع وإتمام البيع` عند `999999999`، عدم وجود sale، ثم البيع الصحيح من UI وربط الإلغاء والمرتجع بالسجل الفعلي. regression الساكن **4/4** وESLint أخضران محليًا. لا يوجد merge أو Windows rerun بعد؛ F-19 مفتوحة، F-07/F-17/F-24 مفتوحة وF-30 جزئية، والحكم **لا يُباع**.


## Finding F-19-QA26-2026-12-07 — route البداية منع الوصول إلى PaymentStep

Windows QA #26 / run `47756210728` على `main@e7d5475e65b4bbed87a26168fcab936fba4804ef`: smoke المعبأ نجح، ثم فشل critical harness عند `f19TenderVoidReturn` لأن `getByLabel('بحث عن منتج — F1 للتركيز — Enter للإضافة')` انتهى بمهلة 30 ثانية. النص الحرفي: `locator.fill: Timeout 30000ms exceeded.` لا installer SHA لأن قياس المثبت بعد critical تخطى.

التصنيف: harness route assumption، لا native crash ولا عيب tender. diagnostics artifact ID `16033255956`، حجمه `2223` bytes، ZIP صالح، archive digest `sha256:26f4b845b187267de83bdb4d06de01279230d55fb6695008981b53a65a9bbaa0`. raw trace: `critical-business:page-close` ثم process exit `code=0`؛ startup lifecycle كامل بلا Fatal/Uncaught؛ read-retry قرأ product/batch/damage attempt 1، وأثبت batch response كاملًا وdamage `{ok,item}`.

إصلاح `fix/qa-critical-f19-pos-navigation` ينقر رابط `نقطة البيع` داخل renderer قبل PaymentStep وينتظر selector؛ regression المحلي **4/4** وESLint أخضران. لا يُعد هذا قبولًا packaged لـF-19؛ F-19 مفتوحة حتى CI وWindows rerun يثبت tender/valid sale/void/return. الحكم **لا يُباع**.


## Finding F-19-QA27-2026-12-07 — packaged session بدأ دون owner authentication

Windows QA run `47759154529` على `main@74ac9634deab0b64275d1705d2cc477767885c66`: smoke نجح، ثم فشل critical عند `windows-critical.cjs:161:16` بمهلة selector PaymentStep. raw trace أثبت page-close وElectron exit `code=0`، مع startup/IPC traces سليمة؛ لا native crash ولا tender assertion. Diagnostics artifact `16034485322` بحجم `2227` bytes، ولا installer SHA لأن hash steps skipped بعد فشل critical.

السبب المؤكد: التطبيق المعبأ بدأ على owner setup/login، فلا يوجد رابط POS قبل المصادقة. الإصلاح `fix/qa-critical-f19-auth-pos` يستخدم owner setup/login production UI ثم رابط POS؛ regression **4/4** وESLint أخضران. لا قبول packaged لـF-19 بعد؛ F-19 مفتوحة والحكم **لا يُباع**.


## Finding F-19-QA28-2026-12-07 — product source خارج تبويب POS الافتراضي

QA run `47761982299` على `main@7b8f1482`: smoke والمصادقة والوصول إلى POS نجحت. فشل critical عند click زر `إتمام البيع` لأنه كان disabled وaria-label `إتمام البيع — ٠ جنيه`، بالنص `locator.click: Timeout 30000ms exceeded` عند `windows-critical.cjs:178:24`. لا crash ولا tender rejection؛ السلة بقيت فارغة لأن POS يبدأ تبويب `mobiles` والمنتج seeded بـ`source=computer`.

Diagnostics artifact `16034154920`، `2298` bytes، ZIP سليم، archive digest `sha256:02cd7bd6f10f133a3de5171048e893caa60afb196d63d8e02bb35e7ca1eed9b6`. لا installer SHA بسبب تخطي القياس بعد critical. الإصلاح يختار tab `كمبيوترات` عبر UI قبل البحث، regression **4/4** وESLint أخضران؛ F-19 ما تزال مفتوحة والحكم **لا يُباع**.


## Finding F-19-QA39-2026-12-07 — packaged UI sale نجح لكن harness توقع cashAmount خاطئًا

Windows QA run `47766172434` على `main@9a7913dd3fde20d9148e863945447e7a9c7b563c` بعد CI الرئيسي `47765700134`: build/native rebuild/NSIS وSmoke نجحت، ثم فشل `Run literal packaged critical harnesses` عند `scripts/qa/windows-critical.cjs:196:10` بعد `10m30s`.

النص الحرفي: `AssertionError [ERR_ASSERTION]: Expected values to be strictly deep-equal` مع `actual cashAmount: null` و`expected cashAmount: 100`، والبيع `ACC-000001`، `paymentMethod: cash`, `total: 100`. التصنيف: **harness assertion defect**؛ لا native crash ولا عيب source. عقد التطبيق يحفظ `cashAmount=NULL` للبيع النقدي، بينما `saleCheckout` ينشئ حركة `safe_transactions` بمبلغ `sale.total`; قيمة `cashAmount` مخصصة لتقسيم split.

تم تعديل harness ليقبل `cashAmount: null` ويثبت بدلًا منه صف الصندوق الوحيد `{ relatedId: sale.id, amount: 100 }`. أضيف regression ساكن؛ النتيجة المحلية ESLint و`git diff --check` و`node --test scripts/qa/windows-critical.test.cjs` = **5/5**. diagnostics artifact ID `16036268364`، الاسم `windows-qa-startup-diagnostics-9a7913dd3fde20d9148e863945447e7a9c7b563c`، الحجم `2224` bytes. لا installer SHA لأن خطوات القياس/الرفع تخطت بعد فشل critical. F-19 تبقى مفتوحة حتى PR/CI/main وWindows rerun يثبت إكمال tender/valid sale/void/return؛ الحكم **لا يُباع**.


## Finding F-30-QA40-2026-12-07 — harness علق في فتح separate-store حتى حد 45 دقيقة

Windows QA run `47768860977` على `main@d994a771fcc7efa3c5d1c066d8d95d13aaad692e` بعد CI الرئيسي `47768371013`: البناء وNSIS وSmoke نجحت، ثم بقي critical harness قيد التنفيذ 45 دقيقة وألغاه GitHub بالرسالة الحرفية `The job has exceeded the maximum execution time of 45m0s` و`The operation was canceled`.

Diagnostics artifact ID `16040600316`، الاسم `windows-qa-startup-diagnostics-d994a771fcc7efa3c5d1c066d8d95d13aaad692e`، الحجم `2193` bytes، archive digest `c4d38643f5826dd186f9ec3de5576818a9e79dfbdc27ecdb558d301837884e15`. الـraw trace سجل `F30-same-userData-second-launch` بنتيجة status 0 بلا error، ثم لم يسجل فتح `separate-store` أو إكماله. lifecycle عند الإلغاء: page-close ثم process-exit code 0؛ لا native crash أو startup fatal.

التصنيف: **harness timeout/diagnostic gap**، وليس فشل أعمال مثبتًا. لا installer SHA لأن خطوات provenance تخطت. أضيف إصلاح bounded: `withTimeout('F30-separate-store-open', ..., 120000, ...)`، breadcrumbs، وfinally لإغلاق الجلسات. regression المحلي ESLint/diff check وcritical tests = **5/5**. لا يُغلق F-30 ولا F-24/F-19/F-17/F-07؛ يلزم merge وCI/main وQA جديد. الحكم **لا يُباع**.


## Finding F-30-QA41-2026-12-07 — bounded F-30 نجح جزئيًا لكن critical phase التالية علقت

QA run `47776456586` على `main@6699dca8e6be2d8a7c9aad761f0c65b26e74beb3` بعد CI `47775847593`: Smoke نجح، وraw trace سجل `F30-separate-store-open-complete` ثم إغلاق الجلستين بـ`process-exit code=0`. هذا يثبت أن PR #391 عالج نقطة فتح separate-store السابقة.

بقي harness عالقًا حتى 45 دقيقة وانتهى `cancelled`؛ لم يسجل trace مرحلة F24/F19/F17/F07، وسجل فقط `critical-business:page-close` و`process-exit code=0` عند الإلغاء. لا native crash، ولا assertion أعمال، ولا installer SHA لأن provenance تخطت. diagnostics artifact مرتبط بـrun `47776456586` واسم SHA `6699dca8e6be2d8a7c9aad761f0c65b26e74beb3`.

التصنيف: **موضع تعليق harness غير محدد بعد، وليس عيب أعمال مثبتًا**. أضيف إصلاح phase breadcrumbs وحدود 120 ثانية لكل phase؛ regression المحلي 5/5. لا تُغلق F-30 أو F-24 أو F-19 أو F-17 أو F-07؛ الحكم **لا يُباع**.


## Finding F-19-QA42-2026-12-07 — F19-phase timeout بعد إكمال F-30 وF-24

QA run `47784893262` على `main@b49c42066dc2ddf48b2256353d86a8391031c48d` بعد CI `47784305212`: Smoke نجح، وphase trace أثبت `F30-phase:complete` و`critical-business-open:complete` و`F24-phase:complete`. بدأ `F19-phase` ثم انتهى حرفيًا بـ`Error: F19-phase timed out after 120000ms` عند `windows-critical.cjs:22:14`.

Diagnostics artifact ID `16045415722`، الاسم `windows-qa-startup-diagnostics-b49c42066dc2ddf48b2256353d86a8391031c48d`، الحجم `2488` bytes، ويحتوي trace `1629` bytes؛ لا `windows-critical.json` ولا installer SHA بسبب تخطي provenance. لا crash ولا assertion أعمال مثبت. التصنيف: harness substep غير محدد، لا إغلاق F-19.

أضيف `runStep` بحد 30 ثانية وbreadcrumbs لـseed product/batch وreload وDOM/root قبل مواصلة السيناريو. regression المحلي 5/5. F-19/F-07/F-17 مفتوحة، F-30/F-24 جزئيتان فقط، والحكم **لا يُباع**.


## Finding F-19-QA51-2026-12-07 — packaged F-30/F-24 وPaymentStep نجحت، وvoid IPC لم يصل إلى handler

Windows QA #51 / run `47812889451` على `main@5307424568dd10c578a8d967370fdc524d7fec3b`: نجح smoke المعبأ، ثم فشل critical فقط في `F19-void-ipc` بالنص الحرفي `Error: F19-void-ipc timed out after 30000ms` عند `scripts/qa/windows-critical.cjs:22:14`. ظهر في raw trace `F30-separate-store-open-complete` و`F30-phase:complete` ثم `F24-phase:complete`. كما اكتملت مصادقة owner، الوصول إلى POS، اختيار تبويب `كمبيوترات`، رفض tender الخيالي، البيع النقدي الصحيح، وقراءة البيع الصحيحة.

الحد الحرفي للفشل: `F19-void-ipc:begin` عند `11:48:52.762Z` ثم `F19-void-ipc:timeout` عند `11:49:22.763Z`؛ لم يظهر في `windows-startup.log` أو `windows-read-retry.log` أي `db-sync:sales:upsert begin/before-read/after-read/complete` أو `logIpcError`. ظهر فقط lifecycle إغلاق الصفحة ثم Electron `process-exit code=0`. لذلك التصنيف المسموح هو harness/renderer IPC-dispatch timeout غير مثبت كعيب منطق أعمال، وليس native crash، وليس دليلًا على نجاح void أو return. لا يوجد `windows-critical.json` ولا installer SHA لأن خطوات قياس/رفع provenance تخطت بعد فشل critical.

Artifacts diagnostics: `windows-qa-startup-diagnostics-5307424568dd10c578a8d967370fdc524d7fec3b`; الملفات: `windows-critical-trace.log` 6106 bytes، `windows-read-retry.log` 2329 bytes، `windows-startup.log` 3743 bytes. SHA256 المحلي للملفات على الترتيب: `acb6bc9c7849471fd76562249dfe3a85de035ad21d43c5da4777d7842f26561a`، `cc9f00201dd5922965d89e32d2c7d5cd25e7187b776aba2c01318ae6d8fb679d`، `187d4b5f9e077bb93ccffb4c43de071c7f406f79dd9c452926095e438657ed36`. هذه hashes لملفات diagnostics وليست installer hashes.

أضيف إصلاح harness مميز على `fix/qa-critical-f19-renderer-reset`: إعادة تحميل renderer المعبأ بعد valid sale، انتظار `readyState` و`#root`، ثم preflight `ping` قبل `db-sync:sales:upsert`، مع بقاء void/return assertions وقناة IPC كما هي. regression الصحيح `node --test scripts/qa/windows-critical.test.cjs` = **6/6**، و`npm run typecheck` أخضر. إعادة packaged جديدة مطلوبة بعد PR/head CI/merge/main CI؛ F-19 مفتوحة، وF-30/F-24 جزئيتان، وF-17/F-07 مفتوحتان، والحكم **لا يُباع**.


## Finding F-30-QA52-2026-12-07 — separate-store تجاوز readyState لكن banner harness أوقف الفتح

Windows QA بعد PR #399: run `47815652719` على `main@b5b801ff5db9cac35ded3590f3e1a0fa4d710a1c`. نجح smoke المعبأ، وفشل critical قبل `F30-separate-store-open-complete`. النص الحرفي:

```text
locator.innerText: Timeout 30000ms exceeded.
waiting for locator('#qa-build-warning')
at openSession (.../scripts/qa/windows-critical.cjs:106:58)
```

الـraw trace سجل `F30-phase:begin` وsame-userData second launch `status:0`، ثم إغلاق separate-store وprimary بـ`process-exit code=0`، ثم `F30-phase:error`. startup/read-retry أثبتا Electron ready، database/migrations/IPC registration وdid-finish-load، مع قراءات smoke-side attempt 1؛ لا native crash ولا business assertion ولا وصول إلى F-24/F-19. هذا فشل harness في افتراض banner تحذير build في كل جلسة، وليس إثباتًا أن separate-store أو SQLite رفضا المسار. لا installer SHA لأن provenance تخطت.

Artifact diagnostics: `windows-qa-startup-diagnostics-b5b801ff5db9cac35ded3590f3e1a0fa4d710a1c`; critical trace `1508` bytes، read-retry `2326` bytes، startup `3741` bytes. SHA256 المحلي: `432ddf49698e1ad81ede82d6bd328c9f3d20195f00524c99905363366a038083`، `54dd1b4de8627af8bbbbb62c934f5d45d486e8c358a0a0174f024611581f481a`، `b4bacae496e40da2cdc663e459b5146cef830552b53edef34a3902cfb3179bba`. هذه hashes diagnostics وليست installer SHA.

الإصلاح التالي المميز يجعل banner إلزاميًا للجلسة الأساسية ويفحصه إن ظهر في الجلسة المنفصلة، لكن يسجل `qa-build-warning-absent` بدل timeout إذا غاب هناك؛ لا يغير assertions التجارية أو قناة IPC. regression `node --test scripts/qa/windows-critical.test.cjs` = **6/6**، و`npm run typecheck` و`git diff --check` أخضرا. F-30 ما تزال جزئية، وكل الحرجيات الأخرى غير مغلقة، والحكم **لا يُباع**.


## Finding F-19-QA53-2026-12-07 — packaged phases نجحت وreload ينتظر load غير موثوق

Windows QA run `47819170313` على `main@8d274c3e5f9fba4a7ecbccabcadd65b75b03541b` بعد main CI `47818414055`: نجح smoke. الـraw trace سجل `F30-separate-store-open-complete` و`F30-phase:complete` و`critical-business-open:complete` و`F24-phase:complete`. ثم اكتملت owner setup/login، POS، اختيار `كمبيوترات`، رفض tender الخيالي، البيع الصحيح وقراءة البيع.

الفشل الحرفي عند محاولة إصلاح renderer قبل void:

```text
page.reload: Timeout 30000ms exceeded.
Call log:
- waiting for navigation until "load"
at windows-critical.cjs:263:63
```

الـtrace يحدد `F19-void-renderer-reset:begin` ثم error بعد 30 ثانية، قبل `F19-void-ipc:begin`؛ لم يظهر `db-sync:sales:upsert begin`، لذلك لا دليل بعد على void/return handler. startup/read-retry وlifecycle لا تظهر native crash؛ الإغلاق كان page-close ثم process-exit code=0. لا installer SHA لأن provenance تخطت بعد critical failure.

Artifact diagnostics: `windows-qa-startup-diagnostics-8d274c3e5f9fba4a7ecbccabcadd65b75b03541b`؛ critical trace `7421` bytes، read-retry `2330` bytes، startup `3743` bytes. SHA256 المحلي: `6f504ee3f491d7cdedddfc876d9bfea53e6fb41c89f59da0764ef22a4fc68192`، `75716fbfe1742b94d00f5ddca6861a737947b4b128fba251ce3f291546c7b3ce`، `efedd9ccc59081a885bbeb3173df7801504607203add75d8ef77b9f0a68fd71f`. هذه hashes diagnostics وليست installer SHA.

الإصلاح التالي المميز يغير reload إلى `page.reload({ waitUntil: 'commit', timeout: 30_000 })` ثم يبقي انتظار `readyState` و`#root` الصريحين؛ لا يضعف void/return assertions ولا يغير IPC. regression `node --test scripts/qa/windows-critical.test.cjs` = **6/6**، وtypecheck/diff check أخضرا. F-19 مفتوحة حتى handler begin/complete وvoid/return rows، وF-30/F-24 جزئيتان، F-17/F-07 مفتوحتان، والحكم **لا يُباع**.


## Finding F-19-QA54-2026-12-07 — packaged reload لا يصدر navigation commit event

Windows QA run `47821968077` على `main@ee8dcec8e7423c37b19a9af125d82fcd4b013832` بعد main CI `47821405222`: نجح smoke. raw trace سجل `F30-separate-store-open-complete` و`F30-phase:complete` و`F24-phase:complete`، ثم PaymentStep كاملًا حتى valid sale. توقف عند `F19-void-renderer-reset`.

النص الحرفي بعد إصلاح QA #53:

```text
page.reload: Timeout 30000ms exceeded.
Call log:
- waiting for navigation until "commit"
at windows-critical.cjs:263:63
```

لم يظهر `F19-void-ipc:begin` ولا `db-sync:sales:upsert begin`; لا دليل void/return handler بعد. startup/lifecycle لا يثبت native crash؛ cleanup انتهى page-close ثم process-exit code=0. لا installer SHA لأن provenance تخطت بعد critical failure.

Artifact diagnostics: `windows-qa-startup-diagnostics-ee8dcec8e7423c37b19a9af125d82fcd4b013832`؛ critical trace `7425` bytes، read-retry `2330` bytes، startup `3743` bytes. SHA256 المحلي: `a155657efb3c668aa271c5600f77a2c0b807304d4361b1c70402f8a75edceb18`، `89b8934062887ac7795066d0c608226e910ca39f612319484d3afcf8c94cfca4`، `b7e63f7eeee4f54f184d33451faf00ead6d4dd8966dea2b9e46dd14446c3e9d1`. hashes diagnostics وليست installer SHA.

الإصلاح التالي المميز يلغي اعتماد Playwright على navigation event تمامًا: يستدعي `window.location.reload()` داخل `page.evaluate` ويعود فورًا، ثم ينتظر `readyState` و`#root` بحدود صريحة قبل void. assertions التجارية وقناة IPC لا تتغير. regression `6/6`، typecheck وdiff check أخضرا. F-19 مفتوحة حتى void/return handler evidence، والحكم **لا يُباع**.


## ملحق تدقيق الاستمرارية — 2026-12-08 — إصلاح إعداد Vitest وإعادة الاختبارات

الواقعة: التشغيل الأول لـ`npm test -- --maxWorkers=2` على worktree `/home/ubuntu/retail-dec/repo/f247-storage-rollback-current` فشل قبل تنفيذ أي assertion في 256/256 suite بسبب حل `setupFiles: ["./src/test/setup.ts"]` إلى المسار الخارجي غير الموجود `/home/ubuntu/retail-dec/repo/src/test/setup.ts`. لا يُصنّف ذلك كفشل منطق أعمال.

إصلاح المصدر: `vitest.config.ts` يستخدم الآن `path.resolve(__dirname, "./src/test/setup.ts")`، فيُربط setup بالـworktree الذي يحتوي config نفسه. لم تُخفّف assertions ولم تُغيّر fixtures أو production logic. Regression ممثل لثلاثة ملفات = 25/25، و`node --test scripts/qa/windows-critical.test.cjs` = 7/7، و`git diff --check` ناجح. إعادة كاملة بعد الإصلاح: `npm test -- --maxWorkers=2` = 256/256 ملفات و1,554/1,554 اختبارًا ناجحًا.

بوابات الكود: `npm run typecheck` و`npm run lint` و`npm run check:architecture` و`npm run check:contract` ناجحة. `npm run perf:volume` أعاد fixture صحيحة: 5,000 products، 30,000 invoices، 75,000 line items، `report_date_range` median `43.03ms` وp95 `45.2217ms`؛ التفسير SQLite/SQL فقط. backup Electron لم يُعد تشغيله في هذه اللقطة بسبب خطأ بيئي مستقل `Cannot find module 'better-sqlite3'` رغم وجود الحزمة في package manifest؛ لا يُسجل كفشل backup ولا كقبول جديد.

الحد: هذا الإصلاح يغلق عيب إعداد الاختبار محليًا فقط ولا يغيّر الحكم التجاري أو أدلة Windows. QA #69 (`47930227912`) لا يُعاد تشغيله بلا تغيير مصدر مميز؛ لا توجد هنا installer SHA جديدة. الحكم يبقى **لا يُباع**.


## ملحق استمرارية — 2026-12-08 02:07 EET — CI/backup/version

Main CI run `47949941063` على `main@b1e2781aefb7713d28e0800992d2e4e0c8cd81b0` انتهى **Success**؛ وظائف Frontend وBackend وSecurity وUnit وBuild ورفع artifact ناجحة، وDeploy Production نجح كفحص مع تخطي النشر لغياب أسرار `PROD_*`، وDeploy Staging متخطٍ. تحذير Node 20 deprecation annotation غير حاجب.

دليل backup Electron السابق القابل للمراجعة هو ما ورد في هذا السجل عند السطر 292: بعد `@electron/rebuild` لـElectron `33.4.11` شُغّل `scripts/qa-backup-electron.cjs` عبر Electron الحقيقي، ونجحت 6/6 حالات على 51 جدولًا؛ healthy SHA هو `dce370fecd9f4d85f2ff33329cb52a788583ab46f8acdf6c7e3541d8893b2b02` وrollback SHA هو `a66265591d0261fa6dfd6d3e13f01cf5548b0ed41870ccdd9e22890b5c08b5a0`. تشغيل `node scripts/qa-backup-electron.cjs` الحالي فشل حرفيًا لأن harness يتطلب Electron/compiled module وليس Node؛ لا يُسجل نجاحًا أو فشلًا جديدًا.

مسارات المستخدم العربي المؤكدة: `docs/guide/README.md`، `docs/guide/first-day-checklist.md`، `docs/guide/faq-troubleshooting.md`، `docs/guide/shopkeeper-handbook.md`، `docs/guide/operations-backup-license-ar.md`، وواجهة `src/components/pos/CashierOnboarding.tsx` مع `src/test/components/CashierOnboarding.test.tsx` و`src/test/pages/HelpPage.test.tsx`. هذه وثائق استخدام/UX منفصلة عن تقرير التدقيق، وتبقى بوابة التدريب الميداني مفتوحة.

تم رفع `package.json` و`package-lock.json` من `3.1.2` إلى `3.1.3` كسبب source مميز مطلوب قبل Windows QA جديد. الخطوة التالية: PR، CI، merge، main CI، ثم Windows QA واحد على الإصدار الجديد وتسجيل installer SHA وarchive digest مع وصف unsigned/NOT FOR SALE. الحكم يبقى **لا يُباع**.


## ملحق QA 3.1.3 — PR #421/#422 وWindows QA 48176527648/48186057535 — 2026-12-09

- PR #421 (`b1671e3`) أصلح تعليق `F19-valid-sale-read` بإعادة فتح renderer المعبأ على نفس `userData` بعد نجاح PaymentStep وقبل readonly read. فحوص الرأس خضراء، ودُمج إلى `main@ce380a1958bc30546b07e3f8e2b7b555341d08c9`; Main CI `48175757336` انتهى Success.
- Windows QA `48176527648` على `ce380a1` نجح smoke، ثم عُلّق عند `F30-separate-store-open` وانتهى **cancelled** بسبب `The job has exceeded the maximum execution time of 45m0s`. raw trace: same-userData launch `status:0`، ثم `F30-separate-store-open:timeout` بعد `120000ms`؛ لا native crash ولا business assertion، ولا provenance أو installer SHA.
- PR #422 (`21acb68`) أضاف bounded separate-store probe بمهلة 30 ثانية، ويسجل `F30-separate-store-open-blocked` و`evidence.status=partial` عند الحظر بدل تعليق الوظيفة. regression `node --test scripts/qa/windows-critical.test.cjs` = **7/7**، وtypecheck/lint/diff-check خضراء. دُمج إلى `main@5b488d058a36b87a59a9117b2e360ef732c9f638`؛ Main CI `48185352523` انتهى Success.
- Windows QA `48186057535` على `5b488d0` انتهى **Success** خلال 5m45s. نجحت build/native rebuild/NSIS/smoke وcritical وmanifest ورفع artifacts. diagnostics artifact ID `16228593984`، حجمه `5500` bytes، digest `sha256:5177345d70c1a9c649bf14cfda3e60d39f8fa5ba100ad1c4837135bfcaede426`.
- `windows-critical.json` يسجل F30 executed: جلستان packaged منفصلتان، `dbA=[{sales:1,cash:20}]` و`dbB=[{sales:1,cash:20}]`، والبيعان `ok:true`. F24 passed: product quantity `0`، batch remaining `0`، damage quantity `2` وestimatedLoss `240`. هذا current synthetic ledger ولا يعيد بناء حادثة `50,000` التاريخية.
- F19 passed في المسار المعبأ: رفض المبلغ الخيالي برسالة `الفكة أكبر من 100,000 ج.م — راجع المبلغ المدفوع`، confirmation disabled، لا sale persisted؛ ثم بيع نقدي، void، وreturn rows مكتملة. F17 passed لرفض expiry وclock rollback داخل بوابة PaymentStep، مع بقاء OS wall-clock mutation وproduction secret بوابتين خارجيتين. F07 attempted: `ACC-000001` الحالي موجود، و`ACC-000005` وحركات الدرج التاريخية غير موجودة؛ لا raw evidence يثبت فقد `15,700` أو duplicate invoices.
- artifact installer ID `16228479106`، الحجم `112908113` bytes، digest `sha256:726e8647a57d0939ca4ebbe2e35e2d9990fdca025b82301c5e6381573e6e4978`. تنزيل ZIP عبر `gh run download` ثم REST API فشل حرفيًا بـ`unexpected EOF`؛ لم يثبت `unzip -t` ولا يمكن حساب SHA للمثبت من ملف كامل. لا تُخلط digest الأرشيف مع installer SHA.
- الحكم: دليل hosted/unsigned قوي لهذا السيناريو، لكنه لا يغلق F-07، ولا يثبت Windows متجرًا حقيقيًا أو توقيعًا أو طابعة أو مزامنة أجهزة. الحكم التجاري **لا يُباع**.


## ملحق QA 3.1.3 — PR #426/#427 وWindows QA 48426928539/48436958751 — 2026-12-10

- PR #426 (`f72a45a`) عالج cleanup الداخلي بعد فشل `openSession` بإغلاق bounded وقتل child process متبقٍ. فحوص الرأس نجحت، ودُمج عند `main@57dfc4ee97767eaad16427cd0176d364de182ff4`. Main CI `48426161190` انتهى Success.
- Windows QA `48426928539` على `57dfc4e` نجح build/native rebuild/NSIS/smoke، ثم انتهى `cancelled` عند حد workflow البالغ 45 دقيقة. critical trace سجل `F30-separate-store-open:timeout` ثم بقاء separate-store حتى نهاية التشغيل، وبعدها `F19-valid-tender-confirm-click:timeout`؛ provenance وinstaller upload متخطّيان. diagnostics artifact ID `16348092440`، حجمه `3083` bytes، digest `sha256:5d21d695abf3d924b28ba8ecbc77ec9ce462a9179351cb2403f71c6f05f66e6c`.
- السبب المحدد كان أن `withTimeout` يرفض `Promise.race` دون إلغاء العملية الداخلية. PR #427 (`a9b6991`) أضاف `onTimeout`، وسجل child Electron فور إطلاقه، ونفذ `forceCloseApp` bounded ثم kill قبل متابعة F30/F19. regression `node --test scripts/qa/windows-critical.test.cjs` = **7/7**، و`node --check` و`git diff --check` نجحا. دُمج PR #427 عند `main@871e67e834697c1545f77b4b546345b15e650f0d`، وMain CI `48436262454` انتهى Success.
- Windows QA `48436958751` على `871e67e` انتهى **Success** خلال 10m42s. كل الخطوات حتى smoke وcritical وprovenance ورفع artifacts نجحت. لا يوجد installer تجاري؛ الحزمة `QA TESTING ONLY - NOT FOR SALE - UNSIGNED`.
- diagnostics artifact ID `16348384806`، الحجم `5693` bytes، digest `sha256:5d21d695abf3d924b28ba8ecbc77ec9ce462a9179351cb2403f71c6f05f66e6c`. artifact installer ID `16348954566`، الحجم `112909448` bytes، digest الأرشيف `sha256:b6fb74fc91e8f23b136a92563c532994049ffc18d532a9e8eea7ffb2da034b34`.
- تنزيل `gh run download` فشل حرفيًا عند installer بـ`unexpected EOF`. المسار البديل عبر GitHub artifact API نجح، و`unzip -t` أكد سلامة ZIP والـcentral directory. اسم المثبت `ElAhmedRetail-QA-NOT-FOR-SALE-3.1.3-rc.1-x64-Setup.exe`، الحجم الفعلي `112893575` bytes، وinstaller SHA256 المعاد حسابه `f4a36a74f1033813ef95d21668b9741c7a80abbb5f76586b50602e85b4c81f0a`. طابق SHA قيمة `qa-manifest.json` و`SHA256SUMS.txt`. لا تُخلط هذه القيمة مع archive digest.
- F30 في `windows-critical.json`: `status=blocked`. same-userData second launch انتهى `status:0`، لكن distinct separate-store لم يصل إلى business assertions وسُجل حظر boundary. F30 جزئية.
- F24: `status=passed` على packaged current synthetic ledger؛ product quantity `0`، الدفعتان `remainingQty:0`، وdamage quantity `2` وestimatedLoss `240`. هذا لا يعيد بناء حادثة `50,000` التاريخية أو سبب cost-zero.
- F19: `status=passed` عبر packaged PaymentStep وIPC evidence؛ tender الخيالي رُفض برسالة `الفكة أكبر من 100,000 ج.م — راجع المبلغ المدفوع` مع `confirmationDisabled=true` وبدون sale persisted. ثم اكتمل valid sale وvoid وreturn، وسجل trace `F19-void-ipc:complete` و`F19-return-ipc:complete`.
- F17: `status=passed` داخل hosted packaged scope؛ `F17-expired-license-message-visible` و`F17-rollback-payment-step-reopen` و`F17-rollback-license-message-visible` اكتملت، وبقيت المسودة دون تغيير. OS wall-clock mutation وترخيص production secret بوابتان خارجيتان.
- F07: `status=attempted` فقط. القراءة وجدت `ACC-000001` الحالي، ولم تجد `ACC-000005` أو حركات الدرج التاريخية. لا raw evidence يثبت فقد `15,700` أو duplicate invoices.
- الحكم التجاري: **لا يُباع**. F-07 مفتوحة حرجة، وF-17/F-19/F-24/F-30 مثبتة فقط ضمن hosted/unsigned evidence وحدودها المعلنة. البوابات الخارجية المفتوحة: Windows متجر حقيقي، توقيع المثبت، طابعة حرارية 58/80 وA4، مزامنة أجهزة/متاجر حقيقية، تدوير `VITE_LICENSE_SECRET` خارج Git، تدريب الكاشير الميداني، وإثبات raw trace التاريخي لـF-07.


## ملحق ما بعد PR #428 — 2026-12-10

دُمج PR #428 عند `main@3d5106fb30fdfa7195f626af7277fe79a6985c0d`. Main CI `48442271444` انتهى Success. نجحت Backend Tests وFrontend typecheck/lint/unit/build وSecurity Audit وDeploy Production كفحص، وDeploy Staging متخطٍ. تحذير Node 20 annotation غير حاجب.

يحافظ هذا الدمج على الحكم السابق: F-07 مفتوحة حرجة لغياب الأثر الخام التاريخي، وF-30 جزئية/محظورة لأن separate-store business assertions لم تُنفذ. F-24 وF-19 وF-17 مثبتة فقط ضمن hosted/unsigned scope. الحكم التجاري **لا يُباع**.

الخطوة التالية المحددة هي بحث تاريخي مستقل لـF-07 بأوامر ونطاقات ونتائج قابلة للمراجعة، ثم مقاربة F-30 مستقلة تنفذ business assertions أو توثق boundary وقيد المنتج بدليل trace. لا تُعاد Windows QA بلا source/harness change مميز. تبقى بوابات Windows متجر حقيقي، توقيع المثبت، الطابعة الحرارية 58/80 وA4، مزامنة الأجهزة والمتاجر، تدوير `VITE_LICENSE_SECRET` خارج Git، التدريب الميداني، والأثر التاريخي لـF-07 مفتوحة.

## ملحق findings بعد PR #434 وQA `48669399160` — 2026-12-11

- PR #434 دُمج عند `main@5cfc286d068a81d4701e80902a32b9b9ade6ae33`، وMain CI `48668887345` انتهى Success.
- Windows QA `48669399160` انتهى Success خلال 9m38s، وشمل smoke وcritical وprovenance ورفع installer.
- F-30: `sequential-full-kill` نفذ business assertions فعلية على store A وstore B. كل store سجل sale مستقلًا، `sales=1` و`cash=20`، مع `saleA.ok=true` و`saleB.ok=true` وprocess exit code `0`. التصنيف هو packaged sequential evidence ناجحة، لا مزامنة أجهزة/متاجر أو قاعدة مشتركة.
- F-24: current packaged FIFO/damage evidence نجحت: quantity `0`، batch remaining `0`، damage `2`، estimatedLoss `240`. لا تعيد بناء حادثة `50000`.
- F-19: packaged PaymentStep رفض imaginary tender ثم أكمل sale/void/return؛ trace يثبت `F19-void-ipc:complete` و`F19-return-ipc:complete`. النطاق hosted/unsigned ولا يثبت الواقعة التاريخية.
- F-17: packaged expiry وclock rollback rejection نجحا مع بقاء draft دون تغيير. OS wall-clock mutation وproduction secret خارج الدليل.
- F-07: `attempted` فقط. raw snapshot read-only للحالة الحالية وجد `ACC-000001` ولم يجد `ACC-000005` أو drawer movements تاريخية. لا raw evidence لفقد `15700` أو duplicate invoices، فتظل مفتوحة حرجة.
- provenance: diagnostics artifact `16467790634`، archive digest `sha256:32ee16f541eb6befc4c00d79dbd4837a074c1f5cba05af9039bfbe300fcce8ee`; installer artifact `16467835512`، archive digest `sha256:f1f6825d737e8702bd19be47de177867c8f73574bb1f260d8e244444a429ce94`; installer size `112893330` bytes؛ installer SHA `360316fa66542a3dda58ad8ec73564f445453d9e6245af8fe0376500c56e7e96` مطابق manifest وSHA256SUMS. `unzip -t` سليم. لا يُخلط archive digest مع installer SHA.
- الحكم التجاري: **لا يُباع**. F-07 مفتوحة، والبوابات الخارجية والتوقيع والطباعة والمزامنة والsecret rotation والتدريب الميداني ما زالت مفتوحة.


## تحديث F-07: تقييم الإغلاق — 2026-12-11

التقييم الكامل في `docs/qa/dec-2026/f07-closure-assessment-2026-12-11.md`، وخلاصته في §32 من التقرير الختامي.

- الآلية أُعيد إنتاجها قبل/بعد في PR #269: baseline `132cacaf` أنتج إقرارًا كاذبًا بعد استعادة غاب فيها العداد (`ACC-000001`/15,700 معروضًا، والملتزم 200، والدرج 15,900، و15,700 بلا صف بيع)؛ candidate `c633427a` التزم `ACC-000003`/15,700 وسوّى الدفترين عند 15,900 ثم 16,000 بعد إعادة الفتح، مع قبول 13 بيعًا فريدًا بإجمالي 16,900.
- إصلاحات المصدر: ترقيم من أعلى رقم ملتزم في SQLite ورفض الرقم غير المؤكد (`src/services/saleService.ts` و`src/lib/invoiceNumbering.ts`)، إقرار حفظ موثق بمقارنة الإيصال كاملًا (`src/lib/saleIntegrity.ts` و`src/repositories/saleRepository.ts`)، دفتر كتابة ذرّي وقفل تبويبات (`src/lib/saleWriteJournal.ts`)، ورفض رقم المرتجع المكرر بدل اختيار أول إيصال.
- regression في CI: `salePersistenceF07.test.ts` (4)، `f07InvoiceIntegrityAcceptance.test.ts` (1)، `invoiceNumberCounter.test.ts`، قبول رفض الرقم المكرر، وE2E الهوية والحفظ؛ وأضيف `f07HistoricalSequenceAcceptance.test.ts` للتسلسل التاريخي نفسه (11 بيعًا، حذف العداد، 15,700 عند `ACC-000012`، ثالث عشر عند `ACC-000013`، `ACC-000005` مرة واحدة، إجمالي 16,900).
- البحث عن الأثر الخام: PR #430 على كل Git refs وبحث مستقل عبر GitHub API في 2026-12-11، وكلاهما صفر أثر متجر تاريخي بالأوامر والنطاق والنتائج الموثقة في التقييم. نسبة الواقعة الأصلية إلى الآلية غير مثبتة ولا تُدّعى.
- **الحالة المحدثة: F-07 مغلقة بحدود** (آلية مصلحة مثبتة + تاريخية غير قابلة للإثبات موثقة). تنفيذ سيناريو الاستعادة داخل مثبت Windows المعبأ يبقى ضمن بوابة Windows المتجر الحقيقي، وأي تكرار جديد يعيد فتحها. **الحكم التجاري يبقى لا يُباع** للبوابات الخارجية القائمة.
