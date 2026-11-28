import { beforeEach, describe, expect, it } from 'vitest';
import { clearAllData, ALL_DATA_KEYS, KEPT_ON_CLEAR } from '@/data/monthlyResetData';
import { STORAGE_KEYS } from '@/config';

describe('مسح كل البيانات', () => {
  beforeEach(() => localStorage.clear());

  it('يمسح المبيعات الحقيقية والصيانة والمحافظ (وليس المفاتيح القديمة فقط)', () => {
    localStorage.setItem(STORAGE_KEYS.SALES, JSON.stringify([{ id: 's1' }]));
    localStorage.setItem(STORAGE_KEYS.REPAIRS, JSON.stringify([{ id: 'r1' }]));
    localStorage.setItem(STORAGE_KEYS.WALLETS, JSON.stringify([{ id: 'w1' }]));
    localStorage.setItem(STORAGE_KEYS.CUSTOMERS, JSON.stringify([{ id: 'c1' }]));
    clearAllData();
    expect(localStorage.getItem(STORAGE_KEYS.SALES)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.REPAIRS)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.WALLETS)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.CUSTOMERS)).toBeNull();
  });

  it('يمسح أي مفتاح gx_ جديد لم يُضف للقائمة', () => {
    localStorage.setItem('gx_future_feature_v9', 'x');
    clearAllData();
    expect(localStorage.getItem('gx_future_feature_v9')).toBeNull();
  });

  it('يحتفظ بالمستخدمين والإعدادات والثيم', () => {
    localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify([{ id: 'u1' }]));
    localStorage.setItem(STORAGE_KEYS.AUTH_USER, 'u1');
    localStorage.setItem(STORAGE_KEYS.APP_SETTINGS, JSON.stringify({ companyName: 'GLEAMEX' }));
    localStorage.setItem(STORAGE_KEYS.THEME, 'dark');
    clearAllData();
    expect(localStorage.getItem(STORAGE_KEYS.USERS)).toBeTruthy();
    expect(localStorage.getItem(STORAGE_KEYS.AUTH_USER)).toBe('u1');
    expect(localStorage.getItem(STORAGE_KEYS.APP_SETTINGS)).toContain('GLEAMEX');
    expect(localStorage.getItem(STORAGE_KEYS.THEME)).toBe('dark');
  });

  it('قائمة المحتفظ به لا تتضمن أي مفتاح بيانات', () => {
    const overlap = ALL_DATA_KEYS.filter(k => KEPT_ON_CLEAR.includes(k));
    expect(overlap).toEqual([]);
  });
});
