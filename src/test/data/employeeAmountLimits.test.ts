import { beforeEach, describe, expect, it } from 'vitest';
import { addAdvance, addEmployee, getAdvances, getEmployees, paySalary, updateEmployee } from '@/data/employeesData';
import { MAX_MONEY_AMOUNT } from '@/domain/money';

const baseEmployee = {
  name: 'موظف اختبار',
  phone: '01000000000',
  position: 'كاشير',
  hireDate: '2026-01-01',
  isActive: true,
  notes: '',
};

beforeEach(() => {
  localStorage.clear();
});

describe('employee salary and advance limits', () => {
  it('rejects an absurd base salary', () => {
    expect(() => addEmployee({ ...baseEmployee, baseSalary: 1e15 })).toThrow(/الحد الأقصى/);
    expect(() => addEmployee({ ...baseEmployee, baseSalary: 0 })).toThrow(/أدخل الراتب الأساسي/);
    const employee = addEmployee({ ...baseEmployee, baseSalary: 5000 });
    expect(employee.baseSalary).toBe(5000);
  });

  it('rejects updating the base salary above the limit', () => {
    const employee = addEmployee({ ...baseEmployee, baseSalary: 5000 });
    expect(() => updateEmployee(employee.id, { baseSalary: MAX_MONEY_AMOUNT + 1 })).toThrow(/الحد الأقصى/);
    updateEmployee(employee.id, { baseSalary: 6000 });
    expect(getEmployees().find((item) => item.id === employee.id)?.baseSalary).toBe(6000);
  });

  it('rejects absurd advances', () => {
    const employee = addEmployee({ ...baseEmployee, baseSalary: 5000 });
    expect(() => addAdvance({
      employeeId: employee.id, employeeName: employee.name, amount: 1e15, date: new Date().toISOString(), notes: '',
    })).toThrow(/الحد الأقصى/);
    expect(() => addAdvance({
      employeeId: employee.id, employeeName: employee.name, amount: 0, date: new Date().toISOString(), notes: '',
    })).toThrow(/أكبر من صفر/);
    expect(getAdvances(employee.id)).toHaveLength(0);
  });

  it('rejects absurd salary components and duplicate payments', () => {
    const employee = addEmployee({ ...baseEmployee, baseSalary: 5000 });
    expect(() => paySalary({ employee, month: '2026-11', bonus: 1e15 })).toThrow(/المكافأة/);
    expect(() => paySalary({ employee, month: '2026-11', deduction: -1 })).toThrow(/سالب/);
    const record = paySalary({ employee, month: '2026-11', bonus: 100, deduction: 50 });
    expect(record.netSalary).toBe(5050);
    expect(() => paySalary({ employee, month: '2026-11' })).toThrow(/بالفعل/);
  });
});
