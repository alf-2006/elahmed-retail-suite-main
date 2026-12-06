import { fireEvent, render, screen, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfirmProvider } from '@/components/ConfirmDialog';
import MobilesInventory from '@/pages/MobilesInventory';

const mocks = vi.hoisted(() => ({
  toast: vi.fn(),
  addMobile: vi.fn(),
  mobiles: [{
    id: 'existing-1', name: 'هاتف موجود', barcode: 'DUP-001', deviceType: 'mobile',
    category: 'test', condition: 'new', quantity: 2, storage: '', ram: '', color: '',
    model: 'M1', supplier: '', oldCostPrice: 50, newCostPrice: 50, salePrice: 100,
    profitMargin: 50, serialNumber: '', boxNumber: '', source: '', taxExcluded: false,
    notes: '', description: '', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
  }],
}));

vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: mocks.toast }) }));
vi.mock('@/data/mobilesData', () => ({
  getMobiles: () => mocks.mobiles,
  addMobile: mocks.addMobile,
  updateMobile: vi.fn(),
  deleteMobile: vi.fn(),
}));
vi.mock('@/hooks/useInventoryData', () => ({ useInventoryData: (fetcher: () => unknown) => fetcher() }));
vi.mock('@/data/warehousesData', () => ({ getWarehouses: async () => [] }));
vi.mock('@/data/categoriesData', () => ({
  loadCats: () => [],
  saveCats: vi.fn(),
  getCategories: () => [],
  getLegacyCategories: () => [],
}));
vi.mock('@/data/batchesData', () => ({ getWeightedAvgCost: () => 0 }));
vi.mock('@/services/excelService', () => ({
  exportToExcel: vi.fn(),
  MOBILE_COLUMNS: [],
  prepareConditionForExport: (rows: unknown[]) => rows,
}));
vi.mock('@/components/InventoryProductCard', () => ({ InventoryProductCard: () => <div /> }));
vi.mock('@/components/ImageUpload', () => ({ ImageUpload: () => <div /> }));
vi.mock('@/components/ProductBatchesModal', () => ({ ProductBatchesModal: () => null }));
vi.mock('@/components/ProductDetailsModal', () => ({ ProductDetailsModal: () => null }));
vi.mock('@/components/FilterBar', () => ({ FilterBar: () => <div /> }));
vi.mock('@/components/PaginationBar', () => ({ PaginationBar: () => <div /> }));

const csvFile = (rows: string) => new File(
  [`اسم المنتج,الباركود,الكمية,سعر التكلفة الجديد,سعر البيع\n${rows}`],
  'mobiles.csv',
  { type: 'text/csv' },
);

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/mobiles']}>
      <ConfirmProvider>
        <MobilesInventory />
      </ConfirmProvider>
    </MemoryRouter>,
  );
}

async function uploadAndPreview(file: File) {
  fireEvent.click(screen.getByRole('button', { name: /استيراد Excel/ }));
  const input = screen.getByRole('dialog').querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(input, { target: { files: [file] } });
  await waitFor(() => expect(screen.getByText('mobiles.csv')).toBeInTheDocument());
  fireEvent.click(screen.getByRole('button', { name: 'متابعة للمعاينة' }));
  await waitFor(() => expect(screen.getByRole('button', { name: /استيراد/ })).toBeInTheDocument());
}

afterEach(() => cleanup());
beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
});

describe('F-05/F-06 real mobiles inventory import UI acceptance', () => {
  it('does not add an existing identity, reports zero saved rows, and closes only after successful persistence', async () => {
    renderPage();
    await uploadAndPreview(csvFile('هاتف موجود,DUP-001,2,50,100\nهاتف جديد,NEW-001,1,60,120\n'));

    fireEvent.click(screen.getByRole('button', { name: 'استيراد 2 سجل' }));

    await waitFor(() => expect(mocks.addMobile).toHaveBeenCalledTimes(1));
    expect(mocks.addMobile).toHaveBeenCalledWith(expect.objectContaining({ name: 'هاتف جديد', barcode: 'NEW-001' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'تم تجاهل صفوف مكررة' }));
  });

  it('keeps the real import dialog open and shows a save error when persistence fails', async () => {
    mocks.addMobile.mockImplementation(() => { throw new Error('sqlite write failed'); });
    renderPage();
    await uploadAndPreview(csvFile('هاتف فاشل,FAIL-001,1,60,120\n'));

    fireEvent.click(screen.getByRole('button', { name: 'استيراد 1 سجل' }));

    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument());
    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'خطأ في الحفظ', variant: 'destructive' }));
    expect(mocks.addMobile).toHaveBeenCalledTimes(1);
  });
});
