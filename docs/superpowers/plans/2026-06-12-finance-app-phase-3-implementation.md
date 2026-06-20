# Phase 3: Pocket & Aset Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement real-time asset pricing (Gold, Stock, Crypto), daily cron job updates scheduled at 08:00 WIB, and SvelteKit individual pocket detail pages with transaction histories and responsive SVG charts.

**Architecture:** Price updates are modularized in `services/asset.service.js` and cron setups live in `cron/assetPriceCron.js`. Pockets detail routes in SvelteKit retrieve logs and plot responsive SVG area charts without external JS packages.

**Tech Stack:** Yahoo Finance (`yahoo-finance2`), Logam Mulia price scraping API, Node Cron (`node-cron`), SvelteKit.

---

### Task 1: Backend Asset Service & API Integrations

**Files:**
- Modify: `apps/server/package.json`
- Create: `apps/server/src/services/asset.service.js`
- Create: `apps/server/src/services/asset.service.test.js`

- [ ] **Step 1: Add new pricing and cron packages**
  Modify `apps/server/package.json` to add `yahoo-finance2` and `node-cron` to the dependencies block:
  ```json
    "dependencies": {
      "hono": "^4.4.0",
      "@hono/node-server": "^1.11.2",
      "mongoose": "^8.4.1",
      "bcrypt": "^5.1.1",
      "jsonwebtoken": "^9.0.2",
      "dotenv": "^16.4.5",
      "yahoo-finance2": "^2.13.0",
      "node-cron": "^3.0.3"
    },
  ```

- [ ] **Step 2: Install dependencies**
  Run: `pnpm install`
  Expected: Installation finishes successfully.

- [ ] **Step 3: Create the Asset Price Service**
  Create `apps/server/src/services/asset.service.js`:
  ```javascript
  import yahooFinance from 'yahoo-finance2';
  import { Pocket } from '../models/pocket.js';

  // Fetch current exchange rate for USD to IDR conversion
  export async function getUsdToIdrRate() {
    try {
      const quote = await yahooFinance.quote('IDR=X');
      return quote.regularMarketPrice || 16000;
    } catch (e) {
      console.warn('Failed to fetch real-time USD/IDR exchange rate, falling back to 16000:', e.message);
      return 16000;
    }
  }

  // Fetch Gold price per gram from Logam Mulia API
  export async function fetchGoldPrice(source = 'antam') {
    const cleanSource = source.toLowerCase();
    const url = `https://logam-mulia-api.iamutaki.workers.dev/api/prices/${cleanSource}`;
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Logam Mulia API returned status ${res.status}`);
      const body = await res.json();
      if (body.success && body.data && body.data.length > 0) {
        // sellPrice is price per gram in IDR
        return body.data[0].sellPrice;
      }
      throw new Error('Invalid Logam Mulia API response payload structure');
    } catch (e) {
      console.error(`Failed to fetch gold price for source ${source}:`, e.message);
      throw e;
    }
  }

  // Fetch Yahoo Finance asset ticker price
  export async function fetchYahooPrice(ticker) {
    try {
      const quote = await yahooFinance.quote(ticker);
      if (!quote) throw new Error(`No quote data returned for ticker ${ticker}`);
      const price = quote.regularMarketPrice;
      const currency = quote.currency || 'USD';
      return { price, currency };
    } catch (e) {
      console.error(`Failed to fetch Yahoo Finance price for ticker ${ticker}:`, e.message);
      throw e;
    }
  }

  // Synchronize a single pocket's asset price and balance
  export async function updateSinglePocketPrice(pocket, usdRate) {
    if (pocket.kind === 'cash') return;

    try {
      let unitPriceInIdr = null;

      if (pocket.kind === 'gold') {
        const source = pocket.assetTicker || 'antam';
        unitPriceInIdr = await fetchGoldPrice(source);
      } else if (pocket.kind === 'stock' || pocket.kind === 'crypto') {
        if (!pocket.assetTicker) {
          throw new Error(`Asset ticker is missing on pocket ${pocket._id}`);
        }
        const { price, currency } = await fetchYahooPrice(pocket.assetTicker);
        if (currency === 'USD') {
          unitPriceInIdr = price * usdRate;
        } else {
          unitPriceInIdr = price; // Assume currency is already in IDR (e.g. BBCA.JK)
        }
      }

      if (unitPriceInIdr !== null) {
        pocket.lastPricePerUnit = unitPriceInIdr;
        pocket.lastPriceUpdatedAt = new Date();
        if (pocket.totalUnits) {
          pocket.currentBalance = pocket.totalUnits * unitPriceInIdr;
        }
        await pocket.save();
      }
    } catch (e) {
      console.error(`Failed to sync price for pocket ${pocket._id} (${pocket.name}):`, e.message);
    }
  }

  // Iterate and sync all non-cash pockets
  export async function updateAllAssetPrices() {
    const pockets = await Pocket.find({ kind: { $ne: 'cash' } });
    if (pockets.length === 0) return;

    // Fetch USD rate once to share
    const usdRate = await getUsdToIdrRate();

    for (const pocket of pockets) {
      await updateSinglePocketPrice(pocket, usdRate);
    }
  }
  ```

- [ ] **Step 4: Create Asset Service tests**
  Create `apps/server/src/services/asset.service.test.js`:
  ```javascript
  import { describe, it, expect, beforeAll, afterAll } from 'vitest';
  import mongoose from 'mongoose';
  import { getUsdToIdrRate, fetchGoldPrice, fetchYahooPrice, updateSinglePocketPrice } from './asset.service.js';
  import { Pocket } from '../models/pocket.js';
  import { User } from '../models/user.js';
  import { connectDB, disconnectDB } from '../lib/db.js';

  describe('Asset Price Service', () => {
    let user;

    beforeAll(async () => {
      await connectDB();
      await User.deleteMany({});
      await Pocket.deleteMany({});

      user = new User({ name: 'AssetUser', email: 'asset@ex.com', passwordHash: 'hash' });
      await user.save();
    });

    afterAll(async () => {
      await User.deleteMany({});
      await Pocket.deleteMany({});
      await disconnectDB();
    });

    it('fetches real-time exchange rates from Yahoo Finance', async () => {
      const rate = await getUsdToIdrRate();
      expect(rate).toBeGreaterThan(10000);
      expect(rate).toBeLessThan(25000);
    });

    it('fetches Logam Mulia Gold prices', async () => {
      const antamPrice = await fetchGoldPrice('antam');
      expect(antamPrice).toBeGreaterThan(500000);
    });

    it('fetches Stock price from Yahoo Finance', async () => {
      const data = await fetchYahooPrice('BBCA.JK');
      expect(data.price).toBeGreaterThan(100);
      expect(data.currency).toBe('IDR');
    });

    it('syncs single pocket Gold price correctly', async () => {
      const goldPocket = new Pocket({
        userId: user._id,
        name: 'My Emas',
        kind: 'gold',
        assetTicker: 'antam',
        totalUnits: 5,
        currentBalance: 0
      });
      await goldPocket.save();

      await updateSinglePocketPrice(goldPocket, 16000);

      const updated = await Pocket.findById(goldPocket._id);
      expect(updated.lastPricePerUnit).toBeGreaterThan(500000);
      expect(updated.currentBalance).toBe(5 * updated.lastPricePerUnit);
    });
  });
  ```
  Run: `cd apps/server && npx vitest run src/services/asset.service.test.js`
  Expected: PASS

---

### Task 2: Background Cron Job Scheduler

**Files:**
- Create: `apps/server/src/cron/assetPriceCron.js`
- Modify: `apps/server/src/index.js`
- Create: `apps/server/src/cron/assetPriceCron.test.js`

- [ ] **Step 1: Create the Cron Scheduler file**
  Create `apps/server/src/cron/assetPriceCron.js`:
  ```javascript
  import cron from 'node-cron';
  import { updateAllAssetPrices } from '../services/asset.service.js';

  export function startCronJobs() {
    console.log('Registering background cron jobs...');

    // Daily at 08:00 AM Jakarta timezone (WIB)
    cron.schedule('0 8 * * *', async () => {
      console.log('Running daily asset price sync cron job...');
      try {
        await updateAllAssetPrices();
        console.log('Daily asset price sync cron job completed successfully.');
      } catch (error) {
        console.error('Daily asset price sync cron job encountered an error:', error);
      }
    }, {
      timezone: 'Asia/Jakarta'
    });
  }
  ```

- [ ] **Step 2: Initialize Cron jobs on server start**
  Modify `apps/server/src/index.js` to start cron scheduler.
  Add imports at the top:
  ```javascript
  import { startCronJobs } from './cron/assetPriceCron.js';
  ```
  Add cron invocation in the database connection startup check block:
  ```javascript
  if (process.env.NODE_ENV !== 'test') {
    connectDB().then(() => {
      startCronJobs(); // Initialize cron schedules
      serve({
        fetch: app.fetch,
        port
      });
    }).catch((err) => {
      console.error('Failed to start server:', err);
    });
  }
  ```

- [ ] **Step 3: Create testing file for cron integration**
  Create `apps/server/src/cron/assetPriceCron.test.js`:
  ```javascript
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
  ```
  Run: `cd apps/server && npx vitest run src/cron/assetPriceCron.test.js`
  Expected: PASS

---

### Task 3: SvelteKit Detailed Pocket Loaders

**Files:**
- Create: `apps/web/src/routes/pockets/[id]/+page.js`

- [ ] **Step 1: Write SvelteKit loader for individual pocket pages**
  Create `apps/web/src/routes/pockets/[id]/+page.js`:
  ```javascript
  import { apiFetch } from '$lib/api.js';

  export async function load({ params }) {
    const pocketId = params.id;
    try {
      const pocket = await apiFetch(`/api/pockets/${pocketId}`);
      const entries = await apiFetch(`/api/pockets/${pocketId}/entries`);

      return {
        pocket,
        entries: entries.data || []
      };
    } catch (e) {
      console.error('Failed to load pocket details:', e);
      return {
        pocket: null,
        entries: []
      };
    }
  }
  ```

---

### Task 4: SvelteKit Detailed Pocket UI & Zero-Dependency SVG Area Chart

**Files:**
- Create: `apps/web/src/routes/pockets/[id]/+page.svelte`

- [ ] **Step 1: Create pocket detail page with responsive SVG chart**
  Create `apps/web/src/routes/pockets/[id]/+page.svelte`:
  ```html
  <script>
    import { apiFetch } from '$lib/api.js';
    import { invalidateAll } from '$app/navigation';
    export let data;

    let showModal = false;
    let topupAmount = '';
    let topupNote = '';

    $: pocket = data.pocket;
    $: entries = data.entries;

    // Compute SVG chart coordinates based on balance history over time
    // SVG Dimensions: 500 width, 200 height
    $: chartPoints = (() => {
      if (!entries || entries.length === 0) return [];
      
      // Chronological order (oldest to newest)
      const sorted = [...entries].sort((a, b) => new Date(a.date) - new Date(b.date));
      
      // Calculate cumulative balance points
      let balance = pocket.currentBalance - entries.reduce((acc, curr) => acc + curr.amountIdr, 0);
      const history = [];

      // Add starting point
      history.push({ date: sorted.length ? new Date(sorted[0].date) : new Date(), balance });

      sorted.forEach(entry => {
        balance += entry.amountIdr;
        history.push({ date: new Date(entry.date), balance });
      });

      const maxBal = Math.max(...history.map(h => h.balance), 1000);
      const minBal = Math.min(...history.map(h => h.balance), 0);
      const balDiff = maxBal - minBal || 1;

      return history.map((item, idx) => {
        const x = (idx / (history.length - 1 || 1)) * 500;
        const y = 200 - ((item.balance - minBal) / balDiff) * 160 - 20; // 20px padding top/bottom
        return { x, y, balance: item.balance, date: item.date };
      });
    })();

    $: pathString = chartPoints.map(p => `${p.x},${p.y}`).join(' L ');
    $: areaPathString = chartPoints.length 
      ? `M 0,200 L ${pathString} L 500,200 Z`
      : '';

    async function handleTopup() {
      if (!topupAmount) return;
      try {
        await apiFetch(`/api/pockets/${pocket._id}/topup`, {
          method: 'POST',
          body: JSON.stringify({
            amountIdr: parseFloat(topupAmount),
            note: topupNote || 'Topup Tabungan'
          })
        });
        showModal = false;
        topupAmount = '';
        topupNote = '';
        await invalidateAll();
      } catch (e) {
        alert(e.message);
      }
    }

    function formatIdr(amount) {
      return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(amount);
    }
  </script>

  {#if !pocket}
    <div class="card-premium p-12 text-center text-rose-400">
      Pocket tidak ditemukan.
    </div>
  {:else}
    <div class="space-y-8">
      <!-- Header -->
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div class="flex items-center gap-3">
            <span class="text-4xl">{pocket.icon || '💼'}</span>
            <div>
              <h1 class="text-3xl font-bold font-heading">{pocket.name}</h1>
              <p class="text-slate-400 mt-1">{pocket.description || 'Tanpa deskripsi'}</p>
            </div>
          </div>
        </div>
        <div class="flex items-center gap-4">
          <button on:click={() => showModal = true} class="btn-premium">Top-up Pocket</button>
          <a href="/pockets" class="bg-slate-800 hover:bg-slate-750 text-slate-300 font-semibold py-2.5 px-5 rounded-xl transition-all">Kembali</a>
        </div>
      </div>

      <!-- Overview Cards -->
      <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div class="card-premium">
          <span class="text-xs font-semibold uppercase tracking-wider text-slate-400">Current Valuation</span>
          <h3 class="text-2xl font-bold font-heading mt-2 text-indigo-400">{formatIdr(pocket.currentBalance)}</h3>
        </div>
        <div class="card-premium">
          <span class="text-xs font-semibold uppercase tracking-wider text-slate-400">Asset Type</span>
          <h3 class="text-2xl font-bold font-heading mt-2 text-slate-200 capitalize">{pocket.kind}</h3>
        </div>
        <div class="card-premium">
          <span class="text-xs font-semibold uppercase tracking-wider text-slate-400">Units Owned</span>
          <h3 class="text-2xl font-bold font-heading mt-2 text-emerald-400">
            {pocket.totalUnits ? pocket.totalUnits.toFixed(4) : '0'}
            <span class="text-sm font-medium text-slate-500">{pocket.kind === 'gold' ? 'grams' : pocket.kind === 'cash' ? 'IDR' : 'shares'}</span>
          </h3>
        </div>
      </div>

      <!-- Chart & Table Grid -->
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <!-- SVG Area Chart -->
        <div class="lg:col-span-2 card-premium flex flex-col justify-between">
          <h3 class="text-lg font-bold font-heading mb-4">Balance Growth History</h3>
          <div class="relative w-full h-56 bg-slate-950/40 rounded-xl overflow-hidden border border-slate-850 p-2">
            {#if chartPoints.length > 1}
              <svg viewBox="0 0 500 200" preserveAspectRatio="none" class="w-full h-full overflow-visible">
                <defs>
                  <linearGradient id="chartGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="#6366f1" stop-opacity="0.3" />
                    <stop offset="100%" stop-color="#6366f1" stop-opacity="0.0" />
                  </linearGradient>
                </defs>
                
                <!-- Area path fill -->
                <path d={areaPathString} fill="url(#chartGrad)" />
                
                <!-- Line path stroke -->
                <path d={`M ${pathString}`} fill="none" stroke="#6366f1" stroke-width="2.5" />
              </svg>
            {:else}
              <div class="w-full h-full flex items-center justify-center text-slate-500 text-sm">
                Grafik membutuhkan minimal 2 top-up entry.
              </div>
            {/if}
          </div>
        </div>

        <!-- Details Card -->
        <div class="card-premium h-fit space-y-4">
          <h3 class="text-lg font-bold font-heading">Asset Price Details</h3>
          <div class="space-y-3 divide-y divide-slate-800">
            <div class="pt-2 flex justify-between text-sm">
              <span class="text-slate-400">Asset Ticker</span>
              <span class="font-medium text-slate-200">{pocket.assetTicker || '-'}</span>
            </div>
            <div class="pt-3 flex justify-between text-sm">
              <span class="text-slate-400">Last Price per Unit</span>
              <span class="font-medium text-slate-200">{pocket.lastPricePerUnit ? formatIdr(pocket.lastPricePerUnit) : '-'}</span>
            </div>
            <div class="pt-3 flex justify-between text-sm">
              <span class="text-slate-400">Last Synced</span>
              <span class="font-medium text-slate-200">{pocket.lastPriceUpdatedAt ? new Date(pocket.lastPriceUpdatedAt).toLocaleString('id-ID') : 'Never'}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Historical Logs Table -->
      <div class="space-y-4">
        <h3 class="text-xl font-bold font-heading">Top-up History</h3>
        <div class="bg-slate-900/40 border border-slate-800/80 rounded-2xl overflow-hidden divide-y divide-slate-800/80">
          {#each entries as entry}
            <div class="p-4 flex flex-col md:flex-row md:items-center justify-between hover:bg-slate-900/20 transition-colors gap-2">
              <div>
                <p class="font-semibold text-slate-200">{entry.note || 'Pocket Topup'}</p>
                <p class="text-xs text-slate-500 mt-0.5">{new Date(entry.date).toLocaleString('id-ID')}</p>
              </div>
              <div class="flex items-center justify-between md:justify-end gap-8 text-right">
                {#if pocket.kind !== 'cash' && entry.units}
                  <div>
                    <span class="text-xs text-slate-400 block">Units Added</span>
                    <span class="font-medium text-slate-300 text-sm">+{entry.units.toFixed(4)}</span>
                  </div>
                {/if}
                <div>
                  <span class="text-xs text-slate-400 block">Amount IDR</span>
                  <span class="font-bold text-indigo-400 text-sm">+{formatIdr(entry.amountIdr)}</span>
                </div>
              </div>
            </div>
          {/each}
          {#if entries.length === 0}
            <div class="p-12 text-center text-slate-500">Belum ada riwayat top-up.</div>
          {/if}
        </div>
      </div>
    </div>

    <!-- Top-up Modal overlay -->
    {#if showModal}
      <div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
        <div class="bg-slate-900 border border-slate-800 w-full max-w-md rounded-2xl p-6 shadow-xl space-y-6">
          <h3 class="text-xl font-bold font-heading text-slate-100">Top-up Savings</h3>
          <form on:submit|preventDefault={handleTopup} class="space-y-4">
            <div>
              <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="topup-amount">Jumlah (IDR)</label>
              <input id="topup-amount" type="number" required bind:value={topupAmount} placeholder="500000" class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-100 focus:outline-none focus:border-indigo-500" />
            </div>

            <div>
              <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="topup-note">Catatan</label>
              <input id="topup-note" type="text" bind:value={topupNote} placeholder="Menabung dari bonus lembur" class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-100 focus:outline-none focus:border-indigo-500" />
            </div>

            <div class="flex items-center gap-4 pt-4">
              <button type="submit" class="flex-1 btn-premium">Simpan</button>
              <button type="button" on:click={() => showModal = false} class="flex-1 bg-slate-800 hover:bg-slate-750 text-slate-300 font-semibold py-2.5 px-4 rounded-xl transition-all">Batal</button>
            </div>
          </form>
        </div>
      </div>
    {/if}
  {/if}
  ```

---

### Task 5: Complete Verification

- [ ] **Step 1: Check compile safety**
  Run: `pnpm --filter neat-pocket-web build`
  Expected: Builds correctly.

- [ ] **Step 2: Run all backend tests sequentially**
  Run: `cd apps/server && pnpm test`
  Expected: All 18+ tests pass.
