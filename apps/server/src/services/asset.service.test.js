import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import mongoose from 'mongoose';
import { getUsdToIdrRate, fetchGoldPrice, fetchYahooPrice, updateSinglePocketPrice } from './asset.service.js';
import { Pocket } from '../models/pocket.js';
import { User } from '../models/user.js';
import { connectDB, disconnectDB } from '../lib/db.js';

// Mock yahoo-finance2
vi.mock('yahoo-finance2', () => {
  return {
    default: {
      quote: vi.fn().mockImplementation((ticker) => {
        if (ticker === 'IDR=X') {
          return Promise.resolve({ regularMarketPrice: 16200, currency: 'IDR' });
        }
        if (ticker === 'BBCA.JK') {
          return Promise.resolve({ regularMarketPrice: 9500, currency: 'IDR' });
        }
        return Promise.resolve({ regularMarketPrice: 150, currency: 'USD' });
      })
    }
  };
});

describe('Asset Price Service', () => {
  let user;

  beforeAll(async () => {
    await connectDB();
    await User.deleteMany({});
    await Pocket.deleteMany({});

    user = new User({ name: 'AssetUser', email: 'asset@ex.com', passwordHash: 'hash' });
    await user.save();
    
    // Mock global fetch for Logam Mulia API
    global.fetch = vi.fn().mockImplementation((url) => {
      if (url.includes('anekalogam')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve({
            success: true,
            data: [
              { weight: 1, sellPrice: 1350000, currency: 'IDR' }
            ]
          })
        });
      }
      return Promise.resolve({
        ok: false,
        status: 404,
        json: () => Promise.resolve({ success: false })
      });
    });
  });

  afterAll(async () => {
    await User.deleteMany({});
    await Pocket.deleteMany({});
    await disconnectDB();
    vi.restoreAllMocks();
  });

  it('fetches real-time exchange rates from Yahoo Finance', async () => {
    const rate = await getUsdToIdrRate();
    expect(rate).toBe(16200);
  });

  it('fetches Logam Mulia Gold prices', async () => {
    const antamPrice = await fetchGoldPrice('anekalogam');
    expect(antamPrice).toBe(1350000);
  });

  it('fetches Stock price from Yahoo Finance', async () => {
    const data = await fetchYahooPrice('BBCA.JK');
    expect(data.price).toBe(9500);
    expect(data.currency).toBe('IDR');
  });

  it('syncs single pocket Gold price correctly', async () => {
    const goldPocket = new Pocket({
      userId: user._id,
      name: 'My Emas',
      kind: 'gold',
      assetTicker: 'anekalogam',
      totalUnits: 5,
      currentBalance: 0
    });
    await goldPocket.save();

    await updateSinglePocketPrice(goldPocket, 16000);

    const updated = await Pocket.findById(goldPocket._id);
    expect(updated.lastPricePerUnit).toBe(1350000);
    expect(updated.currentBalance).toBe(5 * 1350000);
  });
});
