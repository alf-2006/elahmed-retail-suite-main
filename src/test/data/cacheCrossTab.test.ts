import { beforeEach, describe, expect, it } from 'vitest';
import { getUsers, saveUsers } from '@/data/usersData';
import { getSuppliers, saveSuppliers } from '@/data/suppliersData';
import { getCategories, saveCategories } from '@/data/categoriesData';
import type { AppUser } from '@/data/usersData';

function makeUser(id: string, active: boolean): AppUser {
  return {
    id,
    username: id,
    fullName: id,
    role: 'employee',
    password: 'x',
    active,
    permissions: [],
    createdAt: '2026-01-01T00:00:00.000Z',
  };
}

beforeEach(() => {
  localStorage.clear();
  window.dispatchEvent(new StorageEvent('storage', { key: null }));
});

describe('cross-tab cache invalidation', () => {
  it('reloads users when another tab writes gx_users', () => {
    saveUsers([makeUser('a', true), makeUser('b', true)]);
    expect(getUsers().map((u) => u.id)).toEqual(['a', 'b']);

    // تبويب آخر يعطّل المستخدم b
    localStorage.setItem('gx_users', JSON.stringify([makeUser('a', true), makeUser('b', false)]));
    expect(getUsers().find((u) => u.id === 'b')?.active).toBe(true);

    window.dispatchEvent(new StorageEvent('storage', { key: 'gx_users' }));
    expect(getUsers().find((u) => u.id === 'b')?.active).toBe(false);
  });

  it('reloads suppliers when another tab writes gx_suppliers', () => {
    saveSuppliers([]);
    expect(getSuppliers()).toHaveLength(0);
    localStorage.setItem(
      'gx_suppliers',
      JSON.stringify([{ id: 's1', name: 'مورد', phone: '', balance: 0, createdAt: '2026-01-01T00:00:00.000Z' }]),
    );
    window.dispatchEvent(new StorageEvent('storage', { key: 'gx_suppliers' }));
    expect(getSuppliers().map((s) => s.id)).toContain('s1');
  });

  it('reloads categories when another tab writes gx_categories_v1', () => {
    saveCategories([]);
    expect(getCategories()).toHaveLength(0);
    localStorage.setItem(
      'gx_categories_v1',
      JSON.stringify([{ id: 'c1', name: 'إلكترونيات', icon: 'Phone', active: true }]),
    );
    window.dispatchEvent(new StorageEvent('storage', { key: 'gx_categories_v1' }));
    expect(getCategories().map((c) => c.id)).toContain('c1');
  });
});
