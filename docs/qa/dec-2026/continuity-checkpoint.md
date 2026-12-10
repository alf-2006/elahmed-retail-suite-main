# نقطة استمرارية — 2026-12-07 17:19 EET

- آخر main مؤكد قبل إصلاح F17: `9216196762fb482e0e27281391cc7040382d40d7`؛ إصلاح F17 الحالي مرفوع على الرأس `3d939ba` في PR #410.
- آخر main مؤكد قبل هذا الإصلاح: `9216196762fb482e0e27281391cc7040382d40d7`، CI الرئيسي `47848599508` ناجح.
- QA #62: run `47850908433` على ذلك الرأس؛ smoke ناجح، critical harness فشل، provenance/رفع المثبت متخطّيان، ولا توجد installer SHA.
- الدليل الحرفي: F30 complete، F24 complete، F19 void/return IPC complete؛ F17 فشل قبل الترخيص عند انتظار رابط نقطة البيع بعد restart، لأن جلسة Electron لم تُعد مصادقتها.
- الحالة التجارية: `لا يُباع`.
- F17: مفتوحة؛ الإصلاح الذري هو إعادة setup/login صريحة بعد restart مع regression.
- F30/F24/F19: جزئية فقط؛ لا إغلاق بلا smoke + provenance + installer SHA والسيناريو الكامل.
- F07: محاولة raw trace فقط، بلا أثر تاريخي يثبت خسارة 15,700 أو duplicate invoices.
- الخطوة التالية الدقيقة: PR/CI للرأس الجديد، دمج بعد خضرة checks، CI main، ثم Windows QA جديد؛ أولوية F17، ولا يبدأ نطاق غير حرج إذا اقترب Daily refresh من الصفر.


## ملحق استمرارية — 2026-12-08 00:22 EET

- PR #415: دُمج عند `main@9338bf92bea170c600dde3b296b1cbe071a0a16a`؛ CI الرئيسي `47877784372` أخضر.
- QA #68: run `47878536200` على `9338bf9`؛ smoke نجح، F30/F24/F19 اكتملت، و`F17-expired-license-message-visible` نجحت، لكن فشل harness عند محاولة إعادة استخدام زر PaymentStep بعد أن أعاد التطبيق الحالة إلى cart. provenance ورفع المثبت متخطّيان، ولا SHA للمثبت.
- PR #416: إصلاح harness بإعادة فتح PaymentStep عبر UI قبل rollback؛ regression `node --test scripts/qa/windows-critical.test.cjs` = 7/7، و`npm run typecheck` و`git diff --check` ناجحة. دُمج عند `main@a0d9073a5f36b6aa7c3e5220d37c7dee7404e8e0`.
- CI الرئيسي بعد #416: run `47929597750` أخضر؛ Frontend/Backend/Security ناجحة، والنشر الفعلي متخطٍ/غير حاجب.
- QA #69: run `47930227912` على `a0d9073a` أخضر كاملًا؛ smoke وcritical وprovenance ورفع المثبت نجحت. artifact installer: `windows-qa-installer-a0d9073a5f36b6aa7c3e5220d37c7dee7404e8e0`, الحجم `112908976`، digest الأرشيف `sha256:2fe5d8e5d26fdced4f29a036bb904535b1f37a7d924b19487a4cc7759067a4b3`. artifact diagnostics digest `sha256:adedb4f4428ae5e4aa2acdb3803d4eae0933ed53537c948928e500fd8607780d`.
- installer SHA256 الفعلي من `qa-manifest.json` و`SHA256SUMS.txt`، والتحقق المحلي: `55e111f841d12b0840cdc8984302dbe61c3bb71234b2d135bff9288663a22fc3`، الاسم `ElAhmedRetail-QA-NOT-FOR-SALE-3.1.2-rc.1-x64-Setup.exe`، الحجم `112893229` بايت. هذا مثبت unsigned وNOT FOR SALE، وليس قبول متجر.
- F30: `passed` في packaged؛ same-userData second launch guarded، وdistinct sessions لكل منها sale/cash مستقلين (`sale-a`,`sale-b`, sales 1/cash 20). الحد الصريح: ليست مزامنة متعددة الأجهزة/متجر حقيقي.
- F24: `passed` في packaged؛ product quantity `0`، الدفعات FIFO بــ`remainingQty:0`، damage quantity `2` وestimatedLoss `240`، مع movements sale `-3` وmanual adjustment `-2`. لا يعيد بناء حادثة historical `50,000`.
- F19: `passed` في packaged؛ imaginary tender مرفوض وconfirmationDisabled، بيع cash صالح، `F19-void-ipc:complete` و`F19-return-ipc:complete`، وrows void/return/tender موجودة. لا يثبت الواقعة التاريخية دون raw records.
- F17: `passed` في packaged عبر PaymentStep UI؛ `F17-expired-license-message-visible` و`F17-rollback-payment-step-reopen` و`F17-rollback-license-message-visible` مكتملة، والرسالتان: «لا يمكن إتمام البيع قبل التحقق من الترخيص أو تفعيل النسخة. بقيت المسودة دون تغيير.»، مع بقاء sales count دون تغيير. OS wall-clock mutation وproduction secret خارج البوابة.
- F07: `attempted` فقط؛ trace وجد `ACC-000001` الحالي، ولم يجد `ACC-000005` أو drawer movements. لا يوجد raw evidence يثبت فقد `15,700` أو duplicate invoices.
- الحكم التجاري: `لا يُباع`؛ لا توجد لغة قبول تتجاوز hosted unsigned QA. البوابات المفتوحة: متجر Windows حقيقي، توقيع، طابعة حرارية/A4، مزامنة أجهزة حقيقية، تدوير `VITE_LICENSE_SECRET` خارج Git، تدريب ميداني، وraw historical trace لـF07.
- الخطوة التالية الدقيقة: حفظ هذا الملحق عبر PR توثيقي إن أمكن، ثم البقاء على المسار الحرج فقط؛ لا إغلاق رسمي لـF07، ولا قبول تجاري لأي من الحرجيات دون شروط الأدلة الخارجية المذكورة.

## ملحق استمرارية — 2026-12-08 00:31 EET

- PR #417 التوثيقي دُمج عند `main@4f7c5e6adad17f2f80fd3f2aa39b5f849bbb46ab` بعد خضرة الفحوص.
- CI الرئيسي الناتج `47934171388` أخضر: Frontend وBackend وSecurity وDeploy Production check ناجحة، وDeploy Staging متخطٍ. لا يغيّر ذلك حدود QA المعبأ أو البوابات الخارجية.
- آخر نقطة توقف الدقيقة: QA packaged الأخضر الكامل هو run `47930227912` على `a0d9073a`; لا تعاد إعادته بلا تغيير مصدر مميز. الخطوة التالية هي حسم الأدلة الخارجية وF07 الخام أو إبقاؤها مفتوحة، ثم التقرير النهائي فقط بعد استيفاء حدود البيع.


## ملحق استمرارية — 2026-12-08 02:07 EET

- PR #419 دُمج عند `main@b1e2781aefb7713d28e0800992d2e4e0c8cd81b0`، وPRs المفتوحة = صفر.
- Main CI run `47949941063` على ذلك الرأس = **Success**. Frontend/Backend/Security/Unit/Build/Artifact upload نجحت؛ Deploy Production نجح كفحص مع تخطي النشر لغياب `PROD_HOST/PROD_USER/PROD_SSH_KEY`، وDeploy Staging متخطٍ. تحذير Node 20 deprecation annotation لا يفشل التشغيل.
- إصلاح إعداد Vitest موثق في PR #419: `path.resolve(__dirname, "./src/test/setup.ts")`. النتيجة المحلية النهائية 256/256 suite و1,554/1,554 test، critical regression 7/7، typecheck/lint/architecture/contract ناجحة.
- الكاشير: مسارات المستخدم العربي الموجودة والقابلة للمراجعة هي `docs/guide/README.md` و`docs/guide/first-day-checklist.md` و`docs/guide/faq-troubleshooting.md` و`docs/guide/shopkeeper-handbook.md` و`docs/guide/operations-backup-license-ar.md`، مع `src/components/pos/CashierOnboarding.tsx` واختبارات `CashierOnboarding.test.tsx` و`HelpPage.test.tsx`. هذا يثبت UX/doc Web/local فقط؛ التدريب الميداني وهوية الكاشير على طابعة فعلية ما زالا مفتوحين.
- backup الجولة الثالثة: لا يُسجل تشغيل Node الفاشل كنجاح/فشل backup. الدليل السابق الصحيح: `final-audit-report-ar.md` عند السطر 127 و`findings-register.md` عند السطر 292؛ Electron 33.4.11 بعد ABI rebuild، `scripts/qa-backup-electron.cjs` عبر Electron، 6/6 حالات على 51 جدولًا، healthy SHA `dce370fecd9f4d85f2ff33329cb52a788583ab46f8acdf6c7e3541d8893b2b02` وrollback SHA `a66265591d0261fa6dfd6d3e13f01cf5548b0ed41870ccdd9e22890b5c08b5a0`. الحد: local Electron/SQLite، لا Windows متجر.
- تغيير مصدر مميز جديد: تم رفع `package.json` و`package-lock.json` إلى الإصدار `3.1.3`. الخطوة التالية الدقيقة: commit/push/PR، خضرة checks، merge إلى main، main CI، ثم تشغيل Windows QA workflow مرة واحدة فقط لإنتاج installer `3.1.3` unsigned/NOT FOR SALE وتسجيل manifest/installer SHA/archive digest.
- الحكم التجاري: **لا يُباع**. F-07 وF-17 وF-24 مفتوحة حرجة؛ F-19 وF-30 جزئية؛ البوابات الخارجية والتوقيع والطابعة والمزامنة والـsecret rotation والتدريب الميداني مفتوحة.


## checkpoint — 2026-12-09 01:33 EET

- PR #421 (`b1671e3`) دُمج عند `main@ce380a1`؛ Main CI `48175757336` Success.
- QA `48176527648` على `ce380a1`: smoke نجح، critical علق عند `F30-separate-store-open` وانتهى cancelled بحد 45 دقيقة؛ لا provenance/SHA.
- PR #422 (`21acb68`) أضاف bounded F30 probe وتسجيل blocked/partial؛ regression 7/7، typecheck/lint خضراء. دُمج عند `main@5b488d0`؛ Main CI `48185352523` Success.
- QA `48186057535` على `5b488d0`: Success كامل خلال 5m45s؛ smoke وcritical وprovenance/upload نجحت. F30/F24/F19/F17 وصلت إلى evidence packaged، وF07 attempted بلا raw historical proof.
- diagnostics artifact ID `16228593984`، digest `sha256:5177345d70c1a9c649bf14cfda3e60d39f8fa5ba100ad1c4837135bfcaede426`. installer artifact ID `16228479106`، digest `sha256:726e8647a57d0939ca4ebbe2e35e2d9990fdca025b82301c5e6381573e6e4978`؛ تنزيل ZIP فشل مرتين بـ`unexpected EOF`، لذلك لا installer SHA قابلة لإعادة الحساب.
- الحكم التجاري: **لا يُباع**. الخطوة التالية الدقيقة: توثيق هذه النتائج في PR توثيقي مستقل، ثم تقرير حالة الحرجيات والبوابات الخارجية؛ لا إعادة QA دون سبب مصدر مميز.


## ملحق استمرارية — 2026-12-10 02:31 EET

- PR #426 (`f72a45a`) دُمج عند `main@57dfc4e`؛ Main CI `48426161190` Success. QA `48426928539` فشل زمنيًا: F30 separate-store بقي حيًا حتى حد 45 دقيقة، ثم ظهر F19 click timeout؛ diagnostics محفوظ، ولا provenance/SHA.
- PR #427 (`a9b6991`) أصلح السبب الجذري في harness: cancellation حقيقي لـ`withTimeout`، bounded close، وkill للـElectron child. regression `windows-critical.test.cjs` = 7/7. دُمج عند `main@871e67e834697c1545f77b4b546345b15e650f0d`؛ Main CI `48436262454` Success.
- QA packaged النهائي `48436958751` على `871e67e` = **Success** خلال 10m42s. Smoke وcritical وprovenance ورفع artifacts كلها Success. F30 = blocked/partial مع separate-store business assertions غير منفذة. F24 = passed synthetic FIFO/damage. F19 = passed PaymentStep tender ثم sale/void/return مع handler complete traces. F17 = passed expiry وclock rollback ضمن hosted packaged scope. F07 = attempted فقط، بلا raw historical proof لفقد 15,700 أو duplicate invoices.
- installer artifact ID `16348954566`، archive size `112909448` bytes، archive digest `sha256:b6fb74fc91e8f23b136a92563c532994049ffc18d532a9e8eea7ffb2da034b34`. diagnostics artifact ID `16348384806`، الحجم `5693` bytes، digest `sha256:5d21d695abf3d924b28ba8ecbc77ec9ce462a9179351cb2403f71c6f05f66e6c`.
- مسار `gh run download` فشل بـ`unexpected EOF`. مسار GitHub artifact API البديل نجح، و`unzip -t` سليم. المثبت `ElAhmedRetail-QA-NOT-FOR-SALE-3.1.3-rc.1-x64-Setup.exe`، الحجم `112893575` bytes، installer SHA256 `f4a36a74f1033813ef95d21668b9741c7a80abbb5f76586b50602e85b4c81f0a`، وطابق `qa-manifest.json` و`SHA256SUMS.txt`. لا تُخلط هذه SHA مع archive digest.
- الحكم التجاري: **لا يُباع**. F-07 مفتوحة حرجة. F-17/F-19/F-24/F-30 مثبتة فقط داخل hosted/unsigned scope وحدودها. البوابات المفتوحة: Windows متجر حقيقي، توقيع، طابعة حرارية/A4، مزامنة أجهزة حقيقية، تدوير `VITE_LICENSE_SECRET`، تدريب ميداني، وraw trace التاريخي لـF-07.
- الخطوة التالية الدقيقة: لا تعاد QA بلا source/harness change مميز. يلزم مسار مستقل لـF30 أو توثيق حظر boundary كقيد، وإثبات تاريخي مستقل لـF07، مع إبقاء الحكم وعدم إعلان قبول تجاري.


## ملحق استمرارية — ما بعد PR #428 — 2026-12-10

- الحالة المؤكدة: لا PRs مفتوحة، و`main@3d5106fb30fdfa7195f626af7277fe79a6985c0d` هو الرأس الحالي. PR #428 مدمج، وMain CI `48442271444` Success.
- وظائف Main CI الناجحة: Backend Tests، Frontend typecheck/lint/unit/build وartifact upload، Security Audit، وDeploy Production كفحص. Deploy Staging متخطٍ. تحذير Node 20 annotation غير حاجب.
- الحكم: **لا يُباع**. F-07 مفتوحة حرجة. F-30 جزئية/محظورة. F-17/F-19/F-24 مثبتة فقط ضمن hosted/unsigned scope.
- الخطوة التالية بعد حفظ هذا checkpoint: بحث تاريخي مستقل لـF-07 بأوامر ونطاقات ونتائج محفوظة، ثم مقاربة F-30 مستقلة لتنفيذ separate-store business assertions أو توثيق boundary وقيد المنتج بدليل trace. لا إعادة Windows QA بلا source/harness change مميز.
- البوابات المفتوحة: Windows متجر حقيقي، توقيع المثبت، طابعة حرارية 58/80 وA4، مزامنة أجهزة/متاجر حقيقية، تدوير `VITE_LICENSE_SECRET` خارج Git، تدريب الكاشير الميداني، والأثر الخام التاريخي لـF-07.


## ملحق استمرارية — بحث F-07 التاريخي — 2026-12-11 00:09 EET

- الرأس الذي بُحث: `main@9bf23d218c5098095053a580c6fe2274a9e37907`، بعد `git fetch origin main --prune`؛ لا تغييرات محلية قبل هذه الخطوة.
- أُنشئ `docs/qa/dec-2026/f07-historical-search-20261210.md` كسجل tracked للأوامر exact، والنطاق، والنتائج، وبصمات السجلات المؤقتة.
- نتيجة البحث: توجد raw synthetic evidence في `f07-value` و`f07-move` و`f07-desktop`؛ لا توجد في refs المفحوصة raw customer/store trace مستقل يثبت الواقعة التاريخية أو يربط فقد `15,700` وduplicate invoice بتاريخ/قاعدة متجر حقيقية.
- الحكم: **F-07 لا تُغلق**. الأثر الموجود يثبت mechanism في synthetic baseline/candidate فقط، ولا يجوز عرضه كإثبات للحادثة الأصلية.
- الخطوة التالية الدقيقة: commit/push/PR توثيقي صغير لهذا الملف وcheckpoint، انتظار Head CI الأخضر، الدمج، ثم تسجيل Main CI على merge SHA قبل أي إعادة تنفيذ أو QA.
- الحكم التجاري العام: **لا يُباع**؛ لا تبدأ QA ثقيلة قبل حفظ هذا checkpoint واعتماد PR التوثيقي.

## ملحق استمرارية — بعد PR #430 — 2026-12-11 00:18 EET

- PR #430 التوثيقي دُمج عند `main@86fa3f5c7ad07f73ad8afcd78dd59b54ccdb35f1` بعد خضرة فحوص الرأس: Frontend وBackend وSecurity وVercel ناجحة، وDeploy Production/Staging متخطّيان.
- Main CI بعد الدمج هو run `48660182588` وانتهى **Success**. Frontend وBackend وSecurity وDeploy Production check نجحت، وDeploy Staging متخطٍ. تحذير Node.js 20 annotation غير حاجب.
- سجل بحث F-07 أصبح tracked في `docs/qa/dec-2026/f07-historical-search-20261210.md`. النتيجة ثابتة: raw synthetic mechanism evidence موجود، ولا يوجد raw customer/store trace تاريخي مستقل يثبت حادثة `15,700` أو duplicate invoice.
- الحكم التجاري: **لا يُباع**. لا تُغلق F-07، ولا يبدأ تشغيل packaged جديد قبل تغيير harness/source مميز وخطوة checkpoint محفوظة.
- الخطوة التالية الدقيقة: مراجعة وتوسيع harness المعبأ لتسجيل raw DB trace قابل للمراجعة في F-07، مع regression، ثم PR/CI وWindows QA واحد؛ بعدها يُقيّم مسار F-30 المستقل.

## ملحق استمرارية — QA raw F-07 بعد PR #432 — 2026-12-11 00:51 EET

- PR #432 دُمج عند `main@2b8af07c3678db9e165d40ea1e6f175bbe3e43db` بعد regression `windows-critical.test.cjs` = 8/8 وفحوص الرأس الخضراء. Main CI `48663307136` انتهى **Success**.
- Windows QA `48664053394` على هذا الرأس انتهى **Success** خلال 9m24s. Smoke وcritical وprovenance ورفع installer كلها نجحت. هذا hosted Windows unsigned QA فقط، وليس قبول متجر أو بيعًا.
- artifacts: installer `windows-qa-installer-2b8af07c3678db9e165d40ea1e6f175bbe3e43db`، ID `16463003768`، archive size `112913102` bytes، archive digest `sha256:2e9fa328394a1844e00354cdeba9e217adb6aca953250f625105001a59594c06`. diagnostics `windows-qa-startup-diagnostics-2b8af07c3678db9e165d40ea1e6f175bbe3e43db`، ID `16462699418`، archive digest `sha256:99d30fa3ad2f8f99bade9a5c75f3b40c33eb06692c9c115c908314d961e3e965`. فحص `unzip -t` وcentral directory نجحا لكلا الأرشيفين.
- installer `ElAhmedRetail-QA-NOT-FOR-SALE-3.1.3-rc.1-x64-Setup.exe` حجمه `112893031` bytes. installer SHA256 المعاد حسابها محليًا هي `1d643db7899eab05a2fd304869335075cae851a6d850d440eb6ee34dbcfb53d6`، وطابقت `qa-manifest.json` و`SHA256SUMS.txt`. هذه SHA للمثبت وليست digest للأرشيف.
- F-30: **blocked**. `F30-same-userData-second-launch` انتهى `status:0`، لكن `F30-separate-store-open` انتهى timeout بعد `30000ms` ثم `F30-separate-store-open-blocked`. لم تُنفذ business assertions للجلستين المنفصلتين.
- F-24: **passed** ضمن current packaged FIFO/damage evidence: quantity `0`، remainingQty للدفعتين `0`، damage quantity `2` وestimatedLoss `240`. لا يعيد هذا بناء حادثة `50,000` التاريخية.
- F-19: **passed** ضمن packaged PaymentStep: tender الخيالي رُفض برسالة `الفكة أكبر من 100,000 ج.م — راجع المبلغ المدفوع`، `confirmationDisabled=true`، ثم sale `ACC-000001` وvoid وreturn و`tender` rows مكتملة. الحدود التاريخية ما زالت قائمة.
- F-17: **passed** ضمن packaged scope: expired وclock rollback رُفضا مع بقاء draft/sales count دون تغيير. OS wall-clock mutation وproduction license secret خارج الدليل.
- F-07: **attempted** فقط. `ACC-000001` الحالي وُجد بقيمة `100`، ولم يوجد `ACC-000005` أو drawer movement matching. raw snapshot `f07-raw-snapshot.json` قرأ SQLite read-only، وسجل الجداول والـschema والصفوف المحدودة. هذا يثبت حالة QA الحالية ولا يثبت raw customer/store trace للحادثة التاريخية أو فقد `15,700` أو duplicate invoice.
- الحكم التجاري: **لا يُباع**. F-07 مفتوحة حرجة. F-30 محظورة قبل assertions المنفصلة. F-17/F-19/F-24 مثبتة فقط ضمن hosted/unsigned packaged scope. البوابات الخارجية باقية: Windows متجر حقيقي، التوقيع، الطابعات، مزامنة أجهزة/متاجر حقيقية، تدوير `VITE_LICENSE_SECRET`، التدريب الميداني، وraw historical trace لـF-07.
- الخطوة التالية الدقيقة: حفظ هذا checkpoint عبر PR ثم تصميم مقاربة F-30 مستقلة ومميزة لا تتجاوز production single-instance guard؛ لا إعادة QA بلا harness/source change مميز.

## ملحق QA `48669399160` بعد PR #434 — 2026-12-11

دُمج PR #434 عند `main@5cfc286d068a81d4701e80902a32b9b9ade6ae33`. انتهى Main CI `48668887345` على رأس الدمج بنجاح. شُغّل Windows QA `48669399160` على `refs/heads/main` ونجحت خطوات smoke وcritical وprovenance ورفع المثبت خلال 9m38s.

- diagnostics artifact: ID `16467790634`، الحجم `9832` bytes، archive digest `sha256:32ee16f541eb6befc4c00d79dbd4837a074c1f5cba05af9039bfbe300fcce8ee`.
- installer artifact: ID `16467835512`، الحجم `112913407` bytes، archive digest `sha256:f1f6825d737e8702bd19be47de177867c8f73574bb1f260d8e244444a429ce94`.
- `unzip -t` والـcentral directory سليمَان. المثبت المستخرج `ElAhmedRetail-QA-NOT-FOR-SALE-3.1.3-rc.1-x64-Setup.exe` حجمه `112893330` bytes.
- installer SHA256 المعاد حسابها محليًا `360316fa66542a3dda58ad8ec73564f445453d9e6245af8fe0376500c56e7e96` وطابقت `qa-manifest.json` و`SHA256SUMS.txt`. هذه حزمة `UNSIGNED` و`NOT FOR SALE`؛ archive digest ليس installer SHA.

`windows-critical.json` يسجل F-30 بحالة `executed` وبنمط `sequential-full-kill`. بعد إغلاق primary بالكامل اكتملت جلسة store A مع `saleA.ok=true` و`saleId=qa-critical-f30-sale-a` و`dbA=[{sales:1,cash:20}]`. أُغلقت A، ثم اكتملت جلسة store B مع `saleB.ok=true` و`saleId=qa-critical-f30-sale-b` و`dbB=[{sales:1,cash:20}]`. يسجل trace `F30-sequential-store-a-business-complete` و`F30-sequential-store-b-business-complete` ثم `F30-phase:complete`، مع `process-exit.code=0` لكل جلسة.

تصنيف F-30: **دليل packaged sequential ناجح ضمن حدوده**. يثبت متجرين محليين منفصلين بعد full-kill، ولا يثبت مزامنة قاعدة مشتركة أو مزامنة أجهزة/متاجر حقيقية. ظل same-userData second launch محميًا بقفل single-instance الإنتاجي. لا يُستخدم هذا الدليل لإعلان قبول تجاري.

F-24 نجحت داخل الدفتر المعبأ الحالي: product quantity `0`، و`remainingQty=0` للدفعتين، وحركة البيع `-3` وحركة التلف `-2`، وdamage quantity `2` و`estimatedLoss=240`. هذه synthetic/current ledger ولا تعيد بناء حادثة `50000` التاريخية. F-19 نجحت مراحل PaymentStep المعبأة: imaginary tender رُفض برسالة `الفكة أكبر من 100,000 ج.م — راجع المبلغ المدفوع` مع `confirmationDisabled=true` وبدون sale persisted، ثم اكتمل البيع النقدي وvoid وreturn، وسجل trace `F19-void-ipc:complete` و`F19-return-ipc:complete`. F-17 نجحت ضمن hosted packaged scope في رفض expiry وclock rollback مع بقاء المسودة دون تغيير؛ تغيير ساعة Windows فعليًا وترخيص production secret خارج Git ما زالا بوابتين خارجيتين.

بقيت F-07 بحالة `attempted`. قرأ المسار المعبأ قاعدة SQLite read-only وسجل schema وأسماء الجداول وrow counts؛ snapshot الحالي يحتوي `sales=2` و`sale_items=2` و`safe_transactions=2` و`stock_movements=3` و`audit_logs=2` و`products=3` و`product_batches=5` و`damaged_items=1` و`return_records=1` و`shift_closings=0`. وجد trace `ACC-000001` الحالي، ولم يجد `ACC-000005` أو drawer movements تاريخية. لا يظهر raw evidence يثبت فقد `15700` أو duplicate invoices، لذلك F-07 مفتوحة حرجة.

الحكم التجاري **لا يُباع**. F-30 لديها packaged sequential evidence ناجحة بحدودها المعلنة، وF-17/F-19/F-24 مثبتة ضمن hosted/unsigned scope، بينما F-07 مفتوحة. البوابات الخارجية المفتوحة: Windows متجر حقيقي، توقيع المثبت، طابعة حرارية 58/80 وA4، مزامنة أجهزة/متاجر حقيقية، تدوير `VITE_LICENSE_SECRET` خارج Git، تدريب الكاشير الميداني، والأثر الخام التاريخي لـF-07. الخطوة التالية هي دفع هذا الملحق عبر PR توثيقي صغير ثم تسجيل Main CI على SHA الدمج. لا تُعاد Windows QA بلا source/harness change مميز.
