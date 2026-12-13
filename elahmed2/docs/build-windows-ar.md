# تشغيل وبناء نسخة المعمل

**تحديث M2:** هذه الصفحة فيها خطوات البناء وبروفة M1 في الوضع المؤقت. لاختبار الحفظ بعد إغلاق البرنامج ثم النسخ والاستعادة استخدم [دليل التخزين M2](storage-m2-ar.md) و[تقرير القبول الحالي](decision-m2-ar.md).

هذه التعليمات تخص `elahmed2/` على فرع التجربة، لا التطبيق الموجود في جذر المستودع. لا تُشر إلى ملف إنتاج ولا تستعمل النسخة لتسجيل معاملات محل؛ بيانات الواجهة تُنشأ من جديد لكل تشغيل.

## Windows x64

1. استخدم جهاز اختبار بحساب Windows عادي. جهّز [متطلبات Tauri 2](https://v2.tauri.app/start/prerequisites/): أدوات Visual Studio للبناء مع **Desktop development with C++** وWindows SDK، وRustup مع أداة `stable-x86_64-pc-windows-msvc`، وNode وpnpm. استعمل إصدارات التحقق المسجلة في تقرير النتائج. التطوير يحتاج WebView2 Runtime. تنزيل الأدوات والتبعيات يتطلب اتصالًا خلال البناء؛ تشغيل التطبيق بعد التثبيت لا يحتاج خادمًا.
2. افتح **Developer PowerShell** في `elahmed2` ثم شغّل:

```powershell
rustup target add x86_64-pc-windows-msvc
cargo test --locked -p elahmed-engine
cd desktop
pnpm install --frozen-lockfile
pnpm test
pnpm run typecheck
pnpm exec tauri dev
```

أغلق نافذة التطوير قبل بناء حزمة التثبيت. لإعداد حزمة تجريبية مدمج فيها React وWebView2 offline:

```powershell
# المجلد الحالي: elahmed2\desktop
pnpm exec tauri build --target x86_64-pc-windows-msvc --bundles nsis
Get-ChildItem ..\target\x86_64-pc-windows-msvc\release\bundle\nsis\*-setup.exe | Get-FileHash -Algorithm SHA256
```

لبناء **نفس نمط الاختبار `debug`** المستخدم في CI على Windows x64، يُبنى الملف التنفيذي أولًا ثم يُغلّف. لا تمرّر `--locked` عبر `pnpm` إلى Tauri؛ مرره مباشرة إلى Cargo:

```powershell
# المجلد الحالي: elahmed2
cd desktop
pnpm install --frozen-lockfile
pnpm build
cd ..
cargo test --locked --workspace --features custom-protocol
cargo build --locked -p elahmed-desktop --features custom-protocol
cd desktop
pnpm exec tauri bundle --debug --bundles nsis
Get-ChildItem ..\target\debug\bundle\nsis\*-setup.exe | Get-FileHash -Algorithm SHA256
```

لإعادة اختبار النافذة آليًا، ثبّت `tauri-driver` بالإصدار 2.2.0 وضع `msedgedriver.exe` المطابق لبناء WebView2 على `PATH`. من حساب Windows **غير مرتفع الصلاحية** شغّل `python -X utf8 tools/native_acceptance.py <المسار-الكامل-للبرنامج-المثبت> <مجلد-أدلة-جديد>` من `elahmed2`. لا تغيّر سياسة الجهاز لتشغيل الاختبار. التحقق من إصدار Windows ومكان المثبت مستقل عن اختبار جهاز المحل بلا شبكة.

التهيئة في `desktop/src-tauri/tauri.conf.json`: مثبت NSIS للمستخدم الحالي، ومعرف تطبيق منفصل، و`webviewInstallMode.type = offlineInstaller`. الهدف من تضمين WebView2 هو تثبيت النسخة على جهاز منفصل عن الإنترنت؛ لا تخلط ذلك بتوافر أدوات إنشاء المثبت offline. راجع [مرجع Tauri لمثبت Windows](https://v2.tauri.app/distribute/windows-installer/). لا مفاتيح توقيع ولا إصدار تجاري في هذا الفرع.

**اختبار Windows المطلوب فعليًا:** احفظ SHA-256 للمثبت، ثبته على Windows 10/11 نظيف، افصل الشبكة ثم افتح التطبيق، واستلم جهازين، وبع أحدهما كاش والآخر آجلًا، وحصّل على مرتين. طابق الدرج وذمة العميل مع جدول تقرير القبول، وارفض تكرار IMEI/المبلغ الزائد. أغلق التطبيق وأعد تشغيله: في **هذه النسخة الاختبارية فقط** يجب أن يظهر رصيد جديد فارغ. لا يُجعل هذا سلوك الإنتاج. سجّل النسخة وWebView2 وWindows واللقطات، ثم اختبر إزالة نسخة المعمل دون المساس بالأحمد القديم. الطباعة والنسخ والاسترداد والتوقيع ليست نتائج تلقائية لهذه البروفة.

## إعادة اختبار Linux في بيئة معزولة

تلزم مكتبات GTK3 وWebKitGTK 4.1 للتطوير، و`webkit2gtk-driver` و`xvfb` و`xauth` وD-Bus للاختبار بواجهة رسومية افتراضية. على Ubuntu 24.04 يشمل إعداد Tauri كذلك `libayatana-appindicator3-dev`, `librsvg2-dev`, `libssl-dev`, أدوات C و`pkg-config`. من داخل `elahmed2`:

```bash
(cd desktop && pnpm install --frozen-lockfile && pnpm test && pnpm build)
cargo test --locked -p elahmed-engine
cargo build --locked -p elahmed-desktop --features custom-protocol
cargo install tauri-driver --locked --version 2.2.0
xvfb-run -a -s '-screen 0 1440x1000x24' dbus-run-session -- \
  python3 tools/native_acceptance.py target/debug/elahmed-desktop /tmp/elahmed2-e2e-$(date +%s)
cargo run --locked -p elahmed-engine --example measure_slice
```

سائق WebDriver محلي ويُغلق في نهاية الاختبار؛ لا خادم Vite عند اختبار الملف المدمج. المجلد الأخير تمرّره جديدًا في كل مرة لأنه يحتفظ بالنتائج. الاختبار لا يستدعي أوامر كتابة مالية من JavaScript في الاختبار؛ الإدخال يتم بالحقول والأزرار، ثم تُقرأ الحالة من أمر Rust للمطابقة. المرجع: [Tauri WebDriver](https://v2.tauri.app/develop/tests/webdriver/).
