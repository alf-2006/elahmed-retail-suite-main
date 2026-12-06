# نقطة حفظ إصلاح Windows QA ونتيجة المثبت — 2026-12-06

## الحكم

هذه نقطة حفظ مرحلية وليست إعلان جاهزية للبيع. الحكم التجاري العام يبقى **لا يُباع** بسبب F-07 التاريخية، F-17/F-24 وحدودهما الأصلية، بقية الحرجيات والبوابات، والطابعة الحرارية الفعلية وتزامن SQLite متعدد الأجهزة. لا يغيّر نجاح Windows hosted QA هذا الحكم.

## السبب المثبت والإصلاح

فشل Windows QA الأول في run `47630070513` على `main@447a9885` قبل بناء Electron/NSIS. التأكيد الحرفي كان فشل `HelpPage.test.tsx` في العثور على heading «قائمة فحص اليوم الأول»، وكان المصدر `GuideDocument` يقسم النص بـ`split('\\n')` ويطابق العنوان والـcheckbox والروابط على السطر الخام؛ CRLF كان يترك `\\r` ويكسر المطابقة.

الإصلاح المصدر هو تطبيع نهايات الأسطر في `src/components/help/guideParser.ts` عبر `split(/\\r\\n|\\r|\\n/)`، واستخدامه من `GuideDocument.tsx` دون تخفيف assertions أو تخطي الاختبار. أضيف regression مستقل في `src/test/components/GuideDocumentCrlf.test.ts` يغذي CRLF صراحة، ويثبت heading «قائمة فحص اليوم الأول»، **21 checkbox**، روابط متعددة، ودعم lone CR.

القبول المحلي بعد الإصلاح:

- `GuideDocumentCrlf.test.ts`: **2/2**.
- `HelpPage.test.tsx`: **2/2** مع فتح الأدلة والروابط الفعلية.
- `npm run typecheck`: أخضر.
- `npm run lint`: أخضر بلا تحذير جديد من الإصلاح.
- `npm run check:architecture`: أخضر.
- `git diff --check`: أخضر.

## بوابة GitHub والـWindows QA

دُمجت الموجات بالترتيب المعتاد:

- PR #328 للتوثيق، دُمج عند `bb9aafdc`، وCI `main` run `47633473772` أخضر.
- PR #329 لإصلاح CRLF، دُمج عند `0949b461`، وCI `main` run `47634247595` أخضر.
- Windows QA run `47634718832` على `0949b461` وصل إلى build NSIS لكنه فشل في smoke بسبب عيب harness مستقل: `electronApplication.evaluate: ReferenceError: require is not defined` عند `scripts/qa/windows-smoke.cjs:41:40`.
- PR #330 أصلح harness باستخدام require من main module داخل Electron evaluate، وأضاف regression Node `scripts/qa/windows-smoke.test.cjs`، ثم دُمج عند `fd1c55c3` بعد CI `main` run `47635964683` الأخضر.
- PR #331 أصلح فجوة الاحتفاظ: workflow كان ينشئ manifest على runner ولا يرفع artifact. أضيف رفع artifact غير موقّع لمدة 7 أيام بعد نجاح smoke/manifest، ثم دُمج عند `03cc00df` بعد CI `main` run `47637515846` الأخضر.

## النتيجة النهائية القابلة للتحقق

شُغّل `windows-qa-installer.yml` يدويًا على `main@03cc00df646fdc24142f5f1cdfa6c487f18479e3` في run `47637758940`، وكانت كل خطوات `qa-installer` ناجحة، بما فيها:

- اختبارات Node/SQLite قبل إعادة بناء Electron.
- build Electron وpreload/renderer.
- إعادة بناء `better-sqlite3` لـ Electron x64 ABI.
- بناء unsigned QA NSIS.
- تثبيت المثبت وتشغيل packaged executable في smoke على Windows hosted VM.
- فحص SQLite integrity وكتابة/إعادة فتح WAL في smoke.
- إنشاء manifest ورفع artifact.

### artifact والـhash

- رابط التشغيل: https://github.com/alf-2006/elahmed-retail-suite-main/actions/runs/47637758940
- رابط artifact: https://github.com/alf-2006/elahmed-retail-suite-main/actions/runs/47637758940/artifacts/15983230076
- اسم artifact: `windows-qa-installer-03cc00df646fdc24142f5f1cdfa6c487f18479e3`
- حجم ZIP المرفوع: **112,903,242 bytes**.
- انتهاء الاحتفاظ: `2026-12-13`.
- الملفات المرفوعة: installer، `SHA256SUMS.txt`، `qa-manifest.json`، `windows-smoke.json`، `QA-NOT-FOR-SALE.txt`.
- اسم المثبت: `ElAhmedRetail-QA-NOT-FOR-SALE-3.1.2-rc.1-x64-Setup.exe`.
- حجم المثبت داخل artifact: **112,892,299 bytes** (**107.66 MiB**).
- SHA256 المثبت، كما في `SHA256SUMS.txt` و`qa-manifest.json` وبعد `sha256sum --check` محليًا: `3e0168c39a504cb08e11d46497779e4de5ef972b47f9ff7fbafa25c542574eb2`.
- SHA256 ZIP artifact الذي سجله `upload-artifact`: `5ca033f70ce8d31b88476afd16d0ed949e4fa12408143c2ff97ddf2cd83a9903`.

التحقق المحلي بعد تنزيل ZIP عبر API نجح: ملف المثبت أعاد `OK` في `sha256sum --check`، و`qa-manifest.json` يطابق run `47637758940` وsource SHA `03cc00df`، و`windows-smoke.json` يثبت `packaged: true` و`appDatabaseIntegrity: ok` و`sqliteWriteReopenIntegrity: ok` و`runnerOS: Windows`.

## حدود لا يجوز تجاوزها

هذه نتيجة **QA غير موقّع على Windows hosted runner فقط**. لا تثبت كمبيوتر محل حقيقيًا، ولا طابعة حرارية فعلية، ولا تجربة ميدانية متعددة الأجهزة، ولا توقيعًا أو release أو صلاحية للبيع. قيمة الترخيص داخل QA عشوائية مؤقتة ولا تُعد سر إنتاج؛ تدوير `VITE_LICENSE_SECRET` الحقيقي يبقى بوابة أحمد ولا توجد قيمة إنتاجية في Git أو اللوجات.

## الخطوة التالية

الانتقال إلى F-27 ثم F-33، ثم قراءة F-13 الأولى بقبول UI مستقل، ثم F-14 مع قبول مستدعي العداد خارج journal البيع لكل من الشراء/الصيانة/المصروفات/المرتجعات، ثم F-21. يبقى الحكم التجاري **لا يُباع** حتى إغلاق الحرجيات والبوابات المطلوبة بدليل مستقل.
