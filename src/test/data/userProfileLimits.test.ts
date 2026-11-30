import { describe, expect, it } from 'vitest';
import { normalizeUser } from '@/data/usersData';

describe('user profile limits', () => {
  it('caps a 5000-char full name and a 200-char username', () => {
    const user = normalizeUser({
      id: 'user-1',
      username: 'u'.repeat(200),
      password: '',
      fullName: 'م'.repeat(5000),
      role: 'user',
      permissions: [],
      active: true,
      createdAt: '2026-01-01T00:00:00.000Z',
    });

    expect(user.fullName.length).toBe(80);
    expect(user.username.length).toBe(30);
  });
});
