import { describe, expect, it } from 'vitest';
import { generateInstallmentSchedule } from '@/domain/installments';

// Regression: clearing the "first installment date" field (or any invalid date)
// used to make generateInstallmentSchedule call toISOString() on an Invalid
// Date, throwing RangeError: Invalid time value and crashing the whole
// installments page through the React error boundary.
describe('installment schedule with invalid first date', () => {
  it('returns an empty schedule for an empty date instead of throwing', () => {
    expect(() => generateInstallmentSchedule(10000, 4, '')).not.toThrow();
    expect(generateInstallmentSchedule(10000, 4, '')).toEqual([]);
  });

  it('returns an empty schedule for an unparsable date instead of throwing', () => {
    expect(() => generateInstallmentSchedule(10000, 4, 'not-a-date')).not.toThrow();
    expect(generateInstallmentSchedule(10000, 4, 'not-a-date')).toEqual([]);
  });

  it('still generates a valid schedule for a valid date', () => {
    const schedule = generateInstallmentSchedule(10000, 4, '2027-01-15');
    expect(schedule).toHaveLength(4);
    expect(schedule[0].dueDate).toBe('2027-01-15');
    expect(schedule[3].dueDate).toBe('2027-04-15');
    expect(schedule.reduce((sum, row) => sum + row.amount, 0)).toBeCloseTo(10000, 2);
  });
});
