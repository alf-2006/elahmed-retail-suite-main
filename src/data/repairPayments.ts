// ============================================================
// تسوية خزنة تذكرة الصيانة عند الحفظ
// - تذكرة جديدة تُنشأ "تم التسليم" كانت تحفظ السعر بدون أي فلوس في الخزنة.
// - تذكرة مسلَّمة تُرجع لحالة مفتوحة كانت تفضل فلوسها مودعة رغم إلغاء التسليم.
// ============================================================
import { normalizeRepairStatus } from '@/data/repairsData';
import { recordDefaultWalletMovement, syncRepairTicketPayment } from '@/data/walletsData';

export interface RepairWalletTicket {
  id: string;
  ticketNumber: string;
  customerName: string;
}

export interface RepairWalletInput {
  ticket: RepairWalletTicket;
  status: string | undefined | null;
  /** السعر النهائي أو التقديري المعتمد للتذكرة. */
  price: number;
  /** العربون المدفوع مقدمًا (يُسجَّل مرة واحدة عند الإنشاء فقط). */
  deposit?: number;
  isNew?: boolean;
  /** الحالة قبل التعديل (للتذاكر القديمة). */
  wasDelivered?: boolean;
}

export interface RepairWalletResult {
  delivered: boolean;
  depositPosted: number;
  /** التغيير المسجل على الخزنة (موجب إيداع، سالب سحب). */
  walletDelta: number;
  reopened: boolean;
}

export function repairTicketPrice(ticket: { final_cost?: unknown; package_price?: unknown; expected_cost?: unknown }): number {
  const price = Number(ticket.final_cost ?? 0) || Number(ticket.package_price ?? 0) || Number(ticket.expected_cost ?? 0);
  return Number.isFinite(price) && price > 0 ? price : 0;
}

/** يسجل أثر التذكرة على المحفظة الافتراضية حسب حالتها الجديدة والقديمة. */
export async function settleRepairTicketWallet(input: RepairWalletInput): Promise<RepairWalletResult> {
  const delivered = normalizeRepairStatus(input.status) === 'delivered';
  const price = Math.max(0, Number(input.price) || 0);
  let depositPosted = 0;
  let walletDelta = 0;

  const deposit = input.isNew ? Math.max(0, Number(input.deposit ?? 0) || 0) : 0;
  if (deposit > 0) {
    await recordDefaultWalletMovement(
      'deposit',
      deposit,
      `عربون صيانة ${input.ticket.ticketNumber} — ${input.ticket.customerName}`,
      input.ticket.id,
      'repair_deposit',
    );
    depositPosted = deposit;
  }

  if (delivered) {
    // مزامنة السعر الكامل: بتسجل الفرق بس لو فيه عربون أو تحصيل سابق
    walletDelta = await syncRepairTicketPayment(input.ticket, price);
  } else if (input.wasDelivered) {
    // إرجاع تذكرة مسلَّمة لحالة مفتوحة: نرد كل المحصَّل من الخزنة
    walletDelta = await syncRepairTicketPayment(input.ticket, 0);
  }

  return {
    delivered,
    depositPosted,
    walletDelta: Math.round((walletDelta + depositPosted) * 100) / 100,
    reopened: !delivered && !!input.wasDelivered,
  };
}
