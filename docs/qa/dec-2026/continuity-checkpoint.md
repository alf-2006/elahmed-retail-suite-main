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
