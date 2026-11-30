import { beforeEach, describe, expect, it } from 'vitest';
import { addUser, getUsers } from '@/data/usersData';

describe('user profile limits', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('caps a 5000-char full name and a 200-char username', async () => {
    await addUser({
      fullName: 'م'.repeat(5000),
      username: 'u'.repeat(200),
      password: 'Pass@12345',
      role: 'user',
      permissions: [],
      active: true,
    } as never);
    const user = getUsers().find((u) => u.username.startsWith('u'));
    expect(user).toBeTruthy();
    expect(user!.fullName.length).toBe(80);
    expect(user!.username.length).toBe(30);
  });
});
