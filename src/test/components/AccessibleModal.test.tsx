import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { AccessibleModal } from '@/components/AccessibleModal';

function ModalHarness() {
    const [open, setOpen] = useState(false);
    return (
        <>
            <button onClick={() => setOpen(true)}>فتح الحوار</button>
            {open && (
                <AccessibleModal title="حوار تجريبي" onClose={() => setOpen(false)}>
                    <div className="p-4">
                        <input aria-label="الحقل الأول" />
                        <button type="button">الإجراء الأخير</button>
                    </div>
                </AccessibleModal>
            )}
        </>
    );
}

describe('AccessibleModal', () => {
    it('announces the dialog, traps focus, closes with Escape, and restores the opener focus', async () => {
        render(<ModalHarness />);
        const opener = screen.getByRole('button', { name: 'فتح الحوار' });
        opener.focus();
        fireEvent.click(opener);

        const dialog = await screen.findByRole('dialog', { name: 'حوار تجريبي' });
        expect(dialog).toHaveAttribute('aria-modal', 'true');
        expect(dialog).toHaveAttribute('aria-labelledby');

        await waitFor(() => expect(screen.getByLabelText('الحقل الأول')).toHaveFocus());

        const closeButton = screen.getByRole('button', { name: 'إغلاق' });
        const lastButton = screen.getByRole('button', { name: 'الإجراء الأخير' });
        lastButton.focus();
        fireEvent.keyDown(document, { key: 'Tab' });
        expect(closeButton).toHaveFocus();

        fireEvent.keyDown(document, { key: 'Escape' });
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(opener).toHaveFocus();
    });
});
