# checkpoint Windows QA والـinstaller — 2026-12-06

**الحالة:** نجاح QA hosted فقط، وليس قبولًا تجاريًا أو إطلاقًا للبيع.

## المصدر والتشغيل

- `main` النهائي وقت التشغيل: `3687383d7d0dc7407ab215243f513a8b59b58ff3`
- workflow: `windows-qa-installer.yml`
- run: `47652277838`
- artifact ID: `15989435559`
- artifact: [windows-qa-installer-3687383d7d0dc7407ab215243f513a8b59b58ff3](https://github.com/alf-2006/elahmed-retail-suite-main/actions/runs/47652277838/artifacts/15989435559)
- حالة run: `success`
- runner: GitHub-hosted Windows `win25-vs2026`, image `20261129.326.1`

## installer والـSHA256

- الملف: `ElAhmedRetail-QA-NOT-FOR-SALE-3.1.2-rc.1-x64-Setup.exe`
- الحجم: `112,890,040` bytes (`107.66 MiB`)
- SHA256: `c838a408285d0b74b2908b16185dc5d6479b30f1afc2a73cda9c5f3a14d3314c`
- `SHA256SUMS.txt`: تحقق محلي بـ`sha256sum --check` وأعطى `OK`.
- manifest يطابق source SHA والـrun، ويصنف الحزمة: `QA TESTING ONLY - NOT FOR SALE - UNSIGNED`.
- `signing=none` و`publish=never`، وقيمة الترخيص عشوائية مؤقتة للاختبار ولا تُسجل ولا تُعاد للاستخدام.

## smoke المثبت

نجحت الخطوات التالية على hosted Windows VM: تثبيت NSIS الصامت، تشغيل executable المثبت، `packaged=true`، سلامة قاعدة التطبيق، SQLite write/reopen integrity عبر WAL، startup migration، تحميل renderer، و`preloadIPC=pong`. استخدم البناء Electron `33.4.11` و`better-sqlite3` `12.6.2` وElectron ABI `130`.

## الحدود والحكم

هذا يثبت packaged smoke وSQLite native integrity في Windows hosted runner لهذا المصدر فقط. لا يثبت كمبيوتر متجر حقيقيًا، أو Windows ميدانيًا، أو توقيع installer، أو تحديث/توزيع إنتاجي، أو طابعة حرارية فعلية، أو تزامن SQLite متعدد الأجهزة، أو سلامة بيانات عميل حقيقية. لا يُستخدم artifact على بيانات المتجر.

لذلك تبقى بوابات Windows الحقيقي والطابعة والتزامن والسر الإنتاجي وF-07 التاريخية وF-17/F-24 ضمن حدودها مفتوحة، ويبقى الحكم التجاري: **لا يُباع**.
