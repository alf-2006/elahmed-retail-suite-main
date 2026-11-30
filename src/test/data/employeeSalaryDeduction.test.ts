import { beforeEach, describe, expect, it } from 'vitest';
import { addAdvance, addEmployee, getPendingAdvancesTotal, getSalaryRecords, paySalary, saveSalaryRecords } from '@/data/employeesData';
const baseEmployee = {
  name: 'موظف خصومات',
  phone: '01000000000',
  position: 'كاشير',
  hireDate: '2026-01-01',
  isActive: true,
  notes: '',
};
beforeEach(() => {
  localStorage.clear();
});
describe('salary deduction persistence and validation', () => {
  it('keeps the deduction value in the saved salary record', () => {
    const employee = addEmployee({ ...baseEmployee, baseSalary: 5000 });
    const record = paySalary({ employee, month: '2026-11', bonus: 100, deduction: 50 });
    expect(record.deduction).toBe(50);
    expect(record.netSalary).toBe(5050);
    const stored = getSalaryRecords(employee.id)[0];
    expect(stored.deduction).toBe(50);
    expect(stored.netSalary).toBe(5050);
  });
  it('restores deduction when reading stored records', () => {
    saveSalaryRecords([{
      id: 'rec-1', employeeId: 'emp-1', employeeName: 'موظف خصومات', month: '2026-10',
      baseSalary: 5000, bonus: 0, deduction: 700, advanceDeducted: 0, netSalary: 4300,
      paidAt: new Date().toISOString(),
    }]);
    expect(getSalaryRecords('emp-1')[0].deduction).toBe(700);
  });
  it('rejects a deduction larger than salary plus bonus', () => {
    const employee = addEmployee({ ...baseEmployee, baseSalary: 5000 });
    expect(() => paySalary({ employee, month: '2026-11', deduction: 6000 })).toThrow(/الخصم أكبر من الراتب/);
    expect(() => paySalary({ employee, month: '2026-11', bonus: 500, deduction: 5501 })).toThrow(/الخصم أكبر من الراتب/);
    expect(getSalaryRecords(employee.id)).toHaveLength(0);
  });
  it('rejects an advance deduction larger than pending advances', () => {
    const employee = addEmployee({ ...baseEmployee, baseSalary: 5000 });
    addAdvance({ employeeId: employee.id, employeeName: employee.name, amount: 500, date: new Date().toISOString(), notes: '' });
    expect(getPendingAdvancesTotal(employee.id)).toBe(500);
    expect(() => paySalary({ employee, month: '2026-11', advanceDeducted: 800 })).toThrow(/خصم السلفة أكبر من إجمالي السلف/);
    const record = paySalary({ employee, month: '2026-11', advanceDeducted: 500 });
    expect(record.netSalary).toBe(4500);
    expect(record.advanceDeducted).toBe(500);
  });
});
