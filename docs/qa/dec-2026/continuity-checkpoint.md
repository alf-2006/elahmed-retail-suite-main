# نقطة استمرارية — 2026-12-07 17:19 EET

- آخر commit مرفوع: `6b15178` (PR #409 المدموج)؛ إصلاح F17 التالي قيد الحفظ الآن.
- آخر main مؤكد قبل هذا الإصلاح: `9216196762fb482e0e27281391cc7040382d40d7`، CI الرئيسي `47848599508` ناجح.
- QA #62: run `47850908433` على ذلك الرأس؛ smoke ناجح، critical harness فشل، provenance/رفع المثبت متخطّيان، ولا توجد installer SHA.
- الدليل الحرفي: F30 complete، F24 complete، F19 void/return IPC complete؛ F17 فشل قبل الترخيص عند انتظار رابط نقطة البيع بعد restart، لأن جلسة Electron لم تُعد مصادقتها.
- الحالة التجارية: `لا يُباع`.
- F17: مفتوحة؛ الإصلاح الذري هو إعادة setup/login صريحة بعد restart مع regression.
- F30/F24/F19: جزئية فقط؛ لا إغلاق بلا smoke + provenance + installer SHA والسيناريو الكامل.
- F07: محاولة raw trace فقط، بلا أثر تاريخي يثبت خسارة 15,700 أو duplicate invoices.
- الخطوة التالية الدقيقة: PR/CI للرأس الجديد، دمج بعد خضرة checks، CI main، ثم Windows QA جديد؛ أولوية F17، ولا يبدأ نطاق غير حرج إذا اقترب Daily refresh من الصفر.
