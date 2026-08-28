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
export async function fetchGoldPrice(source = 'anekalogam') {
  const cleanSource = source.toLowerCase();
  const url = `https://logam-mulia-api.iamutaki.workers.dev/api/prices/${cleanSource}`;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Logam Mulia API returned status ${res.status}`);
    const body = await res.json();
    if (body.success && body.data && body.data.length > 0) {
      // Find pricing where weight is 1 gram, otherwise fallback to first item
      const goldItem = body.data.find(item => item.weight === 1);
      return goldItem ? goldItem.sellPrice : body.data[0].sellPrice;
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
  if (!pocket || pocket.kind === 'cash' || pocket.kind === 'rekening') return pocket;

  try {
    let unitPriceInIdr = null;

    if (pocket.kind === 'gold') {
      const source = pocket.assetTicker || 'anekalogam';
      unitPriceInIdr = await fetchGoldPrice(source);
    } else if (pocket.kind === 'stock' || pocket.kind === 'crypto') {
      if (!pocket.assetTicker) {
        throw new Error(`Asset ticker is missing on pocket ${pocket._id}`);
      }
      const actualUsdRate = usdRate || (await getUsdToIdrRate());
      const { price, currency } = await fetchYahooPrice(pocket.assetTicker);
      if (currency === 'USD') {
        unitPriceInIdr = price * actualUsdRate;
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
    throw e;
  }
  return pocket;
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
