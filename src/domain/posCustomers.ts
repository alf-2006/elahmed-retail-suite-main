// ============================================================
// POS customer constants and types (domain layer — no UI imports)
// ============================================================
export interface SelectedCustomer {
    id: string;
    name: string;
    phone?: string;
}

export const CASH_CUSTOMER: SelectedCustomer = {
    id: '__cash__',
    name: 'عميل نقدي',
};
