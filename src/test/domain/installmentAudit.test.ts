import { describe, expect, it } from 'vitest';
import { InstallmentContract } from '@/domain/types';
import { createInstallmentCreatedAudit, createInstallmentDeletedAudit, createInstallmentUpdatedAudit } from '@/domain/installmentAudit';
import { auditActionLabel, auditEntityLabel } from '@/domain/userAudit';

const base = {
  id: 'c1',
  contractNumber: 'INS-0007',
  contractType: 'product',
  customerName: 'عميل تجربة',
  customerPhone: '01000000000',
  productName: 'iPhone 12',
  installmentPrice: 15000,
  cashPrice: 10500,
  downPayment: 0,
  months: 12,
  paidTotal: 2000,
  remaining: 13000,
  schedule: [],
  payments: [],
  createdAt: '2026-11-28T00:00:00.000Z',
  updatedAt: '2026-11-28T00:00:00.000Z',
} as unknown as InstallmentContract;

describe('installment contract audit', () => {
  it('logs creation without exposing schedule rows', () => {
    const entry = createInstallmentCreatedAudit('admin', base);
    expect(entry).toMatchObject({ action: 'installment_contract_created', entityType: 'installment_contract', entityId: 'c1' });
    expect(entry.afterState).toMatchObject({ contractNumber: 'INS-0007', remaining: 13000 });
    expect(entry.afterState).not.toHaveProperty('schedule');
  });

  it('logs edits with before and after snapshots', () => {
    const entry = createInstallmentUpdatedAudit('admin', base, { ...base, installmentPrice: 18000, remaining: 16000 });
    expect(entry.beforeState).toMatchObject({ installmentPrice: 15000 });
    expect(entry.afterState).toMatchObject({ installmentPrice: 18000 });
  });

  it('logs deletions with the reversed wallet amount', () => {
    const entry = createInstallmentDeletedAudit('admin', base, 2000);
    expect(entry).toMatchObject({ action: 'installment_contract_deleted' });
    expect(entry.beforeState).toMatchObject({ reversedWalletAmount: 2000 });
  });

  it('has Arabic labels for the new actions and entity', () => {
    expect(auditActionLabel('installment_contract_created')).toBe('إنشاء عقد تقسيط');
    expect(auditActionLabel('installment_contract_updated')).toBe('تعديل عقد تقسيط');
    expect(auditActionLabel('installment_contract_deleted')).toBe('حذف عقد تقسيط');
    expect(auditEntityLabel('installment_contract')).toBe('عقد تقسيط');
  });
});
