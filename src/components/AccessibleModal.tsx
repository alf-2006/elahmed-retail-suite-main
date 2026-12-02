import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

const FOCUSABLE_SELECTOR = [
    'a[href]',
    'area[href]',
    'button:not([disabled])',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    'iframe',
    'object',
    'embed',
    '[contenteditable]',
    '[tabindex]:not([tabindex="-1"])',
].join(',');

function getFocusableElements(container: HTMLElement): HTMLElement[] {
    return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
}

type AccessibleModalProps = {
    title: ReactNode;
    onClose: () => void;
    children: ReactNode;
    className?: string;
    dir?: 'ltr' | 'rtl';
};

/** A small modal primitive for legacy page dialogs that are not Radix dialogs. */
export function AccessibleModal({ title, onClose, children, className = '', dir }: AccessibleModalProps) {
    const contentRef = useRef<HTMLDivElement>(null);
    const onCloseRef = useRef(onClose);
    const titleId = useId();
    onCloseRef.current = onClose;

    useEffect(() => {
        const content = contentRef.current;
        if (!content) return;

        const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        const focusTimer = window.setTimeout(() => {
            const firstFocusable = content.querySelector<HTMLElement>('[autofocus]')
                ?? content.querySelector<HTMLElement>('input:not([disabled]), select:not([disabled]), textarea:not([disabled])')
                ?? content.querySelector<HTMLElement>('button:not([disabled])')
                ?? getFocusableElements(content)[0];
            (firstFocusable ?? content).focus();
        }, 0);

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                onCloseRef.current();
                return;
            }
            if (event.key !== 'Tab') return;

            const focusable = getFocusableElements(content);
            if (focusable.length === 0) {
                event.preventDefault();
                content.focus();
                return;
            }

            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            const activeElement = document.activeElement;
            if (event.shiftKey && (activeElement === first || !content.contains(activeElement))) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && (activeElement === last || !content.contains(activeElement))) {
                event.preventDefault();
                first.focus();
            }
        };

        document.addEventListener('keydown', handleKeyDown, true);
        return () => {
            window.clearTimeout(focusTimer);
            document.removeEventListener('keydown', handleKeyDown, true);
            if (opener?.isConnected) opener.focus();
        };
    }, []);

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-fade-in"
            dir={dir}
            onMouseDown={event => {
                if (event.target === event.currentTarget) onCloseRef.current();
            }}
        >
            <div
                ref={contentRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                tabIndex={-1}
                className={`w-full bg-card border border-border shadow-2xl animate-scale-in outline-none ${className}`}
                onMouseDown={event => event.stopPropagation()}
            >
                <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-border/50">
                    <h2 id={titleId} className="text-lg font-extrabold text-foreground">{title}</h2>
                    <button
                        type="button"
                        onClick={() => onCloseRef.current()}
                        className="rounded-lg p-1.5 hover:bg-muted text-muted-foreground transition-colors"
                        aria-label="إغلاق"
                    >
                        <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                </div>
                {children}
            </div>
        </div>
    );
}
