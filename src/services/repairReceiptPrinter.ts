import type { RepairTicket, RepairTicketPart } from '@/data/repairsData';
import { normalizeRepairStatus } from '@/data/repairsData';
import { getConfiguredReceiptPaperWidth, receiptPaperPadding } from '@/lib/receiptPaper';

const STATUS_LABELS: Record<string, string> = {
  received: 'استلام',
  diagnosing: 'فحص وتشخيص',
  repairing: 'قيد الإصلاح',
  waiting_parts: 'بانتظار القطع',
  testing: 'اختبار ومراجعة',
  ready: 'جاهز للتسليم',
  delivered: 'تم التسليم',
  cancelled: 'ملغي',
};

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function formatRepairReceiptCurrency(value: number): string {
  return `${(Number(value) || 0).toLocaleString('en-US')} ج.م`;
}

function currencyHtml(value: number): string {
  const amount = formatRepairReceiptCurrency(value).replace(' ج.م', '');
  return `<span class="amount">${amount}</span> <span class="currency">ج.م</span>`;
}

export function getRepairTicketDeviceLabel(ticket: Partial<RepairTicket>): string {
  const brand = String(ticket.device_brand ?? '').trim();
  const model = String(ticket.device_model ?? ticket.device_type ?? '').trim();

  if (!brand) return model || '—';
  if (!model) return brand;
  if (model.toLowerCase().startsWith(brand.toLowerCase())) return model;

  return `${brand} ${model}`.trim();
}

export interface RepairReceiptOptions {
  /** Barcode HTML is rendered by the page so this builder stays DOM/library agnostic. */
  barcodeHtml?: string;
}

export function buildRepairReceiptHtml(
  ticket: RepairTicket,
  parts: RepairTicketPart[] = [],
  options: RepairReceiptOptions = {},
): string {
  const paperMm = getConfiguredReceiptPaperWidth();
  const paddingMm = receiptPaperPadding(paperMm);
  const status = normalizeRepairStatus(ticket.status);
  const statusLabel = STATUS_LABELS[status] || status;
  const estimate = Number(ticket.package_price || ticket.expected_cost || 0);
  const finalCost = ticket.final_cost != null ? Number(ticket.final_cost) : estimate;
  const deposit = Math.max(0, Number(ticket.deposit_amount ?? 0) || 0);
  const remaining = Math.max(0, Math.round((finalCost - deposit) * 100) / 100);
  const partsRows = parts.map((part) => {
    const name = part.partName ?? part.name ?? part.part_id;
    const qty = Number(part.qty ?? part.quantity ?? 1) || 1;
    const unit = Number(part.unit_price ?? part.unit_cost ?? part.total_price ?? 0) || 0;
    return `<tr><td>${escapeHtml(name)}</td><td>${qty}</td><td>${currencyHtml(unit * qty)}</td></tr>`;
  }).join('');
  const barcodeHtml = options.barcodeHtml || '';
  const deviceLabel = getRepairTicketDeviceLabel(ticket);
  const createdAt = ticket.createdAt || ticket.created_at || '';

  return `<html dir="rtl" lang="ar"><head><meta charset="UTF-8"><title>إيصال صيانة</title>
  <style>
    @page { size: ${paperMm}mm auto; margin: 0; }
    * { box-sizing: border-box; }
    body {
      font-family: 'Tajawal', 'Arial', sans-serif;
      width: ${paperMm}mm;
      max-width: ${paperMm}mm;
      padding: ${paddingMm}mm;
      margin: 0 auto;
      color: #111827;
      direction: rtl;
      overflow-wrap: anywhere;
      word-break: break-word;
    }
    h2{text-align:center;font-size:1.6em;margin:0 0 6px;color:#1d4ed8;overflow-wrap:anywhere;}
    .sub{text-align:center;color:#6b7280;font-size:.9em;margin-bottom:24px;overflow-wrap:anywhere;}
    table{width:100%;border-collapse:collapse;margin-top:20px;table-layout:fixed;}
    td,th{padding:12px;border:1px solid #e5e7eb;text-align:right;vertical-align:top;overflow-wrap:anywhere;word-break:break-word;}
    .details-table th{width:36%;}
    .parts-table th:nth-child(1){width:50%;}
    .parts-table th:nth-child(2){width:18%;}
    .parts-table th:nth-child(3){width:32%;}
    .total-box{background:#f8fafc;border:2px dashed #cbd5e1;padding:16px;margin-top:24px;border-radius:12px;}
    .total-row{display:flex;justify-content:space-between;gap:8px;margin-bottom:8px;font-weight:700;overflow-wrap:anywhere;}
    .total-row > span{min-width:0;overflow-wrap:anywhere;}
    .status{display:inline-block;padding:6px 14px;border-radius:999px;background:#e0f2fe;color:#0369a1;font-weight:700;overflow-wrap:anywhere;}
    .barcode{text-align:center;margin:12px 0;overflow:hidden;}
    .barcode svg{max-width:100%;height:auto;}
    .footer{margin-top:32px;text-align:center;font-size:.85em;color:#64748b;line-height:1.7;overflow-wrap:anywhere;}
    /* Thermal density: wrap words/fields, never the digits of an amount. */
    body{font-size:${paperMm === 58 ? 8.5 : 10}pt;}
    td,th{padding:${paperMm === 58 ? 1 : 2}mm;}
    th{word-break:normal;overflow-wrap:normal;}
    .details-table th{font-size:${paperMm === 58 ? 8 : 10}pt;}
    .parts-table th{font-size:${paperMm === 58 ? 7 : 9}pt;white-space:nowrap;}
    .parts-table th:nth-child(1){width:41%;}
    .parts-table th:nth-child(2){width:19%;}
    .parts-table th:nth-child(3){width:40%;}
    .parts-table td:last-child{font-size:${paperMm === 58 ? 7 : 9}pt;}
    .amount,.currency{display:inline-block;white-space:nowrap;}
    .amount{direction:ltr;unicode-bidi:isolate;font-variant-numeric:tabular-nums;}
    .total-box{padding:${paperMm === 58 ? 2 : 3}mm;}
    .total-row > span:first-child{flex:1;}
    .total-row > span:last-child{flex-shrink:0;text-align:left;}
    .details-table tr:nth-child(2) td,.details-table tr:nth-child(5) td{direction:ltr;unicode-bidi:isolate;white-space:nowrap;}
    @media print { body { width: ${paperMm}mm; max-width: ${paperMm}mm; } }
  </style></head><body>
  <h2>إيصال استلام صيانة</h2>
  <div class="sub">رقم الطلب: <strong>${escapeHtml(ticket.ticket_no)}</strong> — الحالة: <span class="status">${escapeHtml(statusLabel)}</span></div>
  <table class="details-table">
    <tbody>
      <tr><th>العميل</th><td>${escapeHtml(ticket.customer_name)}</td></tr>
      <tr><th>الجوال</th><td>${escapeHtml(ticket.customer_phone || '—')}</td></tr>
      <tr><th>التاريخ</th><td>${new Date(createdAt).toLocaleDateString('ar-EG')}</td></tr>
      <tr><th>الجهاز</th><td>${escapeHtml(deviceLabel)}</td></tr>
      <tr><th>الرقم التسلسلي</th><td>${escapeHtml(ticket.imei_or_serial ?? ticket.serial_number ?? '—')}</td></tr>
      <tr><th>الملحقات</th><td>${escapeHtml(ticket.accessories_received ?? ticket.accessories ?? 'لا يوجد')}</td></tr>
      <tr><th>العطل</th><td>${escapeHtml(ticket.issue_description ?? ticket.problem_desc ?? '—')}</td></tr>
    </tbody>
  </table>
  ${partsRows ? `<table class="parts-table"><thead><tr><th>القطعة</th><th>الكمية</th><th>الإجمالي</th></tr></thead><tbody>${partsRows}</tbody></table>` : ''}
  <div class="total-box">
    <div class="total-row"><span>التكلفة التقديرية:</span><span>${currencyHtml(estimate)}</span></div>
    <div class="total-row"><span>التكلفة النهائية:</span><span>${ticket.final_cost != null ? currencyHtml(Number(ticket.final_cost)) : 'لم تحدد بعد'}</span></div>
    <div class="total-row"><span>العربون المدفوع:</span><span>${currencyHtml(deposit)}</span></div>
    <div class="total-row"><span>المتبقي عند التسليم:</span><span>${currencyHtml(remaining)}</span></div>
  </div>
  ${ticket.receipt_notes ? `<div class="footer" style="color:#334155">ملاحظات: ${escapeHtml(ticket.receipt_notes)}</div>` : ''}
  <div class="barcode">${barcodeHtml}</div>
  <div class="footer">يرجى الاحتفاظ بالإيصال حتى التسليم النهائي.</div>
  </body></html>`;
}
