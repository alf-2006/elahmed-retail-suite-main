// ============================================================
// Confirm dialog context + hook
// Kept out of ConfirmDialog.tsx so React Fast Refresh can
// hot-reload the component without invalidating its exports.
// ============================================================
import { createContext, useContext } from 'react';

export interface ConfirmOptions {
    title?: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    danger?: boolean;
}

export interface ConfirmContextType {
    confirm: (options: ConfirmOptions) => Promise<boolean>;
}

export const ConfirmContext = createContext<ConfirmContextType | null>(null);

export function useConfirm(): ConfirmContextType {
    const ctx = useContext(ConfirmContext);
    if (!ctx) throw new Error('useConfirm must be used inside ConfirmProvider');
    return ctx;
}
