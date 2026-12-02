# سجل مطابقة بلاغات الأحمد Retail Suite — نسخة الاستلام

المرجع: إفادة صاحب المهمة بتاريخ 2 ديسمبر 2026، 09:39 بتوقيت القاهرة، المنقولة عن `findings.md` بملحق تصحيح الأدلة (08:28). ملف الحساب الأول نفسه غير موجود في هذا المجلد؛ هذه مطابقة للإفادة لا شهادة بأصالة نسخة الملف أو بدفتر المتجر القديم. نحتفظ بأرقام F الأصلية دون إعادة ترقيم. أرقام PR أدناه روابط إلى نطاق التغيير لا أحكام إصلاح. إذا لم تتطابق الأوصاف نكتب **غير مطابقة — تحتاج تحقق**. لا تُعد «غير قابلة للتكرار حتى الآن» مساوية لـ«اتصلحت».

| معرف | وصف البلاغ المرجعي | PR أو أثر مطابق بالوصف | حدود المطابقة أو معيار الحسم |
|---|---|---|---|
| F-01 | إعدادات بلا شرح ولاحقة «ش. ذ. م. م» | [#237](https://github.com/alf-2006/elahmed-retail-suite-main/pull/237) — ترك اللاحقة فارغة افتراضياً | تطابق جزئي؛ شرح الإعدادات وإبقاء بيانات المتاجر القديمة يحتاجان قبول واجهة. |
| F-02 | مصطلحات WAL/Server واسم Main Branch | [#239](https://github.com/alf-2006/elahmed-retail-suite-main/pull/239) — تعريب الفرع الافتراضي | لا يعالج مصطلحي WAL/Server؛ لا تُرحَّل أسماء المتاجر القديمة. |
| F-03 | إيداع بلا تأكيد ونوافذ بلا aria-modal | [#241](https://github.com/alf-2006/elahmed-retail-suite-main/pull/241) — حوارات المحافظ والموردين والعملاء | الإيداع إجراء مستقل عن خصائص الحوار؛ افحص المعاينة والإلغاء وعدم تسجيل حركة. |
| F-04 | رصيد المحفظة لا يتحدث، و«استرداد» بدل «استيراد» | [#251](https://github.com/alf-2006/elahmed-retail-suite-main/pull/251) يطابق شق الألفاظ | تحديث الرصيد يحتاج فحصاً مستقلاً بعد إيداع وسحب وإعادة فتح. |
| F-05 | استيراد يتجاهل «سعر التكلفة» فيدخل 280 بتكلفة صفر | [#240](https://github.com/alf-2006/elahmed-retail-suite-main/pull/240) — بدائل أسماء أعمدة أسعار الموبايل واشتراط السعر | أعد فحص الملف المستورد ومخزون/دفعة التكلفة بعد الفتح؛ لا يكفي نجاح مطابقة العنوان. |
| F-06 | حوار الاستيراد يبقى مفتوحاً وصفحة مخزون غير موصولة | [#248](https://github.com/alf-2006/elahmed-retail-suite-main/pull/248) يصل المسار القديم؛ [#251](https://github.com/alf-2006/elahmed-retail-suite-main/pull/251) يغير نصوصاً فقط | إغلاق الحوار بعد نجاح الحفظ حالة منفصلة، يجب ألا يغلق عند الخطأ. |
| F-07 | سبع فواتير ACC-000001؛ غابت فاتورة 15,700 من gx_sales_v2 والعداد 1؛ ارتجاع خاطئ في 6/7، والفاتورة 13 كررت ACC-000005 | [#250](https://github.com/alf-2006/elahmed-retail-suite-main/pull/250) اختبار لبيعتين لا إصلاح. [#227](https://github.com/alf-2006/elahmed-retail-suite-main/pull/227)/[#246](https://github.com/alf-2006/elahmed-retail-suite-main/pull/246)/[#247](https://github.com/alf-2006/elahmed-retail-suite-main/pull/247) تخص التزامن أو فشل الكتابة، لا تثبت سبب الواقعة | حرجة. يلزم ترقيم فريد وحفظ صحيح ثم إعادة فتح وإرجاع الفاتورة المستهدفة بهويتها؛ سبب الاختفاء التاريخي غير مثبت. |
| F-08 | أرقام إقفال مضاعفة أو لا تتحدث في الجلسة | [#238](https://github.com/alf-2006/elahmed-retail-suite-main/pull/238) يعالج حد وقت الإقفال في Electron | مطابقة جزئية؛ لا يغلق عرض الأرقام أو تحديث الجلسة تلقائياً. |
| F-09 | لا بيع آجل | غير مطابقة — تحتاج تحقق | [#245](https://github.com/alf-2006/elahmed-retail-suite-main/pull/245) يشرح جلسة التبويب ولا يعالج البيع الآجل. تحقق من حفظ دين العميل وعدم زيادة الدرج نقداً. |
| F-10 | باقي سالب مربك | [#230](https://github.com/alf-2006/elahmed-retail-suite-main/pull/230)/[#242](https://github.com/alf-2006/elahmed-retail-suite-main/pull/242) مرتبطان بحارس الدفع؛ ليسا إثباتاً لشكل النقص | اختبر المبلغ الأقل من المستحق وعبارة «متبقي للدفع» وعدم إنشاء بيع. |
| F-11 | رسالة نجاح البيع تختفي بسرعة | [#255](https://github.com/alf-2006/elahmed-retail-suite-main/pull/255) — انتظار «بيع جديد» وإعادة طباعة | يلزم بقاء الشاشة وعدم تعديل سلة مخفية أو تكرار العملية. |
| F-12 | لا ترقيم صفحات | غير مطابقة — تحتاج تحقق | لم يُحدد اسم الشاشة في الإفادة. لا تعمم حل شاشة على كل السجلات. |
| F-13 | شراء غير مربوط يرفع دين المورد دون زيادة مخزون أو تحذير | [#236](https://github.com/alf-2006/elahmed-retail-suite-main/pull/236) — مراجعة أثر الشراء قبل الحفظ | افصل الشراء غير المخزني المقصود عن خطأ الربط، ثم طابق الدفتر والمخزون. |
| F-14 | لا مرتجعات مشتريات | [#256](https://github.com/alf-2006/elahmed-retail-suite-main/pull/256) — مرتجعات مرتبطة بدفعات FIFO | حل تعارض Git لا يثبت صحة الدين أو رد الخزنة؛ اختبر سداد صافي الفاتورة والاستعادة. |
| F-15 | رسالة عجز مضللة | غير مطابقة — تحتاج تحقق | [#252](https://github.com/alf-2006/elahmed-retail-suite-main/pull/252) يفرق دفتر المورد عن متبقي الفواتير، ولا يطابق بمجرد اسم الفرع F15. |
| F-16 | ليست عيباً بحسب السجل | لا PR مطلوب بلا وصف جديد | لا تُحسب إصلاحاً؛ لم يرد تفصيل السلوك. |
| F-17 | رجوع الساعة ستة أشهر يحيي تجربة منتهية | [#228](https://github.com/alf-2006/elahmed-retail-suite-main/pull/228) إصلاح في المصدر؛ [#243](https://github.com/alf-2006/elahmed-retail-suite-main/pull/243) بوابة شذوذ الوقت | دفاعياً: سجل منتهٍ وحالة وقت اختبارية، لا منح مدة جديدة ولا ضياع مسودة؛ فرّق بين ذلك وإعادة تشغيل جهاز فعلي. |
| F-18 | إعدادات المتجر لا تثبت بعد الحفظ | [#249](https://github.com/alf-2006/elahmed-retail-suite-main/pull/249) اختبار فقط | remount لا يثبت دوام الإعدادات بعد إغلاق العملية وإعادة فتحها أوفلاين. |
| F-19 | الترقيم متعارض: البريف ربطه بيوم القاهرة، واسم فرع [#242](https://github.com/alf-2006/elahmed-retail-suite-main/pull/242) يحوي F19 لكنه يختبر الدفع | غير مطابقة — تحتاج تحقق **للرقم الأصلي منفرداً**؛ انظر TIME وTENDER أدناه | لا تنسب [#242](https://github.com/alf-2006/elahmed-retail-suite-main/pull/242) للتوقيت ولا [#229](https://github.com/alf-2006/elahmed-retail-suite-main/pull/229) للدفع. |
| F-20 | امتلاء التخزين يفشل بصمت؛ وصافي المبيعات لا يخصم المرتجعات | [#231](https://github.com/alf-2006/elahmed-retail-suite-main/pull/231) إنذار المساحة، [#247](https://github.com/alf-2006/elahmed-retail-suite-main/pull/247) تراجع الكتابة؛ [#229](https://github.com/alf-2006/elahmed-retail-suite-main/pull/229) حساب صافي اليوم | شقان مستقلان؛ إنذار المساحة ليس ضماناً لحفظ الفاتورة أو التراجع الآمن. |
| F-21 | لم يرد وصف محدد في النص المنقول | غير مطابقة — تحتاج تحقق | لا نملأ الخانة من عيب آخر للوصول إلى 33. |
| F-22 | عقد تقسيط دون بيع أو عميل مربوط | [#234](https://github.com/alf-2006/elahmed-retail-suite-main/pull/234) ربط CRM وشق العميل فقط | تأكد من ثبات العميل بعد التعديل ومن رابط البيع وعدم إنشاء دين أو عميل مكرر. |
| F-23 | (أ) إقفال 1,550 بدلاً من 6,550 بعد إيداع 5,000؛ (ب) داشبورد 709,813.40 مقابل تقارير 657,113.35 | (أ) [#222](https://github.com/alf-2006/elahmed-retail-suite-main/pull/222) و#238 لهما صلة بالدرج/الحد الزمني؛ (ب) [#229](https://github.com/alf-2006/elahmed-retail-suite-main/pull/229) يتعلق بصافي التقارير | لا دليل أن [#229](https://github.com/alf-2006/elahmed-retail-suite-main/pull/229) يصلح الإيداع. سجل دليل كل قراءة وطبقة تشغيلها على حدة. |
| F-24 | البريف ينسب مبلغ الدفع الخيالي لهذا الرقم، مع تنبيه صريح بتعارض الترقيم الأصلي | غير مطابقة — تحتاج تحقق للرقم؛ وصف TENDER يطابق [#230](https://github.com/alf-2006/elahmed-retail-suite-main/pull/230)/[#242](https://github.com/alf-2006/elahmed-retail-suite-main/pull/242) | لا ننسب خسارة التالف إلى هذا الرقم دون ملف أصلي يحسمها. |
| F-25 | اختلاط بيانات الديمو بالأرقام الفعلية | [#261](https://github.com/alf-2006/elahmed-retail-suite-main/pull/261) يضيف ديمو معزولاً؛ [#244](https://github.com/alf-2006/elahmed-retail-suite-main/pull/244) اختبار أرقام فقط | الديمو المعزول الجديد ليس تطهيراً آمناً لبيانات قديمة. لا تحذف حركة تالف حقيقية. |
| F-26 | إعدادات الفاتورة بلا إشعار حفظ | غير مطابقة — تحتاج تحقق | [#249](https://github.com/alf-2006/elahmed-retail-suite-main/pull/249) يخص التبويب العام ولا يثبت إشعار إعدادات الفاتورة. |
| F-27 | اختيار منتج بلا تمييز بصري | غير مطابقة — تحتاج تحقق | [#254](https://github.com/alf-2006/elahmed-retail-suite-main/pull/254) تحذير بيانات الويب، لا تمييز المنتج؛ [#232](https://github.com/alf-2006/elahmed-retail-suite-main/pull/232) يقفل الشبكة وقت الدفع فقط. |
| F-28 | زر المسح مدفون | غير مطابقة — تحتاج تحقق | اختبر سهولة العثور عليه وسلوك الإلغاء؛ لا تجعل مسحاً مالياً دائماً بنقرة واحدة. |
| F-29 | لا إرشاد لكاشير جديد | [#257](https://github.com/alf-2006/elahmed-retail-suite-main/pull/257) كتيب وتدريب وأول يوم | يجب أن يَفتح الدليل الحقيقي دون فقد العميل أو الدفع الجاري. |
| F-30 | بيعتان متزامنتان تزيدان العدد من 21 إلى 22 بدلاً من 23 | [#227](https://github.com/alf-2006/elahmed-retail-suite-main/pull/227) دمج الكتابات، [#246](https://github.com/alf-2006/elahmed-retail-suite-main/pull/246) تسلسل تأكيد البيع، [#247](https://github.com/alf-2006/elahmed-retail-suite-main/pull/247) مرتبط بالتراجع | ينبغي وجود فاتورتين مستقلتين وأثرين صحيحين بعد إعادة الفتح؛ التنافس الحقيقي لا يحاكى بمجرد استدعاءين متتابعين. |
| F-31 | السلة تنتقل إلى مستخدم آخر بعد الخروج | [#233](https://github.com/alf-2006/elahmed-retail-suite-main/pull/233) — مسح حالة السلة | افصل الخروج الصريح عن القفل للخمول، واطلب دليلاً أن الكاشير التالي لا يرث السلة. |
| F-32 | لا بحث عن العميل بالاسم؛ وردت في المهمة وفي UX | غير مطابقة — تحتاج تحقق | حالة واحدة ذات وسمَي أولوية، وليست إصلاحين. اختبر أسماء مكررة واختيار العميل بالهوية. |
| F-33 | ليست عيباً بحسب السجل | لا PR مطلوب بلا وصف جديد | لا تُحسب إصلاحاً؛ لم يرد تفصيل السلوك. |

### مراجع مستقلة حتى لا تضيع الأدلة خلف اختلاف الأرقام

- **TIME:** بيع 00:30 بتوقيت القاهرة يختفي بعد 02:00. [#229](https://github.com/alf-2006/elahmed-retail-suite-main/pull/229). تقارن البطاقة والتقرير ومجموعة الفواتير نفسها، بتوقيت المتجر لا من إعداد جهاز الاختبار وحده.
- **TENDER:** قبول 999,999,999 وحفظ باقي خيالي. [#230](https://github.com/alf-2006/elahmed-retail-suite-main/pull/230) تغيّر المصدر؛ [#242](https://github.com/alf-2006/elahmed-retail-suite-main/pull/242) يضيف تغطية ويعدل العرض. يلزم رفض الحفظ وغياب أية حركة ثم بيع طبيعي صحيح.
- **KPI:** تكلفة مخزون صفر وخسائر تالف وهمية 50,000 منسوبة لتسرب الديمو في الإفادة. [#244](https://github.com/alf-2006/elahmed-retail-suite-main/pull/244) اختبار فقط. يلزم تمييز مستند خسارة حقيقي من اصطناعي ومقارنة دفتر مستقل، وعدم استنتاج أصل مبلغ بعينه من قيمته.
- **DEMO-0003 (إضافية خارج الـ33):** التاسع من ثمانية بإجمالي 112,410؛ مثال إضافي سبع إضافات لمخزون ست. [#261](https://github.com/alf-2006/elahmed-retail-suite-main/pull/261). الحرجة تشمل تحققاً عند إضافة الصنف وعند اعتماد الفاتورة وعدم الأثر عند رفضها. عند اكتشاف عيب مشابه في POS الحقيقي يسجل كعيب مستقل لا يُغلق بإصلاح الديمو.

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
