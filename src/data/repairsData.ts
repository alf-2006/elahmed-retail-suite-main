import { MAX_MONEY_AMOUNT } from '@/domain/money';
import { itemPricesError } from '@/domain/itemPrices';
import { repairTicketTextError } from '@/domain/repairTicketText';
// ============================================================
// Repairs & Maintenance — Data Layer (SQLite via IPC)
// ============================================================

/** المجالات الموحدة لحالة تذكرة الصيانة (تُستخدم في لوحة التحكم والتقارير). */
export type RepairStatusBucket = 'pending' | 'in_progress' | 'done' | 'delivered' | 'cancelled';

const REPAIR_STATUS_BUCKETS: Record<string, RepairStatusBucket> = {
    pending: 'pending',
    received: 'pending',
    diagnosing: 'pending',
    in_progress: 'in_progress',
    repairing: 'in_progress',
    waiting_parts: 'in_progress',
    waiting_for_parts: 'in_progress',
    testing: 'in_progress',
    done: 'done',
    ready: 'done',
    completed: 'done',
    delivered: 'delivered',
    cancelled: 'cancelled',
};

/**
 * يحوّل أي حالة من حالات التذكرة (القديمة أو الجديدة) إلى مجال موحد،
 * حتى لا تختفي التذاكر الجديدة (status = received) من عدادات لوحة التحكم.
 */
export function getRepairStatusBucket(status?: string | null): RepairStatusBucket {
    if (!status) return 'pending';
    return REPAIR_STATUS_BUCKETS[status] ?? 'pending';
}

/** الحالات التفصيلية المعتمدة في الواجهة (الأحدث). */
export type RepairStatus = 'received' | 'diagnosing' | 'repairing' | 'waiting_parts' | 'testing' | 'ready' | 'delivered' | 'cancelled';

const LEGACY_TO_REPAIR_STATUS: Record<string, RepairStatus> = {
    pending: 'received',
    in_progress: 'repairing',
    waiting_for_parts: 'waiting_parts',
    completed: 'ready',
    done: 'ready',
};

/**
 * يوحّد الحالة القديمة (pending / in_progress / completed…) مع الحالات التفصيلية
 * حتى لا تظهر حالتان مختلفتان لنفس المرحلة في الفلاتر والقوائم.
 */
export function normalizeRepairStatus(status?: string | null): RepairStatus {
    if (!status) return 'received';
    return (LEGACY_TO_REPAIR_STATUS[status] ?? status) as RepairStatus;
}

/** هل التذكرة ما زالت مفتوحة (لم تُسلَّم ولم تُلغَ)؟ */
export function isRepairOpen(status?: string | null): boolean {
    const bucket = getRepairStatusBucket(status);
    return bucket === 'pending' || bucket === 'in_progress';
}

export interface RepairTicket {
    id: string;
    ticket_no: string;
    client_id?: string;
    customer_name: string;
    customer_phone: string;
    device_category: string;
    device_brand?: string;
    device_model?: string;
    imei_or_serial?: string;
    issue_description: string;
    accessories_received?: string;
    device_passcode?: string;
    status: 'received' | 'diagnosing' | 'waiting_parts' | 'repairing' | 'testing' | 'ready' | 'delivered' | 'cancelled' | 'pending' | 'in_progress' | 'waiting_for_parts' | 'completed';
    package_price?: number;
    partsCost?: number; // MODIFIED: For profit tracking
    final_cost?: number;
    warranty_days?: number;
    assigned_tech_name?: string;
    tech_bonus_type?: string;
    tech_bonus_value?: number;
    createdAt: string;
    createdBy?: string;
    updatedAt: string;
    updatedBy?: string;
    completedAt?: string;
    
    // Legacy support fields mapping (so we don't break UI immediately)
    ticket_type?: string;
    customer_id?: string;
    device_type?: string;
    model_number?: string;
    serial_number?: string;
    password?: string;
    accessories?: string;
    problem_desc?: string;
    expected_cost?: number;
    deposit_amount?: number;
    internal_notes?: string;
    receipt_notes?: string;
    created_at?: string;
    updated_at?: string;
}

export interface RepairEvent {
    id: string;
    ticket_id: string;
    event_type: string;
    from_status?: string;
    to_status?: string;
    note?: string;
    createdBy?: string;
    createdAt: string;
}

export interface RepairPart {
    id: string;
    name: string;
    category?: string;
    sku?: string;
    brand?: string;
    compatible_models?: string;
    unit_cost: number;
    selling_price: number;
    qty: number;
    min_qty: number;
    barcode?: string;
    color?: string;
    location?: string;
    notes?: string;
    active: boolean;
    createdAt: string;
    
    // Legacy mapping
    part_no?: string;
    current_stock?: number;
    min_stock?: number;
    cost_price?: number;
    created_at?: string;
}

export interface RepairTicketPart {
    id: string;
    ticket_id: string;
    part_id: string;
    qty: number;
    unit_cost: number;
    status: string;
    createdAt: string;
    updatedAt: string;
    partName?: string;
    source?: string;
    
    // Legacy mapping
    name?: string;
    quantity?: number;
    total_price?: number;
    unit_price?: number;
    cost_price?: number;
}

export interface AccessoryRepairPart {
    id: string;
    name: string;
    quantity: number;
    minStock?: number;
    costPrice: number;
    salePrice: number;
    inventoryType: string;
    source: 'accessories';
    barcode?: string;
    category?: string;
    brand?: string;
}

// ----------------------------------------------------
// IPC Wrapper (React side)
// ----------------------------------------------------
import { getStorageItem, setStorageItem } from '@/lib/localStorageHelper';
import { mobileSparePartsDB, computerSparePartsDB, deviceSparePartsDB } from '@/data/subInventoryData';
import { STORAGE_KEYS } from '@/config';
import { MaintenanceOrder } from '@/domain/types';
import { deleteOtherRevenue, upsertOtherRevenue } from '@/data/otherRevenueData';
import { nextInvoiceNumber } from '@/lib/invoiceNumbering';
import { normalizeRepairPartText, repairPartTextError } from '@/domain/repairPartText';

function getIpc() {
  return window.electron?.ipcRenderer;
}

const REPAIR_REVENUE_PREFIX = 'repair-revenue-';
const REPAIRS_KEY = STORAGE_KEYS.REPAIRS;
const REPAIR_PARTS_KEY = STORAGE_KEYS.REPAIR_PARTS;
const REPAIR_TICKET_PARTS_KEY = STORAGE_KEYS.REPAIR_TICKET_PARTS;

function getRepairRevenueId(ticketId: string): string {
    return `${REPAIR_REVENUE_PREFIX}${ticketId}`;
}

function getRepairRevenueAmount(ticket: Partial<RepairTicket>): number {
    const finalCost = Number(ticket.final_cost ?? 0);
    if (finalCost > 0) return finalCost;
    return Number(ticket.package_price ?? ticket.expected_cost ?? 0) || 0;
}

function normalizeRepairPart(part: Partial<RepairPart>): RepairPart {
    const createdAt = String(part.createdAt ?? part.created_at ?? new Date().toISOString());
    const qty = Number(part.qty ?? part.current_stock ?? 0) || 0;
    const minQty = Number(part.min_qty ?? part.min_stock ?? 0) || 0;
    const unitCost = Number(part.unit_cost ?? part.cost_price ?? 0) || 0;
    const sellingPrice = Number(part.selling_price ?? 0) || 0;
    const text = normalizeRepairPartText({
        name: String(part.name ?? ''),
        category: part.category ? String(part.category) : undefined,
        sku: part.sku ? String(part.sku) : undefined,
        brand: part.brand ? String(part.brand) : undefined,
        compatible_models: part.compatible_models ? String(part.compatible_models) : undefined,
        barcode: part.barcode ? String(part.barcode) : undefined,
        color: part.color ? String(part.color) : undefined,
        location: part.location ? String(part.location) : undefined,
        notes: part.notes ? String(part.notes) : undefined,
    });
    return {
        id: String(part.id ?? crypto.randomUUID()),
        name: text.name.trim(),
        category: text.category || undefined,
        sku: text.sku || undefined,
        brand: text.brand || undefined,
        compatible_models: text.compatible_models || undefined,
        unit_cost: unitCost,
        selling_price: sellingPrice,
        qty,
        min_qty: minQty,
        barcode: text.barcode || undefined,
        color: text.color || undefined,
        location: text.location || undefined,
        notes: text.notes || undefined,
        active: part.active ?? true,
        createdAt,
        part_no: part.part_no,
        current_stock: qty,
        min_stock: minQty,
        cost_price: unitCost,
        created_at: createdAt,
    };
}
function loadLocalRepairParts(): RepairPart[] {
    const parts = getStorageItem<RepairPart[]>(REPAIR_PARTS_KEY, []);
    // صفوف قطع التذاكر (فيها ticket_id) بتتخزن في مفتاح منفصل — لو لقيناها
    // هنا (بيانات قديمة) بنستبعدها عشان متظهرش كقطع غيار فاضية الاسم.
    return Array.isArray(parts)
        ? parts.filter((part) => !('ticket_id' in part && part.ticket_id)).map(normalizeRepairPart)
        : [];
}

/**
 * يفصل قطع التذاكر اللي اتخزنت غلط في مفتاح قطع الغيار إلى مفتاحها الخاص.
 * يرجع عدد الصفوف اللي اتنقلت.
 */
export function migrateRepairTicketParts(): number {
    const rows = getStorageItem<Array<Record<string, unknown>>>(REPAIR_PARTS_KEY, []);
    if (!Array.isArray(rows) || rows.length === 0) return 0;
    const ticketRows = rows.filter((row) => row && typeof row === 'object' && 'ticket_id' in row && row.ticket_id);
    if (ticketRows.length === 0) return 0;

    const remaining = rows.filter((row) => !(row && typeof row === 'object' && 'ticket_id' in row && row.ticket_id));
    const existing = getStorageItem<Array<Record<string, unknown>>>(REPAIR_TICKET_PARTS_KEY, []);
    const existingIds = new Set((Array.isArray(existing) ? existing : []).map((row) => String(row?.id ?? '')));
    const merged = [...(Array.isArray(existing) ? existing : []), ...ticketRows.filter((row) => !existingIds.has(String(row.id ?? '')))];

    setStorageItem(REPAIR_TICKET_PARTS_KEY, merged);
    setStorageItem(REPAIR_PARTS_KEY, remaining);
    return ticketRows.length;
}

function saveLocalRepairParts(parts: RepairPart[]): void {
    setStorageItem(REPAIR_PARTS_KEY, parts.map(normalizeRepairPart));
}

function syncRepairRevenue(ticket: RepairTicket | null): void {
    if (!ticket) return;

    const amount = getRepairRevenueAmount(ticket);
    const revenueId = getRepairRevenueId(ticket.id);
    const bucket = getRepairStatusBucket(ticket.status);
    const finished = bucket === 'done' || bucket === 'delivered';

    // الإيراد يُرحّل لصفحة "أرباح أخرى" بعد اكتمال الإصلاح/التسليم فقط،
    // حتى لا تُحتسب تذكرة مفتوحة كربح قبل تنفيذها.
    if (amount <= 0 || !finished) {
        deleteOtherRevenue(revenueId);
        return;
    }

    upsertOtherRevenue({
        id: revenueId,
        date: String(ticket.updatedAt || ticket.createdAt || new Date().toISOString()).slice(0, 10),
        description: `إيراد صيانة ${ticket.ticket_no} - ${ticket.customer_name}`,
        amount,
        category: 'إيراد صيانة',
        addedBy: ticket.updatedBy || ticket.createdBy || 'system',
    });
}

/** 
 * Maps SQLite RepairTicket to legacy MaintenanceOrder format 
 * for compatibility with Dashboard/Reports 
 */
function mapToLegacy(t: RepairTicket, parts: RepairTicketPart[]): MaintenanceOrder {
    const bucket = getRepairStatusBucket(t.status);
    const finished = bucket === 'done' || bucket === 'delivered';
    // Use actual cost from inventory join (partCostPrice) for profit calculation
    const totalCost = computeRepairPartsCost(parts);
    const totalSale = getRepairRevenueAmount(t);
    
    return {
        id: t.id,
        orderNumber: t.ticket_no,
        customerName: t.customer_name,
        customerPhone: t.customer_phone || '',
        date: (t.createdAt || t.created_at || '').slice(0, 10),
        deviceName: t.device_model ?? t.device_type ?? t.device_category ?? 'Unknown',
        deviceCategory: (t.device_category || 'other') as MaintenanceOrder['deviceCategory'],
        issueDescription: t.issue_description ?? t.problem_desc ?? '',
        status: ['received', 'diagnosing', 'repairing', 'waiting_parts', 'pending', 'in_progress', 'testing'].includes(t.status) ? 'in_progress' : 
                ['delivered', 'completed'].includes(t.status) ? 'done' : 'pending',
        spareParts: parts.map(p => ({
            name: p.partName ?? p.name ?? 'قطعة غيار',
            costPrice: (p as { partCostPrice?: number }).partCostPrice || p.unit_cost || p.cost_price || 0,
            salePrice: (p as { partSellingPrice?: number }).partSellingPrice || p.unit_cost || p.unit_price || 0
        })),
        description: t.issue_description ?? t.problem_desc ?? '',
        totalCost: totalCost,
        // تذكرة مفتوحة ليست إيرادًا: التقارير تقرأ أوامر الصيانة القديمة في
        // وضع Electron، فكانت التذاكر المفتوحة/الملغاة تتضخم كأرباح.
        totalSale: finished ? totalSale : 0,
        netProfit: finished ? totalSale - totalCost : 0,
        // MaintenanceOrder requires strings; the legacy snake_case columns are optional.
        createdAt: t.createdAt || t.created_at || '',
        updatedAt: t.updatedAt || t.updated_at || ''
    };
}

// ----------------------------------------------------
// Legacy Sync Bridge
// ----------------------------------------------------
export async function syncRepairsToLegacy(): Promise<void> {
    const ipc = getIpc();
    if (!ipc) return;
    
    try {
        const tickets = await getRepairTickets();
        const legacyOrders: MaintenanceOrder[] = [];
        
        for (const t of tickets) {
            if (t.status === 'cancelled') continue;
            const parts = await getTicketParts(t.id);
            legacyOrders.push(mapToLegacy(t, parts));
        }
        
        setStorageItem(STORAGE_KEYS.MAINTENANCE, legacyOrders);
    } catch (e) {
        console.error("Sync to legacy failed", e);
    }
}

// -- TICKETS --
export async function getRepairTickets(filters?: { status?: string, customerId?: string, search?: string }): Promise<RepairTicket[]> {
    const ipc = getIpc();
    if (!ipc) {
        let tickets = getStorageItem<RepairTicket[]>(REPAIRS_KEY, []);
        if (filters?.status && filters.status !== 'all') tickets = tickets.filter(t => t.status === filters.status);
        if (filters?.customerId) tickets = tickets.filter(t => t.client_id === filters.customerId || t.customer_id === filters.customerId);
        if (filters?.search) tickets = tickets.filter(t => t.customer_name.includes(filters.search!) || t.ticket_no.includes(filters.search!));
        return tickets;
    }
    const result = await ipc.invoke('db:repairs:getTickets', filters);
    return (result || []) as RepairTicket[];
}

export async function getRepairTicket(id: string): Promise<RepairTicket | null> {
    const ipc = getIpc();
    if (!ipc) {
        return getStorageItem<RepairTicket[]>(REPAIRS_KEY, []).find(t => t.id === id) || null;
    }
    const result = await ipc.invoke('db:repairs:getTicket', id);
    return (result || null) as RepairTicket | null;
}

/** حدود مبالغ تذكرة الصيانة: عربون أو تكلفة بترليون جنيه كانت بتتحفظ وترحّل إيراد وهمي. */
function assertRepairAmounts(ticket: Partial<RepairTicket>): void {
    const fields: Array<[unknown, string]> = [
        [ticket.package_price ?? ticket.expected_cost, 'التكلفة التقديرية'],
        [ticket.final_cost, 'التكلفة النهائية'],
        [ticket.deposit_amount, 'العربون'],
    ];
    for (const [raw, label] of fields) {
        if (raw === undefined || raw === null) continue;
        const value = Number(raw);
        if (!Number.isFinite(value) || value < 0) {
            throw new Error(`${label} لا يمكن أن تكون سالبة`);
        }
        if (value > MAX_MONEY_AMOUNT) {
            throw new Error(`${label} أكبر من الحد المسموح (${MAX_MONEY_AMOUNT.toLocaleString('en-US')} ج.م)`);
        }
    }
}

export async function addRepairTicket(ticket: Partial<RepairTicket>): Promise<RepairTicket> {
    assertRepairAmounts(ticket);
    const textError = repairTicketTextError(ticket as never);
    if (textError) throw new Error(textError);
    const ipc = getIpc();
    if (!ipc) {
        const tickets = getStorageItem<RepairTicket[]>(REPAIRS_KEY, []);
        const ticketNo = ticket.ticket_no && String(ticket.ticket_no).trim()
            ? String(ticket.ticket_no).trim()
            : nextInvoiceNumber('repair', tickets.map(t => t.ticket_no));
        const newTicket = { id: crypto.randomUUID(), ticket_no: ticketNo, createdAt: new Date().toISOString(), ...ticket } as RepairTicket;
        tickets.push(newTicket);
        setStorageItem(REPAIRS_KEY, tickets);
        syncRepairRevenue(newTicket);
        return newTicket;
    }
    const result = await ipc.invoke('db:repairs:addTicket', ticket);
    syncRepairRevenue(result as RepairTicket);
    await syncRepairsToLegacy();
    return result as RepairTicket;
}

export async function updateRepairTicket(id: string, updates: Partial<RepairTicket>): Promise<RepairTicket> {
    assertRepairAmounts(updates);
    const textError = repairTicketTextError(updates as never);
    if (textError) throw new Error(textError);
    const ipc = getIpc();
    if (!ipc) {
        const tickets = getStorageItem<RepairTicket[]>(REPAIRS_KEY, []);
        const idx = tickets.findIndex(t => t.id === id);
        if (idx !== -1) {
            tickets[idx] = { ...tickets[idx], ...updates, updatedAt: new Date().toISOString() };
            setStorageItem(REPAIRS_KEY, tickets);
            syncRepairRevenue(tickets[idx]);
            return tickets[idx];
        }
        throw new Error("Ticket not found");
    }
    const result = await ipc.invoke('db:repairs:updateTicket', id, updates);
    syncRepairRevenue(result as RepairTicket);
    await syncRepairsToLegacy();
    return result as RepairTicket;
}

export async function deleteRepairTicket(id: string): Promise<boolean> {
    const ipc = getIpc();
    if (!ipc) {
        let tickets = getStorageItem<RepairTicket[]>(REPAIRS_KEY, []);
        tickets = tickets.filter(t => t.id !== id);
        setStorageItem(REPAIRS_KEY, tickets);
        deleteOtherRevenue(getRepairRevenueId(id));
        return true;
    }
    const result = await ipc.invoke('db:repairs:deleteTicket', id);
    deleteOtherRevenue(getRepairRevenueId(id));
    await syncRepairsToLegacy();
    return !!result;
}

// -- EVENTS --
export async function getRepairEvents(ticketId: string): Promise<RepairEvent[]> {
    const ipc = getIpc();
    if (!ipc) return [] as RepairEvent[];
    const result = await ipc.invoke('db:repairs:getEvents', ticketId);
    return (result || []) as RepairEvent[];
}

export async function logRepairEvent(event: Partial<RepairEvent>): Promise<RepairEvent> {
    const ipc = getIpc();
    if (!ipc) throw new Error("IPC not found");
    const result = await ipc.invoke('db:repairs:addEvent', event);
    return result as RepairEvent;
}

// -- PARTS --
export async function getRepairParts(): Promise<RepairPart[]> {
    const ipc = getIpc();
    if (!ipc) return loadLocalRepairParts();
    const result = await ipc.invoke('db:repairs:getParts');
    return (result || []) as RepairPart[];
}

export async function getRepairPart(id: string): Promise<RepairPart | null> {
    const ipc = getIpc();
    if (!ipc) return loadLocalRepairParts().find((part) => part.id === id) || null;
    const result = await ipc.invoke('db:repairs:getPart', id);
    return (result || null) as RepairPart | null;
}

/** يمنع حفظ قطعة غيار بسعر سالب أو ضخم (1e15) يكسر تقارير المخزون والأرباح. */
export function repairPartPricesError(part: Partial<RepairPart>): string | null {
    return itemPricesError({
        costPrice: Number(part.unit_cost ?? part.cost_price ?? 0),
        sellingPrice: Number(part.selling_price ?? 0),
    });
}

export async function addRepairPart(part: Partial<RepairPart>): Promise<RepairPart> {
    const priceError = repairPartPricesError(part);
    if (priceError) throw new Error(priceError);
    const partTextError = repairPartTextError(part);
    if (partTextError) throw new Error(partTextError);
    const ipc = getIpc();
    if (!ipc) {
        const newPart = normalizeRepairPart({
            ...part,
            id: crypto.randomUUID(),
            createdAt: new Date().toISOString(),
            active: part.active ?? true,
        });
        saveLocalRepairParts([...loadLocalRepairParts(), newPart]);
        return newPart;
    }
    const result = await ipc.invoke('db:repairs:addPart', part);
    return result as RepairPart;
}

export async function updateRepairPart(id: string, updates: Partial<RepairPart>): Promise<RepairPart> {
    const priceError = repairPartPricesError(updates);
    if (priceError) throw new Error(priceError);
    const partTextError = repairPartTextError(updates);
    if (partTextError) throw new Error(partTextError);
    const ipc = getIpc();
    if (!ipc) {
        const parts = loadLocalRepairParts();
        const index = parts.findIndex((part) => part.id === id);
        if (index === -1) {
            throw new Error("Repair part not found");
        }
        const updatedPart = normalizeRepairPart({
            ...parts[index],
            ...updates,
            id,
            createdAt: parts[index].createdAt,
        });
        parts[index] = updatedPart;
        saveLocalRepairParts(parts);
        return updatedPart;
    }
    const result = await ipc.invoke('db:repairs:updatePart', id, updates);
    return result as RepairPart;
}

// -- TICKET PARTS --
export async function getTicketParts(ticketId: string): Promise<RepairTicketPart[]> {
    const ipc = getIpc();
    if (!ipc) {
        return getStorageItem<RepairTicketPart[]>(REPAIR_TICKET_PARTS_KEY, []).filter(p => p.ticket_id === ticketId);
    }
    const result = await ipc.invoke('db:repairs:getTicketParts', ticketId);
    return (result || []) as RepairTicketPart[];
}

/**
 * إضافة/حذف قطعة غيار كانت لا تحدّث partsCost على التذكرة إلا بعد الضغط على
 * "حفظ"؛ فلو أضاف الفني قطعة ثم أغلق الصفحة، ربح الصيانة يبقى محسوبًا بسعر
 * البيع بدل التكلفة. نعيد حساب التكلفة مباشرة في وضع الويب.
 */
function refreshLocalTicketPartsCost(ticketId: string): void {
    if (!ticketId) return;
    const tickets = getStorageItem<RepairTicket[]>(REPAIRS_KEY, []);
    const index = tickets.findIndex((ticket) => ticket.id === ticketId);
    if (index < 0) return;
    const parts = getStorageItem<RepairTicketPart[]>(REPAIR_TICKET_PARTS_KEY, [])
        .filter((part) => part.ticket_id === ticketId);
    const updated: RepairTicket = {
        ...tickets[index],
        partsCost: computeRepairPartsCost(parts),
        updatedAt: new Date().toISOString(),
    };
    tickets[index] = updated;
    setStorageItem(REPAIRS_KEY, tickets);
    syncRepairRevenue(updated);
}

export async function addTicketPart(ticketPart: Partial<RepairTicketPart>): Promise<RepairTicketPart> {
    const ipc = getIpc();
    if (!ipc) {
        const parts = getStorageItem<RepairTicketPart[]>(REPAIR_TICKET_PARTS_KEY, []);
        const newPart = { id: crypto.randomUUID(), createdAt: new Date().toISOString(), ...ticketPart } as RepairTicketPart;
        parts.push(newPart);
        setStorageItem(REPAIR_TICKET_PARTS_KEY, parts);
        refreshLocalTicketPartsCost(newPart.ticket_id);
        return newPart;
    }
    const result = await ipc.invoke('db:repairs:addTicketPart', ticketPart);
    await syncRepairsToLegacy();
    return result as RepairTicketPart;
}

export async function removeTicketPart(id: string): Promise<boolean> {
    const ipc = getIpc();
    if (!ipc) {
        let parts = getStorageItem<RepairTicketPart[]>(REPAIR_TICKET_PARTS_KEY, []);
        const removed = parts.find(p => p.id === id);
        parts = parts.filter(p => p.id !== id);
        setStorageItem(REPAIR_TICKET_PARTS_KEY, parts);
        if (removed) refreshLocalTicketPartsCost(removed.ticket_id);
        return true;
    }
    const result = await ipc.invoke('db:repairs:removeTicketPart', id);
    await syncRepairsToLegacy();
    return !!result;
}

/**
 * سعر شراء القطعة من مخزون قطع الغيار (وليس سعر بيعها للعميل).
 * في وضع الويب لا يوجد join مع جدول المخزون، فكانت التكلفة بتتحسب بسعر
 * البيع وربح كل تذكرة صيانة فيها قطع يكون أقل من الحقيقي.
 */
export function getRepairPartCostPrice(partId?: string): number | undefined {
    if (!partId) return undefined;
    for (const db of Object.values(SUB_INVENTORY_BY_TYPE)) {
        const found = db.get().find((item) => item.id === partId);
        if (found) return Number(found.costPrice) || 0;
    }
    return undefined;
}

/** تكلفة قطع تذكرة صيانة: شراء المخزون أولاً ثم السعر المخزَّن كبديل. */
export function computeRepairPartsCost(
    parts: Array<Partial<RepairTicketPart> & { partCostPrice?: number }>,
): number {
    return parts.reduce((sum, part) => {
        const qty = Number(part.qty || part.quantity || 0);
        const inventoryCost = part.partCostPrice ?? getRepairPartCostPrice(part.part_id);
        const costPerUnit = inventoryCost ?? Number(part.unit_cost || part.cost_price || 0);
        return sum + costPerUnit * qty;
    }, 0);
}

// -- ACCESSORY SPARE PARTS (for repair integration) --
const SUB_INVENTORY_BY_TYPE: Record<string, { get: () => Array<{ id: string; name: string; quantity: number; minStock?: number; costPrice: number; salePrice: number; barcode?: string; category?: string; brand?: string }>; update: (id: string, updates: Record<string, unknown>) => void }> = {
    mobile_spare_part: mobileSparePartsDB,
    computer_spare_part: computerSparePartsDB,
    device_spare_part: deviceSparePartsDB,
};

/** يخصم (أو يعيد) كمية قطعة غيار من مخزون قطع الغيار المحلي. يستخدم في نسخة الويب. */
export function adjustSubInventoryStock(inventoryType: string | undefined, partId: string, delta: number): void {
    if (!inventoryType || !partId || partId.startsWith('custom-') || delta === 0) return;
    const db = SUB_INVENTORY_BY_TYPE[inventoryType];
    if (!db) return;
    const item = db.get().find((row) => row.id === partId);
    if (!item) return;
    db.update(partId, { quantity: Math.max(0, Number(item.quantity || 0) + delta) });
}

export async function getAccessoryPartsForRepair(inventoryType?: string): Promise<AccessoryRepairPart[]> {
    const ipc = getIpc();
    if (!ipc) {
        const db = inventoryType ? SUB_INVENTORY_BY_TYPE[inventoryType] : undefined;
        if (!db) return [];
        return db.get()
            .filter((item) => Number(item.quantity || 0) > 0)
            .map((item) => ({
                id: item.id,
                name: item.name,
                quantity: Number(item.quantity || 0),
                minStock: Number(item.minStock || 0),
                costPrice: Number(item.costPrice || 0),
                salePrice: Number(item.salePrice || 0),
                inventoryType: inventoryType as string,
                source: 'accessories' as const,
                barcode: item.barcode,
                category: item.category,
                brand: item.brand,
            }));
    }
    const result = await ipc.invoke('db:repairs:getAccessoryParts', inventoryType);
    return ((result || []) as Array<Record<string, unknown>>).map((part) => ({
        id: String(part.id ?? ''),
        name: String(part.name ?? ''),
        quantity: Number(part.quantity ?? 0) || 0,
        minStock: Number(part.minStock ?? 0) || 0,
        costPrice: Number(part.costPrice ?? part.newCostPrice ?? 0) || 0,
        salePrice: Number(part.salePrice ?? 0) || 0,
        inventoryType: String(part.inventoryType ?? ''),
        source: 'accessories',
        barcode: typeof part.barcode === 'string' ? part.barcode : undefined,
        category: typeof part.category === 'string' ? part.category : undefined,
        brand: typeof part.brand === 'string' ? part.brand : undefined,
    }));
}
