const INVENTORY_IMPORT_PARAM = 'import';
const CSV_IMPORT_VALUE = 'csv';

/** True when a legacy inventory link explicitly asks for the canonical CSV/XLSX importer. */
export function isInventoryImportRequest(search: string): boolean {
  return new URLSearchParams(search).get(INVENTORY_IMPORT_PARAM) === CSV_IMPORT_VALUE;
}
