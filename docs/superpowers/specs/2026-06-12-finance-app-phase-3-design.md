# Neat Pocket — Phase 3: Pocket & Aset Design Document

## 1. Overview
This document specifies the technical design for **Phase 3: Pocket & Aset**.
It outlines the integrations for real-time asset pricing (Emas/Gold, Stocks, and Crypto), the architecture of the daily background cron jobs running as separate modules, and SvelteKit detailed pocket history pages with interactive SVG charts.

---

## 2. Server Directory Additions & Cron Job Setup

To keep the codebase clean and self-documenting, cron job registrations are separated from the main API routes and server boot logic.

### 2.1 File Additions
```
apps/server/
├── src/
│   ├── cron/
│   │   └── assetPriceCron.js  ← node-cron schedule configuration
│   ├── services/
│   │   └── asset.service.js   ← Yahoo Finance & Logam Mulia pricing integrations
│   ...
```

### 2.2 Cron Job Scheduler (`cron/assetPriceCron.js`)
Configured to run daily at 08:00 WIB in the `Asia/Jakarta` timezone.
```javascript
import cron from 'node-cron';
import { updateAllAssetPrices } from '../services/asset.service.js';

export function startCronJobs() {
  console.log('Registering background cron jobs...');

  // Run daily at 08:00 WIB (Jakarta)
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

---

## 3. Asset Pricing Service (`services/asset.service.js`)

This service integrates external APIs and handles standalone MongoDB instances without breaking under network or mapping failures.

### 3.1 Integrations
*   **Emas (Gold):** Hits `https://logam-mulia-api.iamutaki.workers.dev/api/prices/antam` (or pegadaian/galeri24). Uses the first data node's `sellPrice` (price per gram in IDR).
*   **Stocks / Crypto:** Uses `yahoo-finance2`.
    *   Shares in IDR (e.g., `BBCA.JK`) are saved directly.
    *   USD assets (e.g., `AAPL`, `BTC-USD`) convert to IDR using the real-time `IDR=X` currency rate from Yahoo Finance.

### 3.2 Service Implementation Specs
*   `updateAllAssetPrices()`: Fetches all pockets with kinds other than `'cash'`.
*   Updates `lastPricePerUnit`, `lastPriceUpdatedAt`, and recalculates `currentBalance = totalUnits * lastPricePerUnit` for each active pocket.
*   Catches failures per pocket to guarantee that one failing API request does not block others.

---

## 4. SvelteKit Pocket Detail & Trend Chart

Allows users to view historical deposits, convert cash to asset units, and visualize asset growth.

### 4.1 Routing Files
*   `GET /api/pockets/:id/entries`: Returns details of historical pocket updates.
*   `apps/web/src/routes/pockets/[id]/+page.js`: Loads pocket info and entries list.
*   `apps/web/src/routes/pockets/[id]/+page.svelte`: Detailed pocket page.

### 4.2 Premium SVG Area Chart (Zero-Dependency)
*   Plots cumulative balance over time.
*   Uses a gradient fill and responsive viewport coordinates inside a clean SVG block.
