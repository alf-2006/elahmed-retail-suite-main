// ============================================================
// Warehouses — Data Layer
// ============================================================

export interface Warehouse {
    id: string;
    name: string;
    location?: string;
    isDefault: boolean;
    notes?: string;
}

type ElectronBridge = NonNullable<typeof window.electron>;

/**
 * Returns the Electron preload bridge when running under Electron, or null in the
 * browser fallback path. Narrowing here keeps `window.electron` checked once.
 */
function getElectronBridge(): ElectronBridge | null {
    if (typeof window === 'undefined' || !window.electron) return null;
    return window.electron;
}

export async function getWarehouses(): Promise<Warehouse[]> {
    const electron = getElectronBridge();
    if (electron) {
        // ipcRenderer.invoke is typed as Promise<unknown>; the warehouses IPC channel returns Warehouse[].
        return (await electron.ipcRenderer.invoke('db:warehouses:get')) as Warehouse[];
    }
    // Fallback for non-electron env (e.g. web browser preview)
    return [];
}

export async function addWarehouse(item: Omit<Warehouse, 'id'>): Promise<Warehouse> {
    const electron = getElectronBridge();
    if (electron) {
        return (await electron.ipcRenderer.invoke('db:warehouses:add', item)) as Warehouse;
    }
    throw new Error("Electron IPC not available");
}

export async function updateWarehouse(id: string, updates: Partial<Warehouse>): Promise<Warehouse> {
    const electron = getElectronBridge();
    if (electron) {
        return (await electron.ipcRenderer.invoke('db:warehouses:update', id, updates)) as Warehouse;
    }
    throw new Error("Electron IPC not available");
}

export async function deleteWarehouse(id: string): Promise<boolean> {
    const electron = getElectronBridge();
    if (electron) {
        return (await electron.ipcRenderer.invoke('db:warehouses:delete', id)) as boolean;
    }
    throw new Error("Electron IPC not available");
}
