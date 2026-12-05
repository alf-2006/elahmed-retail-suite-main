import * as React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ExcelColumnMappingDialog } from '@/components/ExcelColumnMappingDialog';

const csvFile = () => new File(
  ['اسم المنتج,سعر التكلفة الجديد,سعر البيع\nهاتف اختبار,100,150\n'],
  'inventory.csv',
  { type: 'text/csv' },
);

function renderImportDialog(onDataSave: () => void | number) {
  const onSuccess = vi.fn();
  const onOpenChange = vi.fn();
  const Harness = () => {
    const [open, setOpen] = React.useState(true);
    return (
      <ExcelColumnMappingDialog
        open={open}
        onOpenChange={(nextOpen) => {
          onOpenChange(nextOpen);
          setOpen(nextOpen);
        }}
        inventoryType="mobile"
        onSuccess={onSuccess}
        onDataSave={onDataSave}
      />
    );
  };

  return { ...render(<Harness />), onOpenChange, onSuccess };
}

async function reachImportButton() {
  const input = screen.getByRole('dialog').querySelector('input[type="file"]');
  expect(input).toBeTruthy();
  fireEvent.change(input as HTMLInputElement, { target: { files: [csvFile()] } });
  await waitFor(() => expect(screen.getByText('inventory.csv')).toBeInTheDocument());
  fireEvent.click(screen.getByRole('button', { name: 'متابعة للمعاينة' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'استيراد 1 سجل' })).toBeInTheDocument());
  return screen.getByRole('button', { name: 'استيراد 1 سجل' });
}

describe('ExcelColumnMappingDialog import lifecycle', () => {
  it('closes the dialog after the inventory save succeeds', async () => {
    const { onOpenChange, onSuccess } = renderImportDialog(vi.fn());
    const importButton = await reachImportButton();

    fireEvent.click(importButton);

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(onSuccess).toHaveBeenCalledWith(1);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('keeps the dialog open when the inventory save throws', async () => {
    const onDataSave = vi.fn(() => { throw new Error('persistence failed'); });
    const { onOpenChange } = renderImportDialog(onDataSave);
    const importButton = await reachImportButton();

    fireEvent.click(importButton);

    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument());
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });
});
