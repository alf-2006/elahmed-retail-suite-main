import { describe, expect, it } from 'vitest';
import { transferBalanceError, TRANSFER_MAX_AMOUNT } from '@/domain/transferRules';

describe('transferBalanceError', () => {
    it('يرفض مبلغ صفر أو سالب', () => {
        expect(transferBalanceError({ mode: 'withdraw', amount: 0, walletBalance: 100, cashBalance: 100 }))
            .toBe('أدخل مبلغ تحويل أكبر من صفر');
        expect(transferBalanceError({ mode: 'deposit', amount: -5, walletBalance: 100, cashBalance: 100 }))
            .toBe('أدخل مبلغ تحويل أكبر من صفر');
    });

    it('يرفض مبلغ أكبر من الحد الأقصى', () => {
        const err = transferBalanceError({
            mode: 'withdraw', amount: TRANSFER_MAX_AMOUNT + 1, walletBalance: 0, cashBalance: 0,
        });
        expect(err).toContain('الحد المسموح');
    });

    it('سحب: يرفض لو كاش الخزنة أقل من المبلغ (بدل ما يسجل إيداع جزئي)', () => {
        const err = transferBalanceError({ mode: 'withdraw', amount: 999999, walletBalance: 9820, cashBalance: 130170 });
        expect(err).toContain('كاش الخزنة غير كافٍ');
        expect(err).toContain((130170).toLocaleString('ar-EG'));
    });

    it('سحب: يقبل لو كاش الخزنة كافي بغض النظر عن رصيد المحفظة', () => {
        expect(transferBalanceError({ mode: 'withdraw', amount: 500, walletBalance: 0, cashBalance: 1000 })).toBeNull();
    });

    it('إيداع: يرفض لو رصيد المحفظة أقل من المبلغ', () => {
        const err = transferBalanceError({ mode: 'deposit', amount: 500, walletBalance: 100, cashBalance: 5000 });
        expect(err).toContain('رصيد المحفظة غير كافٍ');
    });

    it('إيداع: يقبل لو رصيد المحفظة كافي', () => {
        expect(transferBalanceError({ mode: 'deposit', amount: 500, walletBalance: 500, cashBalance: 0 })).toBeNull();
    });

    it('التحويل الآجل ما بيلمسش الأرصدة', () => {
        expect(transferBalanceError({ mode: 'deferred', amount: 999, walletBalance: 0, cashBalance: 0 })).toBeNull();
    });
});
