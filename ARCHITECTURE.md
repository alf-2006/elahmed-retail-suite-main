# بنية ElAhmed Retail Suite

هذا الملف يوضح حدود الطبقات ومكان إضافة التغييرات الجديدة. الهدف هو إبقاء الحسابات وقواعد العمل مستقلة عن React والتخزين، وفصل واجهات المستخدم عن محركات التخزين والاتصال.

## خريطة الطبقات

| الطبقة | المسار | المسؤولية | ما يجب ألا تعتمد عليه |
|---|---|---|---|
| الحسابات وقواعد العمل | `src/domain/` و`src/domain/calculations/` | حساب المال والهامش، تجميع تقارير المبيعات، FIFO، التحقق من البيع والمخزون والخصومات والمرتجعات | React، الصفحات، مكونات الواجهة، localStorage، SQLite، HTTP |
| واجهة المستخدم وتجربة الاستخدام | `src/pages/`, `src/components/`, `src/layouts/`, `src/contexts/`, `src/hooks/` | العرض والتفاعل والنماذج والتنقل وإمكانية الاستخدام | SQL أو تفاصيل Electron مباشرة؛ تستخدم الخدمات وواجهات البيانات |
| تنسيق حالات الاستخدام | `src/services/` | ربط قواعد المجال بالمستودعات، مثل إتمام البيع أو الطباعة أو النسخ الاحتياطي | تفاصيل JSX والعرض داخل الصفحات |
| منافذ البيانات ومهايئاتها | `src/data/`, `src/repositories/`, `src/lib/electronDataBridge.ts`, `src/lib/repoAbstraction.ts` | قراءة/كتابة البيانات، والتبديل بين التخزين المحلي وElectron/HTTP | قواعد العرض وقرارات CSS |
| خلفية سطح المكتب | `electron/` | عملية Electron الرئيسية، IPC، SQLite، ترحيلات قاعدة البيانات | React renderer مباشرةً؛ التواصل عبر preload/IPC |
| خادم API الاختياري | `server/` | Express، التحقق، المسارات والخدمات وقاعدة PostgreSQL/Prisma | واجهة React مباشرةً؛ التواصل عبر API client |

## مسارات الحسابات النقية

- `src/domain/calculations/money.ts`: تحويل العملات إلى وحدات صحيحة بالسنت، والجمع والطرح والضرب وحساب الهامش.
- `src/domain/calculations/salesAnalytics.ts`: تصفية المبيعات الملغاة وتجميع مؤشرات وتقارير المبيعات ونطاق التاريخ.
- `src/domain/calculations/fifo.ts`: توزيع الكمية على الدفعات بطريقة FIFO وتثبيت الخصم، كدوال نقية تستقبل الدفعات ولا تقرأ التخزين.
- `src/domain/sale.ts`, `stock.ts`, `discount.ts`, `returns.ts`, `pricing.ts`: قواعد الأعمال الخاصة بعمليات المتجر.
- `src/domain/batchLogic.ts`: واجهة نقية تعيد تصدير حسابات FIFO فقط؛ لا تستورد أي طبقة بيانات.
- `src/domain/machineIdentity.ts`: منفذ (port) لهوية الجهاز؛ يُسجّل مزوّده من طبقة البيانات، فلا يلمس المجال المتصفح.
- `src/domain/calculations/index.ts`: نقطة تصدير موحدة للحسابات. استخدمها أو استورد الوحدة المحددة مباشرةً.

## محولات الطبقات (Adapters)

- `src/services/batchService.ts`: يقرأ/يكتب الدفعات عبر `src/data/batchesData.ts` ثم يفوّض الحساب إلى `domain/calculations/fifo.ts`. استخدمه بدل استدعاء التخزين من داخل منطق الأعمال.
- `src/data/machineId.ts`: يقرأ/ينشئ معرّف الجهاز في localStorage ويسجّله في منفذ المجال عند استيراده (وذلك يتم في `src/App.tsx`).
- `src/data/migrations/`: عمليات ترحيل لمرة واحدة تنسّق القراءة والكتابة بين صيغ تخزين قديمة وجديدة.

عند إضافة عملية حسابية، اجعلها دالة نقية قدر الإمكان: تستقبل بيانات واضحة، تعيد نتيجة، ولا تقرأ التخزين أو تغيّر حالة الواجهة. تُحفظ اختبارات الحسابات بجوار اختبارات المجال في `src/test/domain/`.

## التغييرات التي تمت في هذه النسخة

1. نقل حسابات المال من `src/lib/money.ts` إلى `src/domain/calculations/money.ts`.
2. نقل تحليلات المبيعات من `src/lib/statistics.ts` إلى `src/domain/calculations/salesAnalytics.ts`.
3. نقل ترحيلات البيانات التي تقرأ وتكتب localStorage من `src/domain/` إلى `src/data/migrations/`؛ فهي عمليات بنية تحتية وليست منطق مجال نقيًا.
4. استخراج حسابات FIFO من `src/domain/batchLogic.ts` إلى دوال نقية في `src/domain/calculations/fifo.ts`، ووضع الغلاف الذي يقرأ التخزين في `src/services/batchService.ts`.
5. عكس اعتماد سجل التدقيق على التخزين: `src/domain/audit.ts` يحصل على معرّف الجهاز عبر منفذ `machineIdentity`، ويوفّره `src/data/machineId.ts`.
6. نقل تعريف `SubItem` من مكوّن الواجهة `src/components/SubSectionPage.tsx` إلى `src/domain/types.ts` كي لا تستورد طبقة البيانات مكوّنات عرض.
7. تحديث الاستيرادات الأساسية إلى المسارات الجديدة، مع الاحتفاظ بملفي `src/lib/money.ts` و`src/lib/statistics.ts` كواجهتي توافق لتجنّب كسر المستهلكين الحاليين.
8. إضافة `scripts/check-architecture.mjs` وأمر `npm run check:architecture` لحراسة الحدود آليًا.

## حدود مهمة / حالة المشروع

- مجلد `src/data/` يحتوي حاليًا على الوصول للبيانات والتكامل مع Electron في بعض الوحدات؛ هذه طبقة تكامل، وليست خلفية مستقلة جديدة.
- يوجد مساران خلفيان مختلفان: تطبيق Electron محلي مع SQLite، وخادم API اختياري مع Express/Prisma. لم يُدمجا ولم تُغيّر بروتوكولاتهما.
- الوحدات القديمة تحتفظ ببعض الاعتماديات المباشرة أو التداخلات؛ هذه النسخة تبدأ الفصل من دون إعادة كتابة التطبيق كله أو تغيير سلوكه. يُفضّل نقل الوحدات تدريجيًا مع اختبارات لكل خطوة.
- لا تستخدم `localStorage` أو `window` أو React داخل حسابات المجال الجديدة. اترك التعامل مع البيئة في طبقات البيانات/الواجهة.

## أوامر التحقق

```bash
npm run check:architecture   # فحص حدود الطبقات
npm test -- --reporter=dot   # اختبارات الوحدات
npm run build:web            # بناء نسخة الويب
npm run lint
```

> ملاحظة: `npm run build:electron` يحاول تشغيل نافذة Electron في وضع البناء، لذلك يحتاج بيئة رسومية أو تشغيلًا معزولًا؛ في بيئة خادم بلا شاشة يظل معلّقًا.

## نتيجة التحقق

خط الأساس المقاس قبل التعديلات: 19 اختبارًا فاشلًا من 276 (7 ملفات). بعد الفصل بقيت النتيجة نفسها: 19 فشلًا و257 نجاحًا، أي لم تُضف إعادة التنظيم إخفاقات جديدة. الإخفاقات السابقة قائمة في مسارات مثل `src/test/pages/PartnersPage.test.tsx` ومرقّم الفواتير في `src/test/services/saleService.test.ts`، ويحتاج كل منها إصلاحًا مستقلًا.

كما يحتوي `src/lib/offlineReliability.ts` على أخطاء صياغة TypeScript سابقة (`export interface Write transaction`) تُفشل `tsc --noEmit`، ولم يُعدّل في هذا العمل.
