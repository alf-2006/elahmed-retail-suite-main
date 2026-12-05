export function shiftDifferenceMessage(cashDifference: number): string {
  if (cashDifference < 0) {
    return `عجز في الصندوق بقيمة ${Math.abs(cashDifference).toLocaleString('ar-EG')} ج.م. راجع الحركات واكتب سبب الفرق قبل الإقفال.`;
  }

  if (cashDifference > 0) {
    return `زيادة في الصندوق بقيمة ${cashDifference.toLocaleString('ar-EG')} ج.م. راجع الحركات واكتب سبب الفرق قبل الإقفال.`;
  }

  return 'الرصيد الفعلي مطابق للرصيد المتوقع.';
}
