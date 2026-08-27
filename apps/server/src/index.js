import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { connectDB } from './lib/db.js';
import dotenv from 'dotenv';
import authRouter from './routes/auth.js';
import txRouter from './routes/transactions.js';
import pocketRouter from './routes/pockets.js';
import labelRouter from './routes/labels.js';
import pmRouter from './routes/payment_methods.js';
import uploadRouter from './routes/upload.js';
import attachmentRouter from './routes/attachments.js';
import categoryRouter from './routes/categories.js';
import { seedMasterCategoriesIfEmpty } from './services/category.service.js';
import { seedPaymentMethodsIfEmpty } from './services/payment_method.service.js';
import { startCronJobs } from './cron/assetPriceCron.js';
import { initWhatsappBot } from './services/whatsapp.service.js';

dotenv.config();
const app = new Hono();

app.use('*', cors({
  origin: '*',
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization']
}));

app.use('/uploads/*', serveStatic({ root: './public' }));

app.get('/health', (c) => c.json({ status: 'ok' }));

app.route('/api/auth', authRouter);
app.route('/api/transactions', txRouter);
app.route('/api/pockets', pocketRouter);
app.route('/api/labels', labelRouter);
app.route('/api/payment-methods', pmRouter);
app.route('/api/upload', uploadRouter);
app.route('/api/attachments', attachmentRouter);
app.route('/api/categories', categoryRouter);

const port = parseInt(process.env.PORT || '3001', 10);
console.log(`Starting server on port ${port}...`);

if (process.env.NODE_ENV !== 'test') {
  connectDB().then(async () => {
    await seedMasterCategoriesIfEmpty();
    await seedPaymentMethodsIfEmpty();
    startCronJobs();
    initWhatsappBot();
    const server = serve({
      fetch: app.fetch,
      port
    });

    server.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        console.error(`\n⚠️  PORT ${port} SUDAH DIGUNAKAN! Server Neat Pocket mungkin sudah berjalan di terminal lain.`);
        console.error(`   Silakan tutup server yang sudah berjalan, atau jalankan port lain menggunakan: PORT=3002 pnpm dev\n`);
        process.exit(0); // Exit cleanly without panicking/stack trace
      } else {
        console.error('Server error:', err);
      }
    });
  }).catch((err) => {
    console.error('Failed to start server:', err);
  });
}

export default app;
