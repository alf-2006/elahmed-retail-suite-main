// ============================================================
// Customer guards — phone normalization, duplicates, delete protection
// ============================================================
import { describe, it, expect, beforeEach } from 'vitest';
import { STORAGE_KEYS } from '@/config';
import { addCustomer, deleteCustomer, findOrCreateCustomerForInstallment, getCustomers, updateCustomer } from '@/data/customersData';
import { normalizeCustomerPhone, sameCustomerPhone } from '@/domain/customerContact';
import type { Sale } from '@/domain/types';

function saleWithCustomer(customerId: string | undefined, customerName: string): Sale {
    return {
        id: 'sale-1',
        invoiceNumber: 'SAL-000001',
        date: '2026-11-01',
        items: [],
        subtotal: 100,
        discount: 0,
        total: 100,
        totalCost: 50,
        grossProfit: 50,
        marginPct: 50,
        paymentMethod: 'cash',
        employee: 'admin',
        customerId,
        customerName,
        voidedAt: null,
        voidReason: null,
        voidedBy: null,
    };
}

beforeEach(() => localStorage.clear());

describe('normalizeCustomerPhone', () => {
    it('treats spaces, dashes, Arabic digits and +20 as the same number', () => {
        const canonical = normalizeCustomerPhone('01012345678');
        expect(normalizeCustomerPhone('0101 234-5678')).toBe(canonical);
        expect(normalizeCustomerPhone('٠١٠١٢٣٤٥٦٧٨')).toBe(canonical);
        expect(normalizeCustomerPhone('+20 101 234 5678')).toBe(canonical);
        expect(normalizeCustomerPhone('00201012345678')).toBe(canonical);
        expect(sameCustomerPhone('01012345678', '+201012345678')).toBe(true);
    });

    it('returns undefined for empty or symbol-only input', () => {
        expect(normalizeCustomerPhone('')).toBeUndefined();
        expect(normalizeCustomerPhone('---')).toBeUndefined();
        expect(normalizeCustomerPhone(null)).toBeUndefined();
    });
});

describe('customer phone duplicates', () => {
    it('stores the canonical form and refuses a duplicate written differently', () => {
        const created = addCustomer({ name: 'محمد', phone: '+20 101 234 5678' });
        expect(created.phone).toBe('01012345678');
        expect(() => addCustomer({ name: 'محمد تاني', phone: '0101-234-5678' })).toThrow(/مسجل بالفعل/);
    });

    it('refuses updating a customer to another customer phone', () => {
        addCustomer({ name: 'أ', phone: '01011111111' });
        const b = addCustomer({ name: 'ب', phone: '01022222222' });
        expect(() => updateCustomer(b.id, { phone: '0101 111 1111' })).toThrow(/مسجل بالفعل/);
    });
});

describe('deleteCustomer guards', () => {
    it('deletes a customer with no sales or contracts', () => {
        const c = addCustomer({ name: 'عميل حر', phone: '01099999999' });
        deleteCustomer(c.id);
        expect(getCustomers().find((x) => x.id === c.id)).toBeUndefined();
    });

    it('refuses to delete a customer referenced by a sale', () => {
        const c = addCustomer({ name: 'عميل فواتير', phone: '01088888888' });
        localStorage.setItem(STORAGE_KEYS.SALES, JSON.stringify([saleWithCustomer(c.id, c.name)]));
        expect(() => deleteCustomer(c.id)).toThrow(/فاتورة بيع/);
        expect(getCustomers().some((x) => x.id === c.id)).toBe(true);
    });

    it('refuses to delete a customer referenced by an installment contract phone', () => {
        const c = addCustomer({ name: 'عميل أقساط', phone: '01077777777' });
        localStorage.setItem(STORAGE_KEYS.INSTALLMENTS, JSON.stringify([{
            id: 'ins-1',
            contractNumber: 'INS-0001',
            customerName: 'اسم مختلف',
            customerPhone: '+20 107 777 7777',
            customerIdCard: '',
            guarantorName: '',
            guarantorIdCard: '',
            customerAddress: '',
            productName: 'جهاز',
            cashPrice: 1000,
            installmentPrice: 1200,
            downPayment: 0,
            months: 1,
            monthlyInstallment: 1200,
            schedule: [],
            payments: [],
            paidTotal: 0,
            remaining: 1200,
            status: 'active',
            createdAt: '2026-01-01',
            updatedAt: '2026-01-01',
        }]));
        expect(() => deleteCustomer(c.id)).toThrow(/عقد تقسيط/);
    });
});

describe('installment customer linkage', () => {
    it('creates and reuses a CRM customer instead of leaving a contract unlinked', () => {
        const created = findOrCreateCustomerForInstallment({
            name: 'عميل عقد',
            phone: '+20 101 234 5678',
            address: 'الجيزة',
        });
        const reused = findOrCreateCustomerForInstallment({
            name: 'اسم مختلف في العقد',
            phone: '0101-234-5678',
            address: 'عنوان مختلف',
        });

        expect(created.id).toBe(reused.id);
        expect(getCustomers()).toHaveLength(1);
        expect(reused.name).toBe('عميل عقد');
        expect(reused.phone).toBe('01012345678');
    });
});
