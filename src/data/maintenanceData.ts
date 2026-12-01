// ============================================================
// Maintenance Orders — Data Layer
// ============================================================

import { MaintenanceOrder } from '@/domain/types';
import { getStorageItem, setStorageItem } from '@/lib/localStorageHelper';
import { STORAGE_KEYS } from '@/config';

const KEY = STORAGE_KEYS.MAINTENANCE;

/** يحوّل تذكرة صيانة (من صفحة الصيانة) إلى صيغة أمر صيانة للإحصاءات. */
export function repairTicketToOrder(ticket: RepairTicket): MaintenanceOrder {
    const bucket = getRepairStatusBucket(ticket.status);
    // الإيراد يُحتسب فقط بعد اكتمال الإصلاح أو التسليم، حتى لا يتضخم الربح بتذاكر ما زالت مفتوحة.
    const finished = bucket === 'done' || bucket === 'delivered';
    const agreedPrice = Number(ticket.final_cost ?? 0) > 0
        ? Number(ticket.final_cost)
        : Number(ticket.package_price ?? ticket.expected_cost ?? 0);
    const sale = finished ? agreedPrice : 0;
    const cost = Number(ticket.partsCost ?? 0);
    const deviceCategory = ['mobile', 'tablet', 'computer', 'laptop', 'device', 'other'].includes(ticket.device_category ?? '')
        ? (ticket.device_category as MaintenanceOrder['deviceCategory'])
        : 'other';
    return {
        id: ticket.id,
        orderNumber: ticket.ticket_no,
        customerName: ticket.customer_name,
        customerPhone: ticket.customer_phone,
        date: ticket.createdAt,
        deviceName: ticket.device_model || ticket.device_type || '',
        deviceCategory,
        issueDescription: ticket.issue_description,
        spareParts: [],
        totalCost: cost,
        totalSale: sale,
        netProfit: finished ? sale - cost : 0,
        status: bucket === 'delivered' ? 'delivered' : bucket === 'done' ? 'done' : bucket === 'in_progress' ? 'in_progress' : 'pending',
        description: ticket.internal_notes ?? '',
        createdAt: ticket.createdAt,
        updatedAt: ticket.updatedAt || ticket.createdAt,
    };
}

/**
 * أوامر الصيانة للإحصاءات: تذاكر صفحة الصيانة (gx_repairs) هي المصدر الأساسي،
 * مع دمج أي أوامر قديمة من المتجر القديم بدون تكرار. التذاكر الملغاة مستبعدة.
 */
export function getMaintenanceOrders(): MaintenanceOrder[] {
    const legacy = getStorageItem<MaintenanceOrder[]>(KEY, []);
    const tickets = getStorageItem<RepairTicket[]>(STORAGE_KEYS.REPAIRS, [])
        .filter(t => t.status !== 'cancelled')
        .map(repairTicketToOrder);
    const seen = new Set(tickets.map(o => o.id));
    return [...tickets, ...legacy.filter(o => !seen.has(o.id) && String(o.status) !== 'cancelled')];
}

export function saveMaintenanceOrders(orders: MaintenanceOrder[]): void {
    setStorageItem(KEY, orders);
}

export function addMaintenanceOrder(
    order: Omit<MaintenanceOrder, 'id' | 'orderNumber' | 'totalCost' | 'totalSale' | 'netProfit' | 'createdAt' | 'updatedAt'>
): MaintenanceOrder {
    const all = getMaintenanceOrders();
    const totalCost = order.spareParts.reduce((s, p) => s + p.costPrice, 0);
    const totalSale = order.spareParts.reduce((s, p) => s + p.salePrice, 0);
    const newOrder: MaintenanceOrder = {
        ...order,
        id: crypto.randomUUID(),
        orderNumber: `MNT-${(all.length + 1).toString().padStart(4, '0')}`,
        totalCost,
        totalSale,
        netProfit: totalSale - totalCost,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
    };
    saveMaintenanceOrders([...all, newOrder]);
    return newOrder;
}

export function updateMaintenanceOrder(id: string, updates: Partial<MaintenanceOrder>): void {
    const all = getMaintenanceOrders();
    saveMaintenanceOrders(all.map(o => {
        if (o.id !== id) return o;
        const merged = { ...o, ...updates, updatedAt: new Date().toISOString() };
        // Recalculate totals if spareParts changed
        if (updates.spareParts) {
            merged.totalCost = updates.spareParts.reduce((s, p) => s + p.costPrice, 0);
            merged.totalSale = updates.spareParts.reduce((s, p) => s + p.salePrice, 0);
            merged.netProfit = merged.totalSale - merged.totalCost;
        }
        return merged;
    }));
}

export function deleteMaintenanceOrder(id: string): void {
    saveMaintenanceOrders(getMaintenanceOrders().filter(o => o.id !== id));
}

// ============================================================
// Profit & Parts Cost Tracking (Uses repairsData SQLite)
// ============================================================

import { RepairTicket, getRepairStatusBucket } from './repairsData';

export function getTodayPartsCost(): number {
    const tickets = getStorageItem<RepairTicket[]>(STORAGE_KEYS.REPAIRS, []);
    const today = new Date().toISOString().split('T')[0];
    
    return tickets
        .filter(t => ['done', 'delivered'].includes(getRepairStatusBucket(t.status)))
        .filter(t => t.createdAt?.startsWith(today) || t.updatedAt?.startsWith(today) || t.completedAt?.startsWith(today))
        .reduce((sum, t) => sum + (Number(t.partsCost) || 0), 0);
}

export function getTodayMaintenanceNetProfit(): number {
    const tickets = getStorageItem<RepairTicket[]>(STORAGE_KEYS.REPAIRS, []);
    const today = new Date().toISOString().split('T')[0];
    
    const todayRevenue = tickets
        .filter(t => ['done', 'delivered'].includes(getRepairStatusBucket(t.status)))
        .filter(t => t.createdAt?.startsWith(today) || t.updatedAt?.startsWith(today) || t.completedAt?.startsWith(today))
        .reduce((sum, t) => sum + (Number(t.final_cost || t.package_price) || 0), 0);
        
    return todayRevenue - getTodayPartsCost();
}
