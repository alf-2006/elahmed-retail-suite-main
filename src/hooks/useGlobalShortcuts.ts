import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

/**
 * التنقّل السريع المُعلن في صفحة المساعدة (تبويب الاختصارات).
 * Ctrl+1 الرئيسية • Ctrl+2 نقطة البيع • Ctrl+3 الموبيلات • Ctrl+5 المبيعات
 * Alt+H الرئيسية. لا تعمل الاختصارات أثناء الكتابة داخل حقول الإدخال،
 * ونقطة البيع لها اختصارها الخاص Ctrl+K للتركيز على البحث.
 */
export function useGlobalShortcuts() {
  const navigate = useNavigate();

  useEffect(() => {
    const isTypingTarget = (target: EventTarget | null): boolean => {
      const el = target as HTMLElement | null;
      if (!el) return false;
      const tag = el.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
    };

    const handler = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (isTypingTarget(e.target)) return;

      const ctrl = e.ctrlKey || e.metaKey;

      if (ctrl && !e.shiftKey && !e.altKey) {
        const map: Record<string, string> = {
          '1': '/',
          '2': '/pos',
          '3': '/mobiles',
          '5': '/sales',
        };
        const target = map[e.key];
        if (target) {
          e.preventDefault();
          navigate(target);
        }
        return;
      }

      if (e.altKey && !ctrl && (e.key === 'h' || e.key === 'H')) {
        e.preventDefault();
        navigate('/');
      }
    };

    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [navigate]);
}
