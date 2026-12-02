export const INVENTORY_SPREADSHEET_LABELS = {
  importExcel: 'استيراد Excel',
  importDataFromExcel: 'استيراد بيانات من Excel',
  importing: 'جاري الاستيراد...',
  importRecords: (count: number) => `استيراد ${count} سجل`,
  importSuccess: 'تم الاستيراد بنجاح',
  noRecordsImported: 'لم يتم استيراد أي سجل',
} as const;
