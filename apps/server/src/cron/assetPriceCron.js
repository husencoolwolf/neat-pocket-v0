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
