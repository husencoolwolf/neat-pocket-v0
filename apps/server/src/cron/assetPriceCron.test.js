import { describe, it, expect, vi } from 'vitest';
import cron from 'node-cron';
import { startCronJobs } from './assetPriceCron.js';

describe('Cron Job Scheduler Registration', () => {
  it('registers daily cron job at 08:00 AM Asia/Jakarta', () => {
    const spy = vi.spyOn(cron, 'schedule');
    startCronJobs();
    expect(spy).toHaveBeenCalled();
    const args = spy.mock.calls[0];
    expect(args[0]).toBe('0 8 * * *');
    expect(args[2].timezone).toBe('Asia/Jakarta');
    spy.mockRestore();
  });
});
