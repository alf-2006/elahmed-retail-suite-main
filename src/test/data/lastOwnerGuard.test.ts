import { beforeEach, describe, expect, it } from 'vitest';
import { addUser, deleteUser, getUsers, updateUser } from '@/data/usersData';

beforeEach(() => {
  localStorage.clear();
});

const staff = (username: string) => addUser({
  username,
  fullName: 'موظف',
  password: 'Pass@1234',
  role: 'user',
  active: true,
  permissions: [],
} as Parameters<typeof addUser>[0]);

describe('حماية آخر صاحب نظام', () => {
  it('ترفض تحويل آخر مالك إلى مستخدم عادي', async () => {
    const owner = getUsers().find((u) => u.role === 'owner')!;
    await expect(updateUser(owner.id, { role: 'user' })).rejects.toThrow(/آخر صاحب نظام/);
    expect(getUsers().find((u) => u.id === owner.id)?.role).toBe('owner');
  });

  it('ترفض تعطيل آخر مالك', async () => {
    const owner = getUsers().find((u) => u.role === 'owner')!;
    await expect(updateUser(owner.id, { active: false })).rejects.toThrow(/آخر صاحب نظام/);
    expect(getUsers().find((u) => u.id === owner.id)?.active).toBe(true);
  });

  it('تسمح بترقية مستخدم عادي ثم خفض المالك القديم', async () => {
    const owner = getUsers().find((u) => u.role === 'owner')!;
    const employee = await staff('staff_guard');
    await updateUser(employee.id, { role: 'owner' });
    await updateUser(owner.id, { role: 'user' });
    expect(getUsers().find((u) => u.id === owner.id)?.role).toBe('user');
    expect(getUsers().filter((u) => u.role === 'owner')).toHaveLength(1);
    // والحذف يحمي آخر مالك أيضاً
    const lastOwner = getUsers().find((u) => u.role === 'owner')!;
    deleteUser(lastOwner.id);
    expect(getUsers().some((u) => u.id === lastOwner.id)).toBe(true);
  });
});
