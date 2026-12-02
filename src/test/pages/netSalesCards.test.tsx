import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ShoppingCart } from 'lucide-react';

import { HeroKPI } from '@/components/dashboard/DashboardWidgets';
import { KPICard } from '@/pages/ReportsPage';
import { fmt } from '@/lib/format';

describe('net-sales KPI cards', () => {
  it('preserves the same signed cent value in Dashboard and Reports cards', () => {
    const value = `${fmt(-120.25)} ج.م`;

    render(
      <>
        <HeroKPI label="صافي مبيعات اليوم" value={value} accent="blue" />
        <KPICard label="صافي المبيعات" value={value} icon={ShoppingCart} color="bg-primary" />
      </>,
    );

    expect(screen.getAllByText(value)).toHaveLength(2);
  });
});
