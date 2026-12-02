// ============================================================
// Customers Data Layer
// ============================================================

import { STORAGE_KEYS } from '@/config';
import { getStorageItem, setStorageItem } from '@/lib/localStorageHelper';
import { callElectronSync, emitDataChange, hasElectronIpc, readElectronSync } from '@/lib/electronDataBridge';

const KEY = STORAGE_KEYS.CUSTOMERS;

export interface Customer {
  id: string;
  name: string;
  phone?: string;
  address?: string;
  email?: string;
  notes?: string;
  isArchived?: boolean;
  deletedAt?: string | null;
  createdAt: string;
}

interface CustomerRow {
  id: string;
  name: string;
  phone?: string | null;
  address?: string | null;
  email?: string | null;
  notes?: string | null;
  isArchived?: number | boolean | null;
  deletedAt?: string | null;
  createdAt?: string | null;
}

import { generateId as genId } from '@/lib/idGenerator';
import { customerProfileTextError, normalizeCustomerProfileText } from '@/domain/customerProfileText';
import { normalizeCustomerPhone, sameCustomerPhone } from '@/domain/customerContact';
import { getAllSales } from '@/repositories/saleRepository';
import { getContracts } from '@/data/installmentsData';

function generateId(): string {
  return genId('cust');
}

function normalizeCustomer(row: Partial<CustomerRow>): Customer {
  const createdAt = row.createdAt || new Date().toISOString();
  const text = normalizeCustomerProfileText({
    name: String(row.name ?? ''),
    address: row.address ? String(row.address) : undefined,
    email: row.email ? String(row.email) : undefined,
    notes: row.notes ? String(row.notes) : undefined,
  });
  return {
    id: String(row.id ?? generateId()),
    name: text.name.trim(),
    phone: normalizeCustomerPhone(row.phone ? String(row.phone) : undefined),
    address: text.address || undefined,
    email: text.email || undefined,
    notes: text.notes || undefined,
    isArchived: Boolean(row.isArchived),
    deletedAt: row.deletedAt ? String(row.deletedAt) : null,
    createdAt,
  };
}

function toCustomerRow(customer: Customer): CustomerRow {
  return {
    id: customer.id,
    name: customer.name,
    phone: customer.phone ?? null,
    address: customer.address ?? null,
    email: customer.email ?? null,
    notes: customer.notes ?? null,
    isArchived: customer.isArchived ?? false,
    deletedAt: customer.deletedAt ?? null,
    createdAt: customer.createdAt,
  };
}

function loadLocalCustomers(): Customer[] {
  const saved = getStorageItem<Customer[]>(KEY, []);
  return (Array.isArray(saved) ? saved : []).map(normalizeCustomer);
}

function persistElectronCustomers(customers: Customer[]): void {
  const existing = new Map(getCustomers().map((customer) => [customer.id, customer]));
  const nextIds = new Set(customers.map((customer) => customer.id));

  for (const customer of customers.map(normalizeCustomer)) {
    const payload = toCustomerRow(customer);
    if (existing.has(customer.id)) {
      callElectronSync('db-sync:customers:update', customer.id, payload);
    } else {
      callElectronSync('db-sync:customers:add', payload);
    }
  }

  for (const id of existing.keys()) {
    if (!nextIds.has(id)) {
      callElectronSync('db-sync:customers:delete', id);
    }
  }

  emitDataChange(KEY);
}

export function getCustomers(): Customer[] {
  if (hasElectronIpc()) {
    const rows = readElectronSync<CustomerRow[]>('db-sync:customers:get', []);
    return rows.map(normalizeCustomer).filter((c) => !c.isArchived && !c.deletedAt);
  }

  return loadLocalCustomers().filter((c) => !c.isArchived && !c.deletedAt);
}

export function saveCustomers(customers: Customer[]): void {
  const normalized = customers.map(normalizeCustomer);

  if (hasElectronIpc()) {
    persistElectronCustomers(normalized);
    return;
  }

  setStorageItem(KEY, normalized);
}

export function addCustomer(data: Omit<Customer, 'id' | 'createdAt'>): Customer {
  const textError = customerProfileTextError(data);
  if (textError) throw new Error(textError);
  const phone = normalizeCustomerPhone(data.phone);
  assertPhoneAvailable(phone, null);
  const customer: Customer = normalizeCustomer({
    ...data,
    phone,
    id: generateId(),
    createdAt: new Date().toISOString(),
  });

  if (hasElectronIpc()) {
    const saved = callElectronSync<CustomerRow>('db-sync:customers:add', toCustomerRow(customer));
    emitDataChange(KEY);
    return normalizeCustomer(saved ?? customer);
  }

  saveCustomers([...loadLocalCustomers(), customer]);
  return customer;
}

/**
 * Link an installment contract to CRM without creating duplicate customers.
 * A phone match is authoritative; otherwise a new customer is created from
 * the contract's party fields. This does not rewrite existing contracts.
 */
export function findOrCreateCustomerForInstallment(data: {
  name: string;
  phone?: string;
  address?: string;
  customerId?: string;
}): Customer {
  if (data.customerId) {
    const linked = findCustomer(data.customerId);
    if (!linked) throw new Error('العميل المرتبط غير متاح؛ راجع سجل العميل قبل حفظ العقد');
    return linked;
  }
  const phone = normalizeCustomerPhone(data.phone);
  const existing = phone
    ? getCustomers().find((customer) => sameCustomerPhone(customer.phone, phone))
    : undefined;
  if (existing) return existing;

  return addCustomer({
    name: data.name.trim(),
    phone,
    address: data.address?.trim() || undefined,
  });
}

export function updateCustomer(id: string, data: Partial<Customer>): void {
  const textError = customerProfileTextError(data);
  if (textError) throw new Error(textError);
  const phone = normalizeCustomerPhone(data.phone ?? loadLocalCustomers().find((c) => c.id === id)?.phone);
  assertPhoneAvailable(phone, id);
  if (hasElectronIpc()) {
    callElectronSync('db-sync:customers:update', id, {
      name: data.name,
      phone: phone ?? null,
      address: data.address ?? null,
      email: data.email ?? null,
      notes: data.notes ?? null,
    });
    emitDataChange(KEY);
    return;
  }

  const all = loadLocalCustomers().map((customer) => (customer.id === id ? normalizeCustomer({ ...customer, ...data }) : customer));
  setStorageItem(KEY, all);
}

export function deleteCustomer(id: string): void {
  const customer = loadLocalCustomers().find((item) => item.id === id) ?? getCustomers().find((item) => item.id === id);
  if (!customer) return;
  const referenceError = customerReferenceError(customer);
  if (referenceError) throw new Error(referenceError);

  if (hasElectronIpc()) {
    callElectronSync('db-sync:customers:update', id, toCustomerRow({
      ...customer,
      isArchived: true,
      deletedAt: new Date().toISOString(),
    }));
    emitDataChange(KEY);
    return;
  }

  const all = loadLocalCustomers().map((customer) =>
    customer.id === id
      ? normalizeCustomer({ ...customer, isArchived: true, deletedAt: new Date().toISOString() })
      : customer
  );
  setStorageItem(KEY, all);
  emitDataChange(KEY);
}

export function findCustomer(id: string): Customer | undefined {
  return getCustomers().find((customer) => customer.id === id);
}

/** رقم الهاتف المكرر بيخلق عميلين لنفس الشخص وتضيع سجلاته — نرفضه. */
function assertPhoneAvailable(phone: string | undefined, exceptId: string | null): void {
  if (!phone) return;
  const duplicate = loadLocalCustomers().find((customer) =>
    customer.id !== exceptId
    && !customer.deletedAt
    && !customer.isArchived
    && sameCustomerPhone(customer.phone, phone));
  if (duplicate) {
    throw new Error(`رقم الهاتف ${phone} مسجل بالفعل للعميل "${duplicate.name}" — استخدم سجله بدل إنشاء عميل مكرر`);
  }
}

/** الفواتير وعقود التقسيط بتحتفظ بمعرف/اسم/هاتف العميل؛ حذفه يترك سجلات يتيمة. */
function customerReferenceError(customer: Customer): string | null {
  const name = customer.name.trim();
  const salesCount = getAllSales().filter((sale) =>
    sale.customerId === customer.id
    || (name.length > 0 && (sale.customerName ?? '').trim() === name)).length;
  const contractsCount = getContracts().filter((contract) =>
    contract.customerId === customer.id
    || (name.length > 0 && contract.customerName.trim() === name)
    || sameCustomerPhone(contract.customerPhone, customer.phone)).length;

  if (salesCount === 0 && contractsCount === 0) return null;
  const parts: string[] = [];
  if (salesCount > 0) parts.push(`${salesCount} فاتورة بيع`);
  if (contractsCount > 0) parts.push(`${contractsCount} عقد تقسيط`);
  return `لا يمكن حذف العميل "${customer.name}" لوجود ${parts.join(' و ')} مرتبطة به — راجع السجلات أو انقلها لعميل آخر أولاً`;
}
