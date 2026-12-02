# سياسة النسخة المحدثة: بناء QA بلا تخزين مدفوع

التشغيل اليدوي مسموح من `main` فقط. لا رفع لملف Actions، ولا release ولا tag. يُبنى EXE ويفحص مؤقتاً على Windows وتُسجل بصمته وحجمه ونتيجة smoke في ملخص المهمة؛ لا يُعد ذلك تسليم ملف قابل للتنزيل بعد انتهاء المشغّل. الأقسام أدناه تصف تصميم المراجعة الأولية؛ أي وصف تاريخي للرفع أو فرع التشغيل لا ينطبق على هذه النسخة.

# مراجعة مثبّت Windows QA — غير مخصص للبيع

هذا التغيير يضيف workflow يدويًا فقط لبناء نسخة `3.1.2-rc.1` على `windows-latest` القياسي. لا ينشئ release أو tag، ولا ينشر تحديثًا للمستخدمين، ولا يقرأ production secrets. الفرع المحلي هو `build/windows-qa-installer` داخل `/home/ubuntu/wt-installer`، وأُنشئ من لقطة `origin/main` ذات SHA `c786047db5caa5df34e4962179dc0306dbb8288b`. لا تتضمن اللقطة تلقائيًا إصلاحات موجودة فقط في أفرع أخرى أو commits أحدث.

## قيد تشغيل مهم قبل المراجعة

بحسب GitHub، يجب أن يكون تعريف workflow موجودًا في الفرع الافتراضي حتى يصبح حدث `workflow_dispatch` متاحًا بالطريقة الموثقة. وجود الملف الجديد على هذا الفرع وحده ليس ضمانًا لإمكان تشغيله من الواجهة أو API. لم أغيّر `main` أو الفرع الافتراضي، ولم أضف أي trigger بديل لتجاوز القيد. يلزم قرار منفصل من مالك المستودع بشأن إتاحة التعريف بعد مراجعته؛ لا يوجد دفع أو تشغيل آلي في هذا التغيير. [1]

بعد إتاحة التعريف بإجراء يوافق عليه المالك، يختار المالك فرع `build/windows-qa-installer` عند التشغيل اليدوي. الحارس يرفض أي مستودع آخر أو مستودع خاص أو فرع آخر، ويستخدم checkout قيمة `github.sha`، ثم يطابقها مع `git rev-parse HEAD`. لا توجد مدخلات تقبل SHA مختلفًا عن SHA الذي شغّل workflow.

## الاعتماد الفعلي على Electron ABI

في `package-lock.json`: Electron هو `33.4.11`، و`better-sqlite3` هو `12.6.2`، و`electron-builder` هو `26.18.0`، و`@electron/rebuild` هو `4.2.1`. يتطلب rebuild الأخير Node `>=22.12.0`، لذلك يستخدم workflow Node 22 بدل Node 20 الموجود في CI السابق.

`electron/db.ts` يستورد `better-sqlite3` فعليًا، و`electron/main.ts` يهيّئ قاعدة البيانات قبل إنشاء النافذة. كما يستعمله اختبار `src/test/electron/shiftSummary.test.ts`. يستثني Vite الاعتماد من bundling في main، وبالتالي لا يكفي نجاح تجميع JavaScript لإثبات أنه سيعمل في التطبيق المعبأ.

قياس Linux المحلي للثنائي المثبت أعطى Electron `33.4.11` مع Node داخلي `20.18.3` و`NODE_MODULE_VERSION=130`، بينما Node المحلي `22.23.4` له ABI `127`. هذه قياسات محلية وليست نجاحًا على Windows. توثيق Electron يؤكد اختلاف ABI والحاجة إلى إعادة بناء الوحدات الأصلية له. [2]

ينفّذ workflow `npm ci` ثم typecheck واختبارات Vitest على ABI الخاص بـNode أولًا. بعد ذلك يقرأ نسخة Electron من الاعتماد المثبت، ويعيد بناء `better-sqlite3` من المصدر للنسخة المقفلة وx64 بواسطة `electron-rebuild --force --which-module better-sqlite3 --version ... --arch x64 --build-from-source`. يظل `npmRebuild: true` و`buildDependenciesFromSource: true` في إعداد builder بمثابة حماية إضافية. لا تُستعمل cache لـnode_modules أو لثنائي native، ولا يُعاد تشغيل اختبارات Node بعد تحويله إلى ABI Electron. [3]

لا نرقّي Electron أو SQLite ولا نعدّل lockfile الملتزم به. نجاح compilation وتحميل native DLL على Windows لا يُحسم قبل التشغيل اليدوي. أي فشل native أو تحميل يمنع رفع المثبّت، ولا توجد خطوة تتجاوز الخطأ.

## NSIS وعزل النسخة التجريبية

الإعداد الأصلي `electron-builder.yml` بقي دون تغيير: هوية `com.elahmed.retail`، وNSIS assisted مع `oneClick: false` و`perMachine: false` وإمكان تغيير مجلد التثبيت، بالإضافة إلى هدف portable. في assisted mode لا تعني `perMachine: false` وحدها منع خيار التثبيت لكل المستخدمين؛ لذلك يمرر الاختبار `/currentuser` صراحة. [4]

الإعداد الجديد `electron-builder.qa.yml` يمتد من الأصل لكن يستبدل الهوية بـ`com.elahmed.retail.qa` والاسم بـ`El-Ahmed Retail Suite QA NOT FOR SALE`، واسم executable هو `ElAhmedRetailQA.exe`. الهوية المختلفة تفصل GUID الخاص بالتثبيت والترقية عن النسخة العادية، لأن GUID الافتراضي يُشتق من appId. لا يرسل هذا workflow ترقية أو update feed. [4]

يبني NSIS x64 فقط، لا portable. المثبّت unsigned، ويستخدم `asInvoker` و`allowElevation: false` و`runAfterFinish: false` ولا ينشئ اختصارات. قد تظهر تحذيرات SmartScreen؛ هذا لا يمثل توقيعًا موثوقًا أو جاهزية للبيع. تفك الحزمة ملفات `better-sqlite3` وملحقاته خارج ASAR صراحة، ويؤكد smoke test وجود `better_sqlite3.node` خارج الأرشيف.

تُضبط نسخة package إلى `3.1.2-rc.1` داخل job بواسطة `npm version --no-git-tag-version --ignore-scripts` فقط. لا commit أو tag في job. تُحقن أيضًا لافتة مرئية في HTML تقول `QA TESTING 3.1.2-rc.1 — NOT FOR SALE — نسخة اختبار فقط، ليست للبيع`. تُستعاد تعديلات مصدر الترخيص وHTML في `finally` داخل سكربت البناء؛ إجراءات تطوير المحررين وملفات تشغيلهم لا تتغير.

## الترخيص والمفاتيح

يوجد fallback تطوير ثابت في المصدر الأصلي `src/domain/licensing.ts`. لم يُعتمد باعتباره سرًا صالحًا للبيع. في بناء QA فقط يستبدل السكربت تصريح `LICENSE_SECRET` محليًا بتصريح يقرأ قيمة البيئة التي يزوّدها السكربت نفسه؛ هذا يزيل fallback الثابت من الناتج. يولّد السكربت 48 بايت عشوائية مع بادئة `QA-ONLY-` ويمررها مباشرة إلى عملية Vite الفرعية. لا يطبعها، ولا يكتبها إلى `GITHUB_ENV` أو summary أو manifest، ولا ينشئ مفاتيح تفعيل.

يفشل فحص البناء إذا وجد fallback الثابت داخل `dist`، أو إذا لم يجد القيمة العشوائية المخصصة للـQA. لا توجد `secrets.*` أو شهادات توقيع أو production environment في workflow الجديد. إذن لا يوجد سر إنتاج منشور.

**مانع بيع قائم:** تصميم HMAC الحالي يضمّن قيمة التحقق في JavaScript الخاص بالعميل؛ حتى قيمة QA العشوائية قابلة للاستخراج من الحزمة ولا تُعد سرًا محميًا. عشوائيتها وعزل appId لا يحوّلان هذا التصميم إلى حماية إنتاجية. ممنوع إعادة استخدام قيمة QA أو artifact نفسه للبيع؛ يلزم تصميم تحقق إنتاجي منفصل قبل أي إصدار تجاري. لم تُدخل هذه المهمة production secrets أو ترقّي النسخة التجارية.

## ما يفحصه runner فعلًا

بعد التعبئة يشغّل `scripts/qa/windows-smoke.cjs` المثبّت الحقيقي `/S /currentuser /D=<temp>` مع `/D` آخر وسيطة وفي مسار خالٍ من المسافات. يشترط خروجًا ناجحًا ووجود executable المتوقع؛ الفحص ليس مجرد البحث عن ملف EXE في `win-unpacked`.

يشغّل Playwright Electron **الثنائي المثبّت** مع `APPDATA` و`LOCALAPPDATA` مؤقتين داخل runner، ويتحقق أن userData يقع داخل المسار المؤقت. ينتظر نافذة التطبيق وتحميل React ولافتة QA، ويختبر preload عبر `ping → pong` و`db:getUserDataPath`. يتحقق من `app.isPackaged` والنسخة الفعلية ونسخة Electron.

داخل عملية Electron المثبتة نفسها يحمّل `better-sqlite3` من `resources/app.asar/node_modules`، ويتحقق من native binary المفرغ. يفتح قاعدة التطبيق التي أنشأها startup ويتحقق من `integrity_check` والجداول `products` و`sales` و`settings`. ثم ينشئ SQLite مستقلة داخل userData، ويجرّب WAL ومعاملة إدخال ثم إغلاقًا وإعادة فتح وقراءة ومراجعة سلامة. يراجع سجل startup لنجاح قاعدة البيانات والمهاجرة وIPC وتحميل الصفحة وغياب الأخطاء القاتلة. يسجل الإصدارات وABI وحجم native binary والنتائج في `windows-smoke.json`، لا قاعدة البيانات أو محتويات المستخدمين.

هذا **smoke test آلي على Windows VM مستضاف من GitHub فقط**. ليس اختبارًا ميدانيًا على جهاز عميل، وليس ضمانًا للطباعة أو الباركود أو USB أو ترحيل قواعد قديمة أو كل الشاشات أو سيناريوهات البيع. لا يفحص المثبّت على Windows 10/11 متعدد البيئات ولا uninstall/upgrade. أي نجاح مستقبلًا يجب وصفه بهذا النطاق فقط.

## Artifact والكلفة

الصلاحية `contents: read`، وcheckout لا يحفظ credentials. يمرر builder `--publish never` مع `publish: null`. لا توجد إجراءات release أو دفع Git أو tags أو deployment.

بعد نجاح جميع الفحوص يُقاس عدد بايتات المثبّت وحجمه MiB ويُحسب SHA256 ويُكتب `qa-manifest.json` مع SHA المصدر والفرع وrun ID/attempt وإصدارات البناء وصورة runner. يرفع Actions فقط ملف `*-Setup.exe` و`SHA256SUMS.txt` وmanifest وsmoke report و`QA-NOT-FOR-SALE.txt`. لا يرفع `win-unpacked` أو مصدرًا أو env أو DB. الاسم يتضمن SHA وrun ID/attempt؛ retention يوم واحد، ويفشل إذا بلغ المثبّت 400 MiB. حفظ outputs المحلية `release-qa/` محظور في Git عبر `.gitignore`.

المشغل القياسي في المستودع العام مجاني وفق GitHub، ولا يحتاج هذا التصميم إلى larger runner أو اشتراك جديد أو خدمة مدفوعة. **لكن التخزين له حصة وفوترة منفصلة**؛ يوم واحد وحدّ 400 MiB يحدّان الحجم ولا يضمنان عدم تجاوز إجمالي حصة الحساب. على المالك مراجعة التخزين المتراكم وميزانية الصرف الصفرية قبل التشغيل؛ لم أغير أي إعداد فوترة أو أضف طريقة دفع، ولم أحذف artifacts الآخرين. [5]

للمطابقة بعد التنزيل، يحسب المراجع `Get-FileHash <installer.exe> -Algorithm SHA256` ويطابقه مع `SHA256SUMS.txt` وmanifest ثم يراجع SHA المصدر ونتيجة smoke. SHA256 يثبت تطابق البايتات وليس هوية ناشر موثوق أو توقيعًا رقميًا. ولا يصح توقع ثنائي reproducible عبر التشغيلات لأن قيمة QA عشوائية وصورة `windows-latest` وإصدار Node 22 قد يتغيران؛ الإصدارات الفعلية تسجل في manifest.

## أدلة الفحص المحلي

توجد سجلات الفحص خارج Git داخل `/home/ubuntu/retail-audit/`:

- `windows-qa-npm-ci.log`: تثبيت lockfile في worktree مستقل.
- `windows-qa-actionlint.log`: actionlint `v1.7.12`، نتيجة `exit=0` للـworkflow الجديد فقط. [6]
- `windows-qa-static.log`: قياس ABI المحلي. اجتازت ملفات JavaScript `node --check`، وأُقر YAML وإعداد QA بواسطة schema الخاصة بـ`electron-builder` المثبت `26.18.0`.
- `windows-qa-typecheck.log` و`windows-qa-tests.log` و`windows-qa-build.log`: أدلة الفحوص المحلية؛ النتائج النهائية تُثبت في نسخة تقرير المراجعة خارج المستودع.

لم يُبنَ EXE على Windows ولم يُشغّل workflow أو يُرفع artifact في هذه الجلسة. لذلك لا يوجد حجم مثبّت Windows أو SHA256 فعليان لنعلن عنهما الآن؛ workflow سيحسبهما من الملف الحقيقي عند تشغيل المالك له، وبعد نجاح smoke فقط.

## مراجعة التغييرات قبل أي نشر

يفحص المالك `git show --stat build/windows-qa-installer` ثم الملفات الجديدة الثلاثة ضمن `scripts/qa` و`electron-builder.qa.yml` و`.github/workflows/windows-qa-installer.yml`. يجب أن يبقى `electron-builder.yml` و`.github/workflows/ci-cd.yml` وpackage/lockfile ومصدر الترخيص وHTML مطابقين للقاعدة الملتزم بها. الالتزام المحلي لا يغيّر `main` ولا يسحب تلقائيًا إصلاحات الأفرع الأخرى.

إذا لزم تعديل النسخة لاحقًا فيجب تحديث الحراس والنص المرئي والاختبار معًا؛ لا تزيل علامة NOT FOR SALE ولا تستبدل القيمة العشوائية بسر إنتاج. هذه تعليمات مراجعة، وليست تفويضًا بالدفع أو التشغيل أو النشر.

## References

[1]: https://docs.github.com/actions/managing-workflow-runs/manually-running-a-workflow "GitHub manual workflow dispatch and default branch requirement"
[2]: https://www.electronjs.org/docs/latest/tutorial/using-native-node-modules "Electron native Node modules and ABI rebuild"
[3]: https://www.electron.build/v26/docs/configuration "Electron builder native rebuild and ASAR configuration"
[4]: https://www.electron.build/v26/docs/nsis/ "Electron builder NSIS identity and assisted installer options"
[5]: https://docs.github.com/en/billing/concepts/product-billing/github-actions "GitHub Actions public runner and storage billing"
[6]: https://github.com/rhysd/actionlint "Actionlint open-source workflow static checker"

### نتائج مؤكدة في هذه الجلسة

نجح `npm run typecheck` محليًا دون أخطاء TypeScript. نجح أيضًا بناء renderer ثم Electron main وpreload بواسطة `scripts/qa/build.cjs`، وأكد الفحص الآلي وجود لافتة QA والقيمة العشوائية وغياب fallback التطوير الثابت من `dist`. أُعيدت package/lockfile وHTML ومصدر الترخيص إلى لقطة القاعدة بعد الفحص؛ `git diff --exit-code` للملفات المحمية أعطى صفرًا.

ثُبتت Actions الجديدة على SHAs كاملة جرى التحقق منها من tags العامة الرسمية بـ`git ls-remote`: checkout `11d5960a326750d5838078e36cf38b85af677262`، setup-node `49933ea5288caeca8642d1e84afbd3f7d6820020`، upload-artifact `ea165f8d65b6e75b540449e92b4886f43607fa02`. اجتاز workflow فحص actionlint مجددًا بعد التثبيت. لم يُعدَّل workflow السابق.

اكتملت اختبارات Vitest المحلية بنجاح: **168 ملفًا و1043 اختبارًا**، وexit code صفر. زمن التشغيل المسجل `408.40s`. شملت المجموعة اختبار SQLite الخاص بـ`shiftSummary` على ABI Node المحلي. هذا يثبت فحوص هذه اللقطة على Linux فقط؛ لا يحل محل إعادة بناء native dependency لبيئة Windows أو اختبار المثبّت والتطبيق المثبت المخطط له في workflow.
