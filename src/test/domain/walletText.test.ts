import { describe, expect, it } from 'vitest';
import {
  WALLET_NAME_MAX,
  WALLET_REASON_MAX,
  normalizeWalletName,
  normalizeWalletReason,
  walletDeleteError,
  walletNameError,
  walletReasonError,
} from '@/domain/walletText';

describe('walletText', () => {
  it('requires a wallet name', () => {
    expect(walletNameError('  ')).toBe('اسم المحفظة مطلوب');
  });

  it('rejects a very long wallet name', () => {
    const error = walletNameError('W'.repeat(WALLET_NAME_MAX + 1));
    expect(error).toContain('اسم المحفظة');
    expect(error).toContain(String(WALLET_NAME_MAX));
  });

  it('requires a transaction reason and rejects long reasons', () => {
    // سبب العملية مطلوب دائمًا
    expect(walletReasonError('')).toBe('أدخل سبب العملية');
    expect(walletReasonError('X'.repeat(WALLET_REASON_MAX + 1))).toContain('سبب العملية');
    expect(walletReasonError('إيداع نقدي')).toBeNull();
  });

  it('rejects duplicate wallet names ignoring spaces and case', () => {
    const existing = ['الصندوق', 'فودافون كاش', 'Vodafone Cash'];
    expect(walletNameError('الصندوق', existing)).toContain('الصندوق');
    expect(walletNameError('  الصندوق  ', existing)).toContain('يوجد محفظة بنفس الاسم');
    expect(walletNameError('فودافون   كاش', existing)).toContain('يوجد محفظة بنفس الاسم');
    expect(walletNameError('vodafone cash', existing)).toContain('يوجد محفظة بنفس الاسم');
    expect(walletNameError('محفظة جديدة', existing)).toBeNull();
    expect(walletNameError('الصندوق')).toBeNull();
  });

  it('truncates legacy oversized values', () => {
    expect(normalizeWalletName('W'.repeat(3000))).toHaveLength(WALLET_NAME_MAX);
    expect(normalizeWalletReason('R'.repeat(5000))).toHaveLength(WALLET_REASON_MAX);
  });

  it('blocks deleting a wallet that still holds money', () => {
    expect(walletDeleteError(0)).toBeNull();
    expect(walletDeleteError(0.004)).toBeNull();
    const error = walletDeleteError(129670);
    expect(error).toContain('لا يمكن حذف محفظة بها رصيد');
    expect(error).toContain('حوّل الرصيد');
    expect(walletDeleteError(-50)).toContain('لا يمكن حذف');
  });
});
