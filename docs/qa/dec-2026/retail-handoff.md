# نقطة حفظ وتسليم — الأحمد Retail Suite | بعد خطوة #229
لقطة GitHub: 2026-12-02 17:35 EET. المستودع: [alf-2006/elahmed-retail-suite-main](https://github.com/alf-2006/elahmed-retail-suite-main).

**الحكم: لا يباع، بما في ذلك سعر 3,000–6,000 جنيه.** الهدف: إصدار POS صالح للبيع بدليل قابل للتكرار على React/Electron/SQLite؛ ليست هذه شهادة إصدار. أي حرجة باقية أو راجعة تبقي الحكم. لا إغلاق لحرجة إلا (1) إصلاح مصدر، (2) اختبار regression يفشل قبل وينجح بعد، (3) إعادة الواقعة الأصلية بدليل قبل/بعد على المسار المطلوب، وليس mocks وحدها.

## أين توقف التنفيذ؟
- `main`: [`fd6a0c6a2c5139335435f229fefb56295630316f`](https://github.com/alf-2006/elahmed-retail-suite-main/commit/fd6a0c6a2c5139335435f229fefb56295630316f). PR #229: **MERGED**، رأس إصلاحه `ae614945846866fc47aee23c279df25f9001817b`. عدد PRs المفتوحة: 15.
- تحقق ما بعد الدمج: [success: تشغيل 46915693963](https://github.com/alf-2006/elahmed-retail-suite-main/actions/runs/46915693963)، `push/main` على `fd6a0c6a2c5139335435f229fefb56295630316f`.
- آخر رصيد رآه المستخدم: **أقل من 1,500** (الرقم الدقيق غير متاح للمهمة). حد التوقف 1,000؛ ممنوع أي دفع/ترقية/شراء. لا توجد قراءة حية للرصيد من جهة التنفيذ. لا عملية مدفوعة تمت الموافقة عليها.
- التعديلات الإنتاجية في فرع #229 مرفوعة، وأعمال #255 في فرعه وفي main، و#233 و#242 مدمجان. نسخ المقارنة وشجرات الاختبار المحلية ليست فروع ميزات مفقودة. نقطة الحفظ في فرع `handoff/retail-after-229-20261202` التوثيقي، بلا PR جديد حتى لا يتغير main المختبر.


## سلسلة الدمج المختبرة

| الموجة | كوميت الدمج على `main` | تحقق GitHub Actions على نفس الكوميت |
|---|---|---|
| [#242](https://github.com/alf-2006/elahmed-retail-suite-main/pull/242) | [`6d130d32aacd`](https://github.com/alf-2006/elahmed-retail-suite-main/commit/6d130d32aacd8bf3dbed2ac0e6e2b78a554b2dfe) | [success · 46903571841](https://github.com/alf-2006/elahmed-retail-suite-main/actions/runs/46903571841) |
| [#233](https://github.com/alf-2006/elahmed-retail-suite-main/pull/233) | [`35dcf39a0c01`](https://github.com/alf-2006/elahmed-retail-suite-main/commit/35dcf39a0c01656d61654454e2805ec3be23d6e6) | [success · 46905605820](https://github.com/alf-2006/elahmed-retail-suite-main/actions/runs/46905605820) |
| [#255](https://github.com/alf-2006/elahmed-retail-suite-main/pull/255) | [`adc13a66381d`](https://github.com/alf-2006/elahmed-retail-suite-main/commit/adc13a66381de84d6fe728e3559c3cdc50519ce6) | [success · 46910311767](https://github.com/alf-2006/elahmed-retail-suite-main/actions/runs/46910311767) |
| [#229](https://github.com/alf-2006/elahmed-retail-suite-main/pull/229) | [`fd6a0c6a2c51`](https://github.com/alf-2006/elahmed-retail-suite-main/commit/fd6a0c6a2c5139335435f229fefb56295630316f) | [success · 46915693963](https://github.com/alf-2006/elahmed-retail-suite-main/actions/runs/46915693963) |

بعد #229: **15 طلبًا مفتوحًا**. المتعارضة مع `main`: #243، #246، #247، #248، #268. فشل الواجهة على الرأس المسجل: #243، #247. باقي الطلبات ليست مُعتمدة تلقائيًا؛ تُعاد مراجعة كل طلب قبل أي دمج.

**#246 لم يتغير:** `qa-dec/F30` عند `41f0d37a94be`. الفحوص الثلاثة ناجحة على رأسه الموجود، لكن [التعارض النصي](checkpoint-evidence/conflict246.txt) يمنع الدمج. [رسالة Vercel التاريخية](checkpoint-evidence/246-status.json): `Deployment rate limited — retry in 24 hours.` هذا حد نشر لا طلب دفع ولا سبب لتجاهل التعارض.

**#229:** [فحوص رأس الطلب](https://github.com/alf-2006/elahmed-retail-suite-main/actions/runs/46914962938) مستقلة عن فحص الدمج أعلاه. تحققنا من [والدي الدمج والشجرة](checkpoint-evidence/merge-tree.json): `main` السابق `adc13a66381d` ورأس المرشح `ae6149458468` وشجرة المصدر المختبرة `9ff5843ef3475593348a677979b0e71c99a89aa1`. مهام تشغيل `push/main`: Security Audit: `success`؛ Backend Tests: `success`؛ Frontend (typecheck, lint, tests, build): `success`؛ Deploy Production: `success`؛ Deploy Staging: `skipped`. النجاح لا يثبت بناء مثبت أو قبول Electron.

## الدليل الحالي مقابل الادعاء
| الحالة | ثبت بالدليل | ما لم يثبت |
|---|---|---|
| TIME مستقل (#229) | بيع حقيقي من واجهة POS إلى تخزين Chromium، ببيانات اختبار محلية وساعة مضبوطة: 180.25 عند 00:30 القاهرة. عند 02:05 على جهاز UTC، قبل الإصلاح أظهرت اللوحة والتقرير صفرًا والفاتورة بقيت محفوظة. بعده بقي 180.25 على UTC والقاهرة. [لقطات القيم والفاتورة](checkpoint-evidence/browser-matrix.json). 62/62 اختبارًا مركّزًا لكل منطقة، وكامل القاهرة 1185/1185؛ عولج نقص يوم DST وتقريب مبلغ يتجاوز المليون. | ليس اختبار مثبت Electron ولا إثبات خسارة 15,700 أو إصلاح الإيداع. |
| #242 — F-19 | [CI على الدمج](https://github.com/alf-2006/elahmed-retail-suite-main/actions/runs/46903571841)، UI يرفض 999,999,999,999 لفاتورة 180؛ 12/12 مركزة. | لا إثبات لرفض 999,999,999 في التخزين الحقيقي. |
| #233 — شق F-31 | [CI](https://github.com/alf-2006/elahmed-retail-suite-main/actions/runs/46905605820)، السلة بعد الخروج سطر قبل الإصلاح وصفر بعده، والخصم مُسح في نفس النافذة؛ 29/29. | لا إثبات لتسمية الكاشير أو تعدد النوافذ. |
| #255 — F-11 | [CI](https://github.com/alf-2006/elahmed-retail-suite-main/actions/runs/46910311767)، الفاتورة ثابتة؛ النقر أو مسح الباركود كان يضيف إلى السلة المخفية قبل الإصلاح ولا يضيف بعده. 5/5 Chromium، 1134/1134 محليًا. | لم يكن تكرار فاتورة؛ لا يحسم F-07 أو F-30. |
| #263/#264/#265/#266 | الدمجات مؤكدة؛ #263 سجل الهوية، #264 حارس مجموع الكميات، #265 تسوية إيداع الوردية، #266 اختيار هوية مرتجع لفاتورة قديمة. | دليل #264/#265 التفصيلي من التسليم السابق؛ لم نعد حرفيًا جميع سيناريوهات المثبت في هذه الموجة. #266 لا يفسر الفاتورة المفقودة. |

[أدلة TIME الخام وتعليمات إعادة السيناريو](checkpoint-evidence/replay.md). TIME معرف مستقل؛ TENDER = F-19 الأصلية وKPI = F-24 الأصلية. UX12 وصف لمجموعة ملاحظات، وليس صف F-12 ولا 12 حالة أغلقت هنا.

## موانع البيع المفتوحة
- **F-30:** تبويبان أو نافذتان، فاتورتان ودرج كامل لكن خصم قطعة بدل قطعتين حسب البلاغ؛ لا قبول لهذه الواقعة على المثبت. راجع أيضًا اختلاف الوصف الأصلي 21→22 بدل 23؛ افصل عداد الفواتير عن المخزون.
- **F-07:** تكرار ACC-000001؛ مبلغ 15,700 غير مثبت سببيًا. يلزم دفتر قبل/بعد، مفاتيح البيع والحفظ والعداد والإقرار بالكتابة، ومطابقة الفواتير بحركات الدرج بعد إعادة الفتح. لا تنسبه تلقائيًا إلى التزامن أو الامتلاء أو IPC.
- **F-19 الأصلية:** 999,999,999؛ مطلوب رفض من المصدر بلا فاتورة أو FIFO أو حركة أو درج، ثم عملية طبيعية سليمة على نفس المسار. **F-24 الأصلية:** تكلفة المخزون صفر وخسارة 50,000؛ فصّل الكميات وتكلفة الدفعات وسجلات التلف وعزل الديمو، ولا تحذف سجلًا لمجرد تشابه المبلغ.
- **F-17:** انتهاء التجربة لا يزال بحاجة لقبول إصدار التطبيق المعبأ. **DEMO-0003** خارج الـ33 ومرجع إصلاحها #264 حسب التسليم؛ **5+4 على مخزون 8** في POS الحقيقي معرف مستقل، له إصلاح مصدر وتغطية مكوّن #264 لرفض 5+4 وقبول 5+3؛ لم يُعَد على المثبت في هذه الموجة؛ لا تعمّمها على مسارات بيع أخرى. لا نشتق قائمة «الستة» بالتخمين: التوزيع التاريخي 6 حرجة/10 مهمة/3 بسيطة/12 UX/2 ليستا عيبًا.

## السجل الثابت F-01..F-33
[المطابقة الأصلية وحالات الالتباس](findings-register.md) — SHA-256 للمرفق المنقول `bc9b3c8d3b58aefb3c5523efa7b51f9f899ffd1599346d5b0e413b6c0f7cb6a9`. عبارة «لم يُحسم» لا تعني أن العيب أُعيد إنتاجه الآن.
| المعرف | الأصل — كما في #263 | حالة القبول عند التسليم |
|---|---|---|
| F-01 | إعدادات بلا شرح ولاحقة «ش. ذ. م. م» (سطر 38) | لم يُحسم بعد في هذه المتابعة؛ راجع المطابقة الأصلية قبل أي ادعاء إصلاح. |
| F-02 | مصطلحات WAL/Server واسم Main Branch (سطر 38) | لم يُحسم بعد في هذه المتابعة؛ راجع المطابقة الأصلية قبل أي ادعاء إصلاح. |
| F-03 | إيداع بلا تأكيد ونوافذ بلا aria-modal (سطر 33) | لم يُحسم بعد في هذه المتابعة؛ راجع المطابقة الأصلية قبل أي ادعاء إصلاح. |
| F-04 | رصيد المحفظة لا يتحدث، و«استرداد» بدل «استيراد» (سطر 34) | لم يُحسم بعد في هذه المتابعة؛ راجع المطابقة الأصلية قبل أي ادعاء إصلاح. |
| F-05 | 280 صنفاً تدخل بتكلفة صفر عند رفض عنوان «سعر التكلفة»؛ إعادة استيراد 4 منتجات أظهرت 8 (سطر 21) | لم يُحسم بعد في هذه المتابعة؛ راجع المطابقة الأصلية قبل أي ادعاء إصلاح. |
| F-06 | حوار الاستيراد يبقى مفتوحاً وصفحة مخزون غير موصولة (سطر 35) | لم يُحسم بعد في هذه المتابعة؛ راجع المطابقة الأصلية قبل أي ادعاء إصلاح. |
| F-07 | سبع فواتير ACC-000001؛ 15,700 غائبة والعداد 1؛ مرتجع غير مستهدف في 6/7؛ رقم 13 كرر ACC-000005 مع رقم 11 (سطر 9) | مفتوحة: لا دليل سببي على 15,700؛ #266 اختيار المرتجع ليس إصلاح فقد الأصل. |
| F-08 | أرقام إقفال مضاعفة أو لا تتحدث في الجلسة (سطر 22) | لم يُحسم بعد في هذه المتابعة؛ راجع المطابقة الأصلية قبل أي ادعاء إصلاح. |
| F-09 | لا بيع آجل (سطر 38) | لم يُحسم بعد في هذه المتابعة؛ راجع المطابقة الأصلية قبل أي ادعاء إصلاح. |
| F-10 | باقي سالب مربك (سطر 38) | #242 واجهة المبلغ فقط، وليس قبولًا لكل حالات عرض العجز. |
| F-11 | رسالة نجاح البيع تختفي بسرعة (سطر 38) | #255: بقاء شاشة النجاح وبيع جديد وإعادة الطباعة اختُبرت في Chromium، دون تلويث السلة بالنقر/الباركود. |
| F-12 | غياب ترقيم الصفحات لقائمة المبيعات الطويلة؛ وقراءة ارتفع تصنيفها لمهم لتأثير على expectedCash (سطر 38) | لم يُحسم بعد في هذه المتابعة؛ راجع المطابقة الأصلية قبل أي ادعاء إصلاح. |
| F-13 | شراء غير مربوط يرفع دين المورد دون مخزون أو تحذير؛ قراءة أخرى: مقدم تقسيط 2,000 غائب من التقارير (سطر 23) | لم يُحسم بعد في هذه المتابعة؛ راجع المطابقة الأصلية قبل أي ادعاء إصلاح. |
| F-14 | لا مرتجعات مشتريات؛ قراءة أخرى: قائمة قطع غيار الصيانة فارغة (سطر 24) | لم يُحسم بعد في هذه المتابعة؛ راجع المطابقة الأصلية قبل أي ادعاء إصلاح. |
| F-15 | رسالة «عجز خزنة» مضللة (سطر 38) | لم يُحسم بعد في هذه المتابعة؛ راجع المطابقة الأصلية قبل أي ادعاء إصلاح. |
| F-16 | العملاء يُستعادون بصورة صحيحة (سطر 41) | ليست عيبًا وفق المرجع؛ لا يُغني ذلك عن الجولة الثالثة. |
| F-17 | إرجاع الوقت ستة أشهر يحيي تجربة منتهية؛ قراءة تتعلق بمنطق التفعيل أيضاً (سطر 10) | مفتوحة؛ لا قبول لمثبت متجر. |
| F-18 | إعدادات لا تثبت/لا تنعكس؛ وقراءة أخرى: انحراف رصيد مورد ديمو 1,100 (سطر 25) | لم يُحسم بعد في هذه المتابعة؛ راجع المطابقة الأصلية قبل أي ادعاء إصلاح. |
| F-19 | الأصلي: مبلغ مستلم خيالي. هذا هو F-24 في البريف فقط (سطر 11) | مفتوحة: #242 يستخدم بدائل للحفظ ومبلغًا مختلفًا عن 999,999,999؛ #268 لم يُدمج. |
| F-20 | فشل صامت عند امتلاء التخزين؛ صافي تقرير 15,800 مقابل داشبورد 15,650 (سطر 26) | TIME مثبت في الويب؛ لا يحسم الفشل الصامت عند امتلاء التخزين ولا يعيد إنتاج كل فروق الأرقام التاريخية. |
| F-21 | مكرر لـF-14 في غياب مرتجع المشتريات (سطر 24) | مكرر لشق من F-14؛ لا يُحتسب ثانية. |
| F-22 | عقد تقسيط بلا بيع/عميل مربوط؛ واسم المحل يختفي من الفاتورة بعد حفظ الإعدادات (سطر 27) | لم يُحسم بعد في هذه المتابعة؛ راجع المطابقة الأصلية قبل أي ادعاء إصلاح. |
| F-23 | (أ) إقفال 1,550 بدلاً من 6,550 بعد إيداع 5,000؛ (ب) داشبورد 709,813.40 مقابل تقارير 657,113.35 (سطر 13) | شق الإيداع: #265 مدمج وبحسب التسليم له regression؛ ليس إصلاح #229. اختلاف الرقمين التاريخيين لا يحسمه نجاح المثال الحسابي وحده. |
| F-24 | الأصلي: تكلفة مخزون صفر وخسارة تالف 50,000 دون حركة تالف، منسوبة في البلاغ للبذرة/الديمو (سطر 14) | مفتوحة؛ سبب خسارة 50,000 لم يُثبت بدفتر مصدر. |
| F-25 | ربح داشبورد 8,850 يشمل بيع ديمو 50,000 (سطر 28) | عزل الديمو الجديد في #261 لا ينظف سجلات تاريخية مختلطة. |
| F-26 | إعدادات الفاتورة بلا إشعار حفظ (سطر 38) | لم يُحسم بعد في هذه المتابعة؛ راجع المطابقة الأصلية قبل أي ادعاء إصلاح. |
| F-27 | اختيار منتج بلا تمييز بصري (سطر 38) | لم يُحسم بعد في هذه المتابعة؛ راجع المطابقة الأصلية قبل أي ادعاء إصلاح. |
| F-28 | زر مسح بيانات المتجر مدفون — وليس مسح سلة البيع (سطر 38) | لم يُحسم بعد في هذه المتابعة؛ راجع المطابقة الأصلية قبل أي ادعاء إصلاح. |
| F-29 | لا إرشاد لكاشير جديد (سطر 38) | لم يُحسم بعد في هذه المتابعة؛ راجع المطابقة الأصلية قبل أي ادعاء إصلاح. |
| F-30 | بيعتان متزامنتان تزيدان العدد من 21 إلى 22 بدلاً من 23 (سطر 15) | مفتوحة؛ تعارض #246؛ لم يثبت القفل في تطبيق Electron المعبأ. |
| F-31 | انتقال سلة بعد الخروج؛ وظهور اسم الكاشير «admin» (سطر 29) | #233 أثبت مسح السلة والخصم بين موظفين في النافذة نفسها قبل/بعد. اسم الموظف على الإيصال غير محسوم. |
| F-32 | لا بحث عميل بالاسم؛ مذكورة أيضاً ضمن أولوية الإصلاح (سطر 38) | لم يُحسم بعد في هذه المتابعة؛ راجع المطابقة الأصلية قبل أي ادعاء إصلاح. |
| F-33 | الصلاحيات سليمة بحسب إعادة التقييم التاريخية (سطر 41) | ليست عيبًا وفق المرجع؛ مصفوفة الصلاحيات المطلوبة لم تُستكمل. |

## حالة PR وCI
يشمل كل PR مفتوح في المستودع، وموجات العمل التاريخية #222–#269 ضمن اللقطة. الدلالة: ✓ نجاح، ✗ فشل، — لا نتيجة معروضة، ⊘ تخطٍّ. Frontend يشمل فحص الأنواع والاختبارات والبناء. هذه فحوص رأس PR كما يعرضها GitHub؛ ليست تلقائيًا CI على دمجه. JSON الكامل المرفق يحفظ روابط الفحوص وحالة كل مهمة.
| PR | العنوان | حالة GitHub | رأس PR | واجهة | خادم | أمن | Vercel |
|---|---|---|---|---|---|---|---|
| [#222](https://github.com/alf-2006/elahmed-retail-suite-main/pull/222) | fix(electron): shift summary counts real drawer movements | MERGED | `6acc387d` | ✓ | ✓ | ✓ | ✗ |
| [#223](https://github.com/alf-2006/elahmed-retail-suite-main/pull/223) | fix(server): atomic, audited and idempotent stock adjustment | MERGED | `abe4eebc` | ✓ | ✓ | ✓ | ✗ |
| [#224](https://github.com/alf-2006/elahmed-retail-suite-main/pull/224) | fix(reports): daily chart covers the selected period instead of a hard 30-day cap | MERGED | `ff3f7665` | ✓ | ✓ | ✓ | ✗ |
| [#225](https://github.com/alf-2006/elahmed-retail-suite-main/pull/225) | fix(reports): net margin denominator includes maintenance and other revenue | MERGED | `db45dd08` | ✓ | ✓ | ✓ | ✗ |
| [#226](https://github.com/alf-2006/elahmed-retail-suite-main/pull/226) | feat(license): 14-day trial and per-machine activation keys | MERGED | `02a349f2` | ✓ | ✓ | ✓ | ✗ |
| [#227](https://github.com/alf-2006/elahmed-retail-suite-main/pull/227) | fix(sales): منع ضياع فاتورة عند الحفظ من تبويبين معًا | MERGED | `ca24fe69` | ✓ | ✓ | ✓ | ✓ |
| [#228](https://github.com/alf-2006/elahmed-retail-suite-main/pull/228) | fix(license): منع تمديد التجربة بتأخير ساعة الجهاز | MERGED | `77e2c370` | ✓ | ✓ | ✓ | ✓ |
| [#229](https://github.com/alf-2006/elahmed-retail-suite-main/pull/229) | fix(dashboard): صافي مبيعات اليوم بتوقيت القاهرة وبعد خصم المرتجعات | MERGED | `ae614945` | ✓ | ✓ | ✓ | ✓ |
| [#230](https://github.com/alf-2006/elahmed-retail-suite-main/pull/230) | fix(pos): حد أقصى للفكة ورفض مبلغ مدفوع خيالي | MERGED | `7f8b0510` | ✓ | ✓ | ✓ | ✓ |
| [#231](https://github.com/alf-2006/elahmed-retail-suite-main/pull/231) | fix(storage): تحذير مساحة التخزين بشكل صحيح ورد فعل فوري | MERGED | `c33440d0` | ✓ | ✓ | ✓ | ✓ |
| [#232](https://github.com/alf-2006/elahmed-retail-suite-main/pull/232) | fix(pos): قفل شبكة المنتجات أثناء شاشة الدفع | MERGED | `de780549` | ✓ | ✓ | ✓ | ✓ |
| [#233](https://github.com/alf-2006/elahmed-retail-suite-main/pull/233) | fix(auth): مسح سلة البيع عند تسجيل الخروج | MERGED | `c9000f26` | ✓ | ✓ | ✓ | ✓ |
| [#234](https://github.com/alf-2006/elahmed-retail-suite-main/pull/234) | fix(installments): link contracts to CRM customers | OPEN / UNSTABLE | `400d8e05` | ✓ | ✓ | ✓ | ✗ |
| [#235](https://github.com/alf-2006/elahmed-retail-suite-main/pull/235) | fix(barcodes): support A4 and thermal label paper profiles | OPEN / UNSTABLE | `77b8d176` | ✓ | ✓ | ✓ | ✗ |
| [#236](https://github.com/alf-2006/elahmed-retail-suite-main/pull/236) | fix(purchases): review stock impact before saving invoice | MERGED | `c3189be0` | ✓ | ✓ | ✓ | ✓ |
| [#237](https://github.com/alf-2006/elahmed-retail-suite-main/pull/237) | fix(settings): leave legal suffix blank by default | MERGED | `825e601c` | ✓ | ✓ | ✓ | ✓ |
| [#238](https://github.com/alf-2006/elahmed-retail-suite-main/pull/238) | fix(shift): preserve exact close timestamp in Electron summary | MERGED | `ea706a2f` | ✓ | ✓ | ✓ | ✓ |
| [#239](https://github.com/alf-2006/elahmed-retail-suite-main/pull/239) | fix: استخدم اسم فرع عربي افتراضي للمحل الجديد | MERGED | `662de26e` | ✓ | ✓ | ✓ | ✓ |
| [#240](https://github.com/alf-2006/elahmed-retail-suite-main/pull/240) | fix(excel): map mobile price aliases and require prices | MERGED | `12de449b` | ✓ | ✓ | ✓ | ✓ |
| [#241](https://github.com/alf-2006/elahmed-retail-suite-main/pull/241) | fix: make wallet supplier customer dialogs accessible | MERGED | `996c6ebd` | ✓ | ✓ | ✓ | ✓ |
| [#242](https://github.com/alf-2006/elahmed-retail-suite-main/pull/242) | test(pos): cover absurd cash tender regression | MERGED | `8d0cf5e3` | ✓ | ✓ | ✓ | ✓ |
| [#243](https://github.com/alf-2006/elahmed-retail-suite-main/pull/243) | fix(license): block trial use during clock anomalies | OPEN / DIRTY | `a3eff4da` | ✗ | ✓ | ✓ | ✗ |
| [#244](https://github.com/alf-2006/elahmed-retail-suite-main/pull/244) | test(reports): cover inventory and damaged KPI values | OPEN / UNSTABLE | `98a27764` | ✓ | ✓ | ✓ | ✗ |
| [#245](https://github.com/alf-2006/elahmed-retail-suite-main/pull/245) | fix(auth): explain tab-scoped sign-in behavior | MERGED | `2f55d13a` | ✓ | ✓ | ✓ | ✓ |
| [#246](https://github.com/alf-2006/elahmed-retail-suite-main/pull/246) | fix: serialize browser POS checkout critical section | OPEN / DIRTY | `41f0d37a` | ✓ | ✓ | ✓ | ✗ |
| [#247](https://github.com/alf-2006/elahmed-retail-suite-main/pull/247) | fix(pos): roll back sale writes on storage quota failure | OPEN / DIRTY | `c9e47325` | ✗ | ✓ | ✓ | ✗ |
| [#248](https://github.com/alf-2006/elahmed-retail-suite-main/pull/248) | fix: إتاحة مستورد CSV من مسار المخزون القديم | OPEN / DIRTY | `9c8ec7ab` | ✓ | ✓ | ✓ | ✗ |
| [#249](https://github.com/alf-2006/elahmed-retail-suite-main/pull/249) | test(settings): verify general save persists shop data | OPEN / UNSTABLE | `855962c8` | ✓ | ✓ | ✓ | ✗ |
| [#250](https://github.com/alf-2006/elahmed-retail-suite-main/pull/250) | test(e2e): cover sequential UI sales persistence | OPEN / UNSTABLE | `1cd8a154` | ✓ | ✓ | ✓ | ✗ |
| [#251](https://github.com/alf-2006/elahmed-retail-suite-main/pull/251) | fix: توحيد مصطلحات استيراد جداول المخزون | MERGED | `bb9eb649` | ✓ | ✓ | ✓ | ✗ |
| [#252](https://github.com/alf-2006/elahmed-retail-suite-main/pull/252) | fix: distinguish purchase invoice and supplier ledger balances | MERGED | `f58395d4` | ✓ | ✓ | ✓ | ✓ |
| [#253](https://github.com/alf-2006/elahmed-retail-suite-main/pull/253) | fix: add Arabic accessible names to sales actions | MERGED | `d0547842` | ✓ | ✓ | ✓ | ✗ |
| [#254](https://github.com/alf-2006/elahmed-retail-suite-main/pull/254) | fix: compact web local-data warning (F27) | MERGED | `b4ff2bb1` | ✓ | ✓ | ✓ | ✗ |
| [#255](https://github.com/alf-2006/elahmed-retail-suite-main/pull/255) | إصلاح شاشة نجاح البيع: إعادة طباعة واضحة وبيع جديد صريح | MERGED | `4093e9f2` | ✓ | ✓ | ✓ | ✓ |
| [#256](https://github.com/alf-2006/elahmed-retail-suite-main/pull/256) | feat(purchases): add FIFO-safe supplier purchase returns | OPEN / UNSTABLE | `e6dc14c4` | ✓ | ✓ | ✓ | ✗ |
| [#257](https://github.com/alf-2006/elahmed-retail-suite-main/pull/257) | docs: add Arabic cashier guides and onboarding | OPEN / UNSTABLE | `cc3ec622` | ✓ | ✓ | ✓ | ✗ |
| [#258](https://github.com/alf-2006/elahmed-retail-suite-main/pull/258) | test: assert 58/80mm sale and repair print layouts | MERGED | `06feb14f` | ✓ | ✓ | ✓ | ✗ |
| [#259](https://github.com/alf-2006/elahmed-retail-suite-main/pull/259) | test: add truthful volume performance harness | OPEN / UNSTABLE | `68a91357` | ✓ | ✓ | ✓ | ✗ |
| [#260](https://github.com/alf-2006/elahmed-retail-suite-main/pull/260) | test: harden user backup restore regression | OPEN / UNSTABLE | `a5afe641` | ✓ | ✓ | ✓ | ✗ |
| [#261](https://github.com/alf-2006/elahmed-retail-suite-main/pull/261) | feat: add isolated safe demo POS | MERGED | `7280341c` | ✓ | ✓ | ✓ | ✗ |
| [#262](https://github.com/alf-2006/elahmed-retail-suite-main/pull/262) | test: document UI RBAC route matrix and guard coverage | MERGED | `79184d7d` | ✓ | ✓ | ✓ | ✗ |
| [#263](https://github.com/alf-2006/elahmed-retail-suite-main/pull/263) | docs(qa): سجل مطابقة حالات الاختبار الـ33 وأرقامها المتعارضة | MERGED | `27c308fc` | ✓ | ✓ | ✓ | ✗ |
| [#264](https://github.com/alf-2006/elahmed-retail-suite-main/pull/264) | fix(pos): reject combined sale lines above live inventory before any write | MERGED | `81b82f04` | ✓ | ✓ | ✓ | ✗ |
| [#265](https://github.com/alf-2006/elahmed-retail-suite-main/pull/265) | fix(shift): reconcile deposits exactly once across the closing boundary | MERGED | `0cb64438` | ✓ | ✓ | ✓ | ✗ |
| [#266](https://github.com/alf-2006/elahmed-retail-suite-main/pull/266) | fix(returns): select by sale ID and preserve historical duplicate invoice numbers | MERGED | `3fcdbb95` | ✓ | ✓ | ✓ | ✗ |
| [#267](https://github.com/alf-2006/elahmed-retail-suite-main/pull/267) | build(qa): add manual, non-release Windows installer and SQLite smoke test | MERGED | `d91b92b2` | ✓ | ✓ | ✓ | ✗ |
| [#268](https://github.com/alf-2006/elahmed-retail-suite-main/pull/268) | fix(pos): validate tender before invoice allocation and FIFO writes | OPEN / DIRTY | `983b3c00` | ✓ | ✓ | ✓ | ✗ |
| [#269](https://github.com/alf-2006/elahmed-retail-suite-main/pull/269) | fix(sales): reject unverified persistence acknowledgements (F-07) | OPEN / UNSTABLE | `9ed59c0d` | ✓ | ✓ | ✓ | ✗ |

## الخطوة التالية بالضبط — لا تنفذ قبل استئناف المستخدم
1. تحقق من الرصيد مع المستخدم، ثم اقرأ رأس `origin/main` و`qa-dec/F30` من GitHub. اعمل على فرع #246 وحده؛ لا تستخدم نسخ الدمج المؤقتة للحساب السابق.
2. قارن ثم ادمج main في فرع #246 محليًا وحل **`src/components/pos/CheckoutSidebar.tsx`** يدويًا: احتفظ بقفل التأكيد الفوري ومنع النقر المكرر، شاشة النجاح/إعادة طباعة الفاتورة نفسها، ورسالة رفض المخزون/فشل الحفظ من #255؛ واحتفظ بالتسلسل المشترك على إعادة قراءة المخزون وحفظ الفاتورة والحركات والخصم وتسجيل الدرج من #246. لا تحل باختيار أحد جانبي التعارض بالكامل.
3. افحص `CheckoutSidebarClearCart.test.tsx` حتى لو اندمج تلقائيًا. أعد اختبارات #242 و#233 و#255، وجرب بيعين متزامنين مع قياس رصيد البداية والنهاية ورقمي الفاتورتين والدرج، ثم إعادة الفتح. اختبر آخر وحدة وغياب دعم Web Locks، بالتبويبات وبـElectron المعبأ؛ Web Lock ليس معاملة SQLite. وثّق ما لم يُختبر بدل تسميته مغلقًا.
4. ارفع فرع #246 وحده. طبق التوجيه الأحدث: **حد Vercel للنشر فقط ليس مانع دمج بذاته** إذا كانت Frontend / Backend / Security خضراء وكان الفرع آمنًا ولا تعارض ولا موافقة إلزامية ناقصة. لا تتجاوز branch protection ولا تدفع؛ أي طلب مدفوع يُبلّغ حرفيًا. إن تم الدمج، تحقق من `push/main` لنفس SHA، ثم أرسل تقرير موجة منفصل.
5. بعد موجات الدمج: F-30 ثم F-07 ثم F-19/F-24 ثم F-17 وتجميع سطرَي الصنف، بقية الـ33 والـUX، ثم أداء بآلاف المنتجات وعشرات الآلاف من الفواتير ونسخ فاسدة/جزئية واستعادة وصلاحيات كل الأدوار وطباعة 58/80 مم بصريًا وإعادة الاختبارين الخاصين بـ`@page`، ثم دليل تدريب عربي/FAQ/أول يوم وتلميع الكاشير ومثبت مرقّم واختبارات كاملة. أخيرًا جدول حرجة/مصدر/regression/إعادة حرفية وحكم السعر وما ينقص 10/10 بتكلفة وأولوية. لا تعتبر أيًا من هذه المراحل منجزة هنا.
