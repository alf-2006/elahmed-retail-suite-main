import { describe, expect, it } from 'vitest';
import { getRepairStatusBucket, isRepairOpen } from '@/data/repairsData';

describe('getRepairStatusBucket', () => {
  it('maps fresh tickets (received) to pending so they appear in dashboard counts', () => {
    expect(getRepairStatusBucket('received')).toBe('pending');
    expect(getRepairStatusBucket('diagnosing')).toBe('pending');
    expect(getRepairStatusBucket('pending')).toBe('pending');
  });

  it('maps every working status to in_progress', () => {
    for (const status of ['repairing', 'waiting_parts', 'waiting_for_parts', 'testing', 'in_progress']) {
      expect(getRepairStatusBucket(status)).toBe('in_progress');
    }
  });

  it('maps finished statuses to done and delivered', () => {
    for (const status of ['ready', 'completed', 'done']) {
      expect(getRepairStatusBucket(status)).toBe('done');
    }
    expect(getRepairStatusBucket('delivered')).toBe('delivered');
  });

  it('keeps cancelled tickets out of open buckets', () => {
    expect(getRepairStatusBucket('cancelled')).toBe('cancelled');
    expect(isRepairOpen('cancelled')).toBe(false);
  });

  it('falls back to pending for unknown or missing status', () => {
    expect(getRepairStatusBucket(undefined)).toBe('pending');
    expect(getRepairStatusBucket('')).toBe('pending');
    expect(getRepairStatusBucket('something_new')).toBe('pending');
  });
});

describe('isRepairOpen', () => {
  it('treats pending and in_progress buckets as open', () => {
    expect(isRepairOpen('received')).toBe(true);
    expect(isRepairOpen('testing')).toBe(true);
  });

  it('treats done and delivered as closed', () => {
    expect(isRepairOpen('ready')).toBe(false);
    expect(isRepairOpen('delivered')).toBe(false);
  });
});
