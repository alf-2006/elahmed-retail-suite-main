import { describe, expect, it } from 'vitest';
import {
  WALLET_NAME_MAX,
  WALLET_REASON_MAX,
  normalizeWalletName,
  normalizeWalletReason,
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
    expect(walletReasonError('')).toBe('أدخل سبب العملية');
    expect(walletReasonError('X'.repeat(WALLET_REASON_MAX + 1))).toContain('سبب العملية');
    expect(walletReasonError('إيداع نقدي')).toBeNull();
  });

  it('truncates legacy oversized values', () => {
    expect(normalizeWalletName('W'.repeat(3000))).toHaveLength(WALLET_NAME_MAX);
    expect(normalizeWalletReason('R'.repeat(5000))).toHaveLength(WALLET_REASON_MAX);
  });
});
