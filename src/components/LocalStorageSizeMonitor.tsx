import { useEffect } from 'react';
import { toast } from 'sonner';
import { DEFAULT_STORAGE_QUOTA_BYTES, estimateStorageUsage, formatStorageSize } from '@/lib/storageUsage';

const CRITICAL_PERCENT = 90;
const WARNING_PERCENT = 80;

function measureChars(): number {
  let total = 0;
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key || key.startsWith('__filler')) continue;
    const value = localStorage.getItem(key);
    total += key.length + (value ? value.length : 0);
  }
  return total;
}

export function LocalStorageSizeMonitor(): null {
  useEffect(() => {
    let quotaBytes = DEFAULT_STORAGE_QUOTA_BYTES;
    let lastLevel: 'ok' | 'warning' | 'critical' = 'ok';
    let timer: ReturnType<typeof setTimeout> | null = null;

    const checkStorageSize = async () => {
      try {
        // السعة الحقيقية لو المتصفح بيدعمها، وإلا الافتراضي
        const estimate = await navigator.storage?.estimate?.().catch(() => undefined);
        if (estimate?.quota && estimate.quota > 0 && estimate.quota < 1024 * 1024 * 1024) {
          quotaBytes = estimate.quota;
        }
        const usage = estimateStorageUsage(measureChars(), quotaBytes);
        const used = formatStorageSize(usage.usedBytes);
        const quota = formatStorageSize(usage.quotaBytes);
        if (usage.percent >= CRITICAL_PERCENT) {
          if (lastLevel !== 'critical') {
            toast.error('مساحة التخزين على وشك الامتلاء!', {
              description: `مستخدم ${used} من ${quota} (${usage.percent}%). خذ نسخة احتياطية الآن قبل ما يتوقف حفظ الفواتير.`,
              duration: 20000,
            });
          }
          lastLevel = 'critical';
        } else if (usage.percent >= WARNING_PERCENT) {
          if (lastLevel === 'ok') {
            toast.warning('التخزين بدأ يمتلئ', {
              description: `مستخدم ${used} من ${quota} (${usage.percent}%). يفضّل أخذ نسخة احتياطية وتنظيف البيانات القديمة.`,
              duration: 10000,
            });
          }
          lastLevel = 'warning';
        } else {
          lastLevel = 'ok';
        }
      } catch (err) {
        console.error('Error calculating localStorage size', err);
      }
    };

    // نفحص بعد أي كتابة (مع تأخير قصير) بدل مرة كل ساعة
    const onStorageChange = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(checkStorageSize, 1500);
    };

    void checkStorageSize();
    window.addEventListener('local-storage', onStorageChange);
    const intervalId = setInterval(checkStorageSize, 1000 * 60 * 10);

    return () => {
      window.removeEventListener('local-storage', onStorageChange);
      clearInterval(intervalId);
      if (timer) clearTimeout(timer);
    };
  }, []);

  return null;
}
