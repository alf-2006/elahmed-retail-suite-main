// ============================================================
// usePagination — Hook for simple client-side pagination
// #23 FIX: Added to Sales.tsx, Installments.tsx, Maintenance.tsx
// ============================================================

import { useState, useMemo } from 'react';

export interface PaginationResult<T> {
    page: number;
    totalPages: number;
    totalItems: number;
    pageSize: number;
    paginatedItems: T[];
    setPage: (page: number) => void;
    nextPage: () => void;
    prevPage: () => void;
    reset: () => void;
}

/**
 * Simple client-side pagination hook.
 * @param items Full array of items to paginate
 * @param pageSize Number of items per page (default: 30)
 */
export function usePagination<T>(items: T[], pageSize = 30): PaginationResult<T> {
    const [page, setPageState] = useState(1);

    const totalPages = Math.max(1, Math.ceil(items.length / pageSize));

    // Clamp page number if items shrink
    const clampedPage = Math.min(page, totalPages);

    const paginatedItems = useMemo(() => {
        const start = (clampedPage - 1) * pageSize;
        return items.slice(start, start + pageSize);
    }, [items, clampedPage, pageSize]);

    const setPage = (p: number) => setPageState(Math.max(1, Math.min(p, totalPages)));
    const nextPage = () => setPage(clampedPage + 1);
    const prevPage = () => setPage(clampedPage - 1);
    const reset = () => setPageState(1);

    return {
        page: clampedPage,
        totalPages,
        totalItems: items.length,
        pageSize,
        paginatedItems,
        setPage,
        nextPage,
        prevPage,
        reset,
    };
}
