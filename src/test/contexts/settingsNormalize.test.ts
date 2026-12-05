import { describe, expect, it } from 'vitest';
import { normalizeSettings, SETTINGS_TEXT_LIMITS } from '@/contexts/SettingsContext';
import { APP_CONFIG } from '@/config';

describe('normalizeSettings', () => {
  it('uses an Arabic default for a new shop and preserves an existing branch name', () => {
    expect(normalizeSettings({}).branchName).toBe('الفرع الرئيسي');
    expect(APP_CONFIG.DEFAULT_BRANCH_NAME).toBe('الفرع الرئيسي');
    expect(normalizeSettings({ branchName: 'فرع وسط البلد' }).branchName).toBe('فرع وسط البلد');
  });

  it('keeps normal values', () => {
    const result = normalizeSettings({
      companyName: '  GLEAMEX  ',
      branchName: 'فرع وسط البلد',
      shopPhone: '01000000000',
      lowStockThreshold: 5,
    });
    expect(result.companyName).toBe('GLEAMEX');
    expect(result.branchName).toBe('فرع وسط البلد');
    expect(result.shopPhone).toBe('01000000000');
    expect(result.lowStockThreshold).toBe(5);
  });

  it('migrates legacy shop and legal-suffix keys instead of falling back to defaults', () => {
    const result = normalizeSettings({
      shopName: 'متجر قديم',
      legalSuffix: 'ش. ذ. م. م',
    } as unknown as Parameters<typeof normalizeSettings>[0]);

    expect(result.companyName).toBe('متجر قديم');
    expect(result.companySuffix).toBe('ش. ذ. م. م');
  });

  it('prefers current settings over legacy aliases', () => {
    const result = normalizeSettings({
      companyName: 'الاسم الحالي',
      shopName: 'اسم قديم',
    } as unknown as Parameters<typeof normalizeSettings>[0]);

    expect(result.companyName).toBe('الاسم الحالي');
  });

  it('leaves the legal suffix blank by default but preserves an explicit legacy choice', () => {
    expect(normalizeSettings({ companyName: 'GLEAMEX' }).companySuffix).toBe('');
    expect(normalizeSettings({ companySuffix: 'ش. ذ. م.م' }).companySuffix).toBe('ش. ذ. م.م');
  });

  it('caps a 5000-char store name', () => {
    const result = normalizeSettings({ companyName: 'A'.repeat(5000) });
    expect(result.companyName.length).toBe(SETTINGS_TEXT_LIMITS.companyName);
  });

  it('caps every text field', () => {
    const result = normalizeSettings({
      companyName: 'x'.repeat(100),
      companySuffix: 'y'.repeat(100),
      branchName: 'z'.repeat(100),
      branchAddress: 'a'.repeat(1000),
      shopPhone: '1'.repeat(100),
      printerName: 'p'.repeat(100),
    });
    expect(result.companySuffix.length).toBe(30);
    expect(result.branchName.length).toBe(60);
    expect(result.branchAddress.length).toBe(200);
    expect(result.shopPhone.length).toBe(25);
    expect(result.printerName.length).toBe(60);
  });

  it('falls back to defaults for empty required fields', () => {
    const result = normalizeSettings({ companyName: '   ', branchName: '' });
    expect(result.companyName).toBeTruthy();
    expect(result.branchName).toBeTruthy();
  });

  it('clamps the low stock threshold and rejects an oversized logo', () => {
    expect(normalizeSettings({ lowStockThreshold: 1e9 }).lowStockThreshold).toBe(1000);
    expect(normalizeSettings({ lowStockThreshold: -5 }).lowStockThreshold).toBe(1);
    expect(normalizeSettings({ lowStockThreshold: Number.NaN }).lowStockThreshold).toBe(5);
    expect(normalizeSettings({ logoUrl: 'x'.repeat(500_000) }).logoUrl).not.toBe('x'.repeat(500_000));
  });
});
