// ============================================================
// ELAHMED RETAIL OS — Invoice Printer
// 80mm thermal receipt printing with Arabic layout
// ============================================================

import { Sale } from '@/domain/types';
import { STORAGE_KEYS } from '@/config';
import { printHtml } from '@/lib/printHtml';
import { getConfiguredReceiptPaperWidth, receiptPaperPadding } from '@/lib/receiptPaper';

// Safe number formatting to avoid IEEE 754 float errors
function fmtMoney(amount: number): number {
  return Math.round(amount * 100) / 100;
}

/** إعدادات قالب الفاتورة كما يحفظها تبويب «إعدادات الفواتير». */
interface InvoiceTemplateSettings {
  showDate: boolean;
  showInvoiceNo: boolean;
  showClientDetails: boolean;
  showPaymentMethod: boolean;
  footerMessage: string;
}

export const DEFAULT_INVOICE_TEMPLATE: InvoiceTemplateSettings = {
  showDate: true,
  showInvoiceNo: true,
  showClientDetails: true,
  showPaymentMethod: true,
  footerMessage: 'شكراً لزيارتكم',
};

export function getInvoiceTemplateSettings(): InvoiceTemplateSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.INVOICE_SETTINGS);
    const parsed = raw ? JSON.parse(raw) : {};
    const bool = (value: unknown, fallback: boolean) => (typeof value === 'boolean' ? value : fallback);
    return {
      showDate: bool(parsed?.showDate, DEFAULT_INVOICE_TEMPLATE.showDate),
      showInvoiceNo: bool(parsed?.showInvoiceNo, DEFAULT_INVOICE_TEMPLATE.showInvoiceNo),
      showClientDetails: bool(parsed?.showClientDetails, DEFAULT_INVOICE_TEMPLATE.showClientDetails),
      showPaymentMethod: bool(parsed?.showPaymentMethod, DEFAULT_INVOICE_TEMPLATE.showPaymentMethod),
      footerMessage:
        typeof parsed?.footerMessage === 'string' && parsed.footerMessage.trim()
          ? parsed.footerMessage.trim()
          : DEFAULT_INVOICE_TEMPLATE.footerMessage,
    };
  } catch {
    return { ...DEFAULT_INVOICE_TEMPLATE };
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

interface ShopInfo {
  nameAr: string;
  legalSuffix: string;
  address: string;
  phone: string;
}

const DEFAULT_SHOP_INFO: ShopInfo = {
  nameAr: 'الأحمد',
  legalSuffix: '',
  address: 'للموبيلات والإكسسوارات',
  phone: '',
};

export function buildInvoiceHtml(sale: Sale): string {
  const settingsRaw = localStorage.getItem(STORAGE_KEYS.APP_SETTINGS);
  const settings = settingsRaw ? JSON.parse(settingsRaw) : {};

  const shopInfo: ShopInfo = {
    nameAr: settings.companyName || DEFAULT_SHOP_INFO.nameAr,
    legalSuffix: typeof settings.companySuffix === 'string' ? settings.companySuffix.trim() : DEFAULT_SHOP_INFO.legalSuffix,
    address: settings.branchAddress || DEFAULT_SHOP_INFO.address,
    phone: settings.shopPhone || DEFAULT_SHOP_INFO.phone,
  };
  const date = new Date(sale.date);
  const dateStr = date.toLocaleDateString('ar-EG');
  const timeStr = date.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });

  const paymentLabel = sale.paymentMethod === 'cash' ? 'نقدي' :
    sale.paymentMethod === 'card' ? 'بطاقة' :
      sale.paymentMethod === 'credit' ? 'آجل — دين عميل' : 'تقسيم';

  const template = getInvoiceTemplateSettings();
  // Paper width follows the «عرض الورقة» setting (80mm / 58mm).
  const paperMm = getConfiguredReceiptPaperWidth();
  const paddingMm = receiptPaperPadding(paperMm);
  const fontPt = paperMm === 58 ? 8.5 : 10;
  const splitDetail =
    sale.paymentMethod === 'split' && (sale.cashAmount || sale.cardAmount)
      ? ` (نقدي ${fmtMoney(sale.cashAmount || 0).toFixed(2)} / بطاقة ${fmtMoney(sale.cardAmount || 0).toFixed(2)})`
      : '';
  const lineDiscountTotal = fmtMoney(sale.items.reduce((sum, item) => sum + (item.lineDiscount || 0), 0));
  const statusBanner = sale.status === 'returned'
    ? '<div class="status-badge">فاتورة مرتجعة بالكامل</div>'
    : sale.voidedAt
      ? '<div class="status-badge">فاتورة ملغاة</div>'
      : '';

  const html = `
    <!DOCTYPE html>
    <html dir="rtl">
    <head>
      <meta charset="UTF-8">
      <title>فاتورة - ${escapeHtml(sale.invoiceNumber)}</title>
      <style>
        @page { size: auto; margin: 0; }
        * { box-sizing: border-box; }
        body {
          font-family: 'Arial', 'Noto Sans Arabic', sans-serif;
          width: ${paperMm}mm;
          max-width: ${paperMm}mm;
          margin: 0 auto;
          padding: ${paddingMm}mm;
          font-size: ${fontPt}pt;
          direction: rtl;
          overflow-wrap: anywhere;
          word-break: break-word;
        }
        .header {
          text-align: center;
          border-bottom: 2px dashed #000;
          padding-bottom: 5mm;
          margin-bottom: 5mm;
        }
        .logo { font-size: 20pt; font-weight: bold; margin-bottom: 2mm; }
        .shop-name-en { font-size: 18pt; font-weight: bold; color: #333; }
        .shop-info { font-size: 9pt; color: #666; margin-top: 2mm; }
        .invoice-info {
          display: flex;
          justify-content: space-between;
          margin-bottom: 5mm;
          font-size: 9pt;
        }
        table { width: 100%; border-collapse: collapse; margin-bottom: 5mm; table-layout: fixed; }
        th {
          background-color: #f0f0f0;
          padding: 2mm;
          text-align: right;
          border-bottom: 1px solid #000;
          font-size: 9pt;
        }
        td {
          padding: 2mm;
          border-bottom: 1px dashed #ccc;
          font-size: 9pt;
          overflow-wrap: anywhere;
          word-break: break-word;
        }
        .totals {
          border-top: 2px solid #000;
          padding-top: 3mm;
          margin-top: 3mm;
        }
        .total-row {
          display: flex;
          justify-content: space-between;
          margin-bottom: 2mm;
          font-size: 10pt;
        }
        .grand-total {
          font-size: 14pt;
          font-weight: bold;
          border-top: 2px solid #000;
          padding-top: 3mm;
          margin-top: 3mm;
        }
        .footer {
          text-align: center;
          margin-top: 5mm;
          border-top: 2px dashed #000;
          padding-top: 5mm;
          font-size: 9pt;
        }
        /* Keep thermal numeric cells readable, rather than breaking decimal amounts. */
        .invoice-info { gap: 2mm; }
        .invoice-info > div { flex: 1; min-width: 0; }
        th:nth-child(1) { width: 28%; }
        th:nth-child(2) { width: 14%; }
        th:nth-child(3) { width: 28%; }
        th:nth-child(4) { width: 30%; }
        th, td { padding: ${paperMm === 58 ? 0.5 : 1}mm; font-size: ${paperMm === 58 ? 7 : 8}pt; }
        th { white-space: nowrap; font-size: ${paperMm === 58 ? 6.5 : 8}pt; }
        td:not(:first-child) { white-space: nowrap; direction: ltr; unicode-bidi: isolate; text-align: center; font-variant-numeric: tabular-nums; }
        .total-row > span:last-child { direction: ltr; unicode-bidi: isolate; }
        @media print { body { width: ${paperMm}mm; } }
        .item-discount { font-size: 8pt; color: #b91c1c; }
        .status-badge {
          text-align: center;
          border: 2px solid #b91c1c;
          color: #b91c1c;
          font-weight: bold;
          padding: 2mm;
          margin-bottom: 4mm;
          font-size: 12pt;
        }
      </style>
    </head>
    <body>
      ${statusBanner}
      <div class="header">
        <div class="logo">${escapeHtml(shopInfo.nameAr)}</div>
        ${shopInfo.legalSuffix ? `<div class="shop-name-en">${escapeHtml(shopInfo.legalSuffix)}</div>` : ''}
        <div class="shop-info">
          ${escapeHtml(shopInfo.address)}<br>
          ${shopInfo.phone ? `هاتف: ${escapeHtml(shopInfo.phone)}` : ''}
        </div>
      </div>

      <div class="invoice-info">
        <div>
          ${template.showInvoiceNo ? `<strong>فاتورة رقم:</strong> ${escapeHtml(sale.invoiceNumber)}<br>` : ''}
          ${template.showDate ? `<strong>التاريخ:</strong> ${dateStr}<br>
          <strong>الوقت:</strong> ${timeStr}` : ''}
        </div>
        <div>
          ${template.showClientDetails ? `<strong>العميل:</strong> ${escapeHtml(sale.customerName || 'عميل نقدي')}` : ''}
          ${sale.employee ? `<br><strong>الكاشير:</strong> ${escapeHtml(sale.employee)}` : ''}
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th>المنتج</th>
            <th>الكمية</th>
            <th>السعر</th>
            <th>الإجمالي</th>
          </tr>
        </thead>
        <tbody>
          ${sale.items.map(item => `
            <tr>
              <td>${escapeHtml(item.name)}${item.lineDiscount > 0 ? `<br><span class="item-discount">خصم: -${fmtMoney(item.lineDiscount).toFixed(2)}</span>` : ''}</td>
              <td>${item.qty}</td>
              <td>${fmtMoney(item.price).toFixed(2)}</td>
              <td>${fmtMoney(item.price * item.qty - item.lineDiscount).toFixed(2)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>

      <div class="totals">
        <div class="total-row">
          <span>المجموع الفرعي:</span>
          <span>${fmtMoney(sale.subtotal).toFixed(2)}</span>
        </div>
        ${lineDiscountTotal > 0 ? `
          <div class="total-row">
            <span>منها خصومات أصناف:</span>
            <span>${lineDiscountTotal.toFixed(2)}</span>
          </div>
        ` : ''}
        ${sale.discount > 0 ? `
          <div class="total-row">
            <span>الخصم:</span>
            <span>-${fmtMoney(sale.discount).toFixed(2)}</span>
          </div>
        ` : ''}
        <div class="total-row grand-total">
          <span>الإجمالي:</span>
          <span>${fmtMoney(sale.total).toFixed(2)}</span>
        </div>
        ${template.showPaymentMethod ? `<div class="total-row">
          <span>طريقة الدفع:</span>
          <span>${paymentLabel}${splitDetail}</span>
        </div>` : ''}
      </div>

      <div class="footer">
        ${escapeHtml(template.footerMessage)}<br>
        <small>لا يمكن استرجاع أو استبدال البضاعة إلا خلال 3 أيام</small>
      </div>
    </body>
    </html>
  `;

  return html;
}

export function printInvoice(sale: Sale) {
  const ok = printHtml(buildInvoiceHtml(sale), { title: 'فاتورة', width: 800, height: 600 });
  if (!ok) {
    throw new Error('تعذر فتح نافذة الطباعة');
  }
}
