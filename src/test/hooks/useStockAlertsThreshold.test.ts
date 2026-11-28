import { beforeEach, describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useStockAlerts } from '@/hooks/useStockAlerts';
import { STORAGE_KEYS } from '@/config';

const products = [
  { id: 'p1', name: 'منتج كمية 4', quantity: 4, category: 'mobile' },
  { id: 'p2', name: 'منتج كمية 9', quantity: 9, category: 'mobile' },
];

describe('حد تنبيه المخزون من الإعدادات', () => {
  beforeEach(() => localStorage.clear());

  it('يستخدم 5 افتراضياً', () => {
    const { result } = renderHook(() => useStockAlerts(products));
    expect(result.current.alerts.map(a => a.productId)).toEqual(['p1']);
  });

  it('يستخدم الحد المحفوظ في الإعدادات', () => {
    localStorage.setItem(STORAGE_KEYS.APP_SETTINGS, JSON.stringify({ lowStockThreshold: 10 }));
    const { result } = renderHook(() => useStockAlerts(products));
    expect(result.current.alerts.map(a => a.productId).sort()).toEqual(['p1', 'p2']);
  });
});
