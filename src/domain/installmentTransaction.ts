/** العقود المستقلة تستخدم customFields القائمة، دون اختلاق saleId أو تغيير المخطط. */
export const INDEPENDENT_TRANSACTION_FIELD_ID = 'independent-transaction-reference';
type TransactionRecord = { id?: unknown; customFields?: unknown };
export function getTransactionReference(record: TransactionRecord): string {
  if (!Array.isArray(record.customFields)) return '';
  const field = record.customFields.find(field => field?.id === INDEPENDENT_TRANSACTION_FIELD_ID);
  return typeof field?.value === 'string' ? field.value.trim() : '';
}
export function transactionReferenceField(value: string) {
  return { id: INDEPENDENT_TRANSACTION_FIELD_ID, label: 'مرجع المعاملة المستقلة', value: value.trim() };
}
function canonical(value: string): string { return value.normalize('NFKC').trim().toLocaleLowerCase('en-US'); }
export function independentTransactionError(record: TransactionRecord, existing: TransactionRecord[], exceptId?: string, required = false): string | null {
  const reference = getTransactionReference(record);
  if (!reference) return required ? 'مرجع المعاملة المستقلة مطلوب؛ استخدم رقم المستند الأصلي ولا تسجل المعاملة مرتين' : null;
  if (reference.length > 100) return 'مرجع المعاملة المستقلة لا يمكن أن يتجاوز 100 حرف';
  if (existing.some(item => item.id !== exceptId && canonical(getTransactionReference(item)) === canonical(reference))) {
    return 'مرجع المعاملة مسجل بالفعل في عقد آخر؛ لا يمكن تكرار الدين أو المقبوضات';
  }
  return null;
}
