// ============================================================
// توزيع دفعة المورد على فواتير الشراء غير المسددة (الأقدم أولاً)
// ============================================================

export interface SupplierPayableInvoice {
  id: string;
  invoiceNumber?: string;
  createdAt: string;
  remaining: number;
}

export interface SupplierPaymentAllocation {
  invoiceId: string;
  invoiceNumber?: string;
  amount: number;
}

export interface SupplierPaymentPlan {
  allocations: SupplierPaymentAllocation[];
  /** المبلغ الذي لم يجد فاتورة له (رصيد افتتاحي قديم على المورد). */
  unallocated: number;
}

const EPS = 0.005;

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * توزع الدفعة على الفواتير غير المسددة من الأقدم إلى الأحدث،
 * بحيث لا تتجاوز دفعة أي فاتورة المتبقي عليها، والباقي يظل غير مخصص.
 */
export function allocateSupplierPayment(
  invoices: SupplierPayableInvoice[],
  amount: number,
): SupplierPaymentPlan {
  const total = Number.isFinite(amount) && amount > 0 ? roundMoney(amount) : 0;
  const ordered = [...invoices]
    .filter((invoice) => Number.isFinite(invoice.remaining) && invoice.remaining > EPS)
    .sort((a, b) => {
      const byDate = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      if (byDate !== 0 && !Number.isNaN(byDate)) return byDate;
      return (a.invoiceNumber ?? '').localeCompare(b.invoiceNumber ?? '');
    });

  const allocations: SupplierPaymentAllocation[] = [];
  let left = total;
  for (const invoice of ordered) {
    if (left <= EPS) break;
    const pay = roundMoney(Math.min(left, invoice.remaining));
    if (pay <= EPS) continue;
    allocations.push({ invoiceId: invoice.id, invoiceNumber: invoice.invoiceNumber, amount: pay });
    left = roundMoney(left - pay);
  }
  return { allocations, unallocated: left > EPS ? left : 0 };
}
