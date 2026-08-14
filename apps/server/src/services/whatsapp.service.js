import { makeWASocket, useMultiFileAuthState, DisconnectReason, downloadContentFromMessage, fetchLatestBaileysVersion } from '@whiskeysockets/baileys';
import qrcode from 'qrcode-terminal';
import path from 'path';
import fs from 'fs';
import pino from 'pino';
import mongoose from 'mongoose';
import { User } from '../models/user.js';
import { Transaction } from '../models/transaction.js';
import { Pocket } from '../models/pocket.js';
import { WASession } from '../models/wa_session.js';
import { normalizePhoneNumber } from '../lib/phone.js';
import { parseReceiptImage } from './gemini.service.js';
import { optimizeAndSaveImage } from './image.service.js';
import { createTransaction } from './finance.service.js';
import { USyncQuery } from '@whiskeysockets/baileys/lib/WAUSync/USyncQuery.js';
import { USyncUser } from '@whiskeysockets/baileys/lib/WAUSync/USyncUser.js';

/**
 * Strips companion device suffix and returns the base JID.
 * @param {string} jid - The JID to clean.
 * @returns {string} The cleaned base JID.
 */
export function getCleanJid(jid) {
  if (!jid) return '';
  const [user, domain] = jid.split('@');
  return domain ? `${user.split(':')[0]}@${domain}` : user.split(':')[0];
}

let sock = null;
let reconnectTimeout = null;
const SESSION_DIR = path.join(process.cwd(), 'wa-session');

/**
 * Initializes the WhatsApp Bot connection using Baileys.
 * Displays QR code in the terminal if credentials are not present.
 */
export async function initWhatsappBot() {
  if (process.env.NODE_ENV === 'test') return;

  if (reconnectTimeout) {
    clearTimeout(reconnectTimeout);
    reconnectTimeout = null;
  }

  // Teardown existing socket and remove listeners to prevent memory leaks
  if (sock) {
    console.log('Cleaning up existing WhatsApp socket connection...');
    try {
      sock.ev.removeAllListeners();
      sock.end(undefined);
    } catch (err) {
      console.warn('Error cleaning up WhatsApp socket:', err.message);
    }
    sock = null;
  }

  if (!fs.existsSync(SESSION_DIR)) {
    fs.mkdirSync(SESSION_DIR, { recursive: true });
  }

  const { state, saveCreds } = await useMultiFileAuthState(SESSION_DIR);
  const logger = pino({ level: 'warn' });

  let version = [2, 3000, 1017531287]; // stable fallback
  try {
    const latestVersion = await fetchLatestBaileysVersion();
    version = latestVersion.version;
    console.log(`Using latest WhatsApp Web version: ${version.join('.')}`);
  } catch (err) {
    console.warn('Failed to fetch latest WhatsApp version, using fallback:', err.message);
  }

  sock = makeWASocket({
    auth: state,
    logger,
    version,
    printQRInTerminal: false,
    syncFullHistory: false,
    fireInitQueries: false,
    defaultQueryTimeoutMs: 60000,
    connectTimeoutMs: 60000
  });

  sock.ev.on('connection.update', (update) => {
    const { connection, lastDisconnect, qr } = update;
    
    if (qr) {
      console.log('\n--- SCAN QR CODE UNTUK MENJADI GATEWAY WHATSAPP ---');
      qrcode.generate(qr, { small: true });
      console.log('--------------------------------------------------\n');
    }

    if (connection === 'close') {
      handleWaDisconnection(lastDisconnect);
    } else if (connection === 'open') {
      console.log('WhatsApp Bot Connection is Open and Ready!');
    }
  });

  sock.ev.on('creds.update', async () => {
    try {
      if (!fs.existsSync(SESSION_DIR)) {
        fs.mkdirSync(SESSION_DIR, { recursive: true });
      }
      await saveCreds();
    } catch (err) {
      console.warn('[WA BOT] Warning saving credentials:', err.message);
    }
  });

  sock.ev.on('chats.phoneNumberShare', async ({ lid, jid }) => {
    try {
      const rawPhone = jid.split('@')[0];
      const phone = normalizePhoneNumber(rawPhone);
      const cleanLid = getCleanJid(lid);
      
      const user = await User.findOne({ phone });
      if (user) {
        if (user.waJid !== cleanLid) {
          user.waJid = cleanLid;
          await user.save();
          console.log(`[WA BOT] Auto-mapped user ${user.email} from phone ${phone} to LID JID ${cleanLid}`);
        }
      } else {
        console.log(`[WA BOT] chats.phoneNumberShare: No verified user found for phone: ${phone}`);
      }
    } catch (err) {
      console.error('[WA BOT] Error in chats.phoneNumberShare listener:', err);
    }
  });

  sock.ev.on('messages.upsert', async (m) => {
    try {
      await handleIncomingMessage(m);
    } catch (e) {
      console.error('Error handling WhatsApp message event:', e);
    }
  });
}

/**
 * Resolves the official WhatsApp JID (either standard @s.whatsapp.net or @lid)
 * for a given normalized phone number by querying WhatsApp servers.
 * This is necessary because newer WhatsApp clients route messages via their LID JIDs.
 * 
 * @param {string} phone - The normalized phone number to resolve.
 * @returns {Promise<string>} The official WhatsApp JID, or a fallback to standard JID.
 */
export async function resolveWaJid(phone) {
  console.log(`[WA BIND] Resolving JID for phone: ${phone}. sock is defined: ${!!sock}`);
  if (process.env.NODE_ENV === 'test' || !sock) {
    console.log(`[WA BIND] resolveWaJid fallback (test or offline) to: ${phone}@s.whatsapp.net`);
    return `${phone}@s.whatsapp.net`;
  }
  try {
    const result = await sock.onWhatsApp(phone);
    console.log(`[WA BIND] sock.onWhatsApp result:`, JSON.stringify(result, null, 2));
    if (result && result.length > 0 && result[0].exists) {
      console.log(`[WA BIND] Resolved JID: ${result[0].jid}`);
      return result[0].jid;
    }
  } catch (err) {
    console.error('[WA BIND] Failed to resolve WA JID:', err);
  }
  console.log(`[WA BIND] Fallback resolved JID to: ${phone}@s.whatsapp.net`);
  return `${phone}@s.whatsapp.net`;
}

/**
 * Queries the WhatsApp USync protocol to resolve the standard phone JID 
 * associated with a given LID JID.
 * 
 * @param {string} lidJid - The LID JID (e.g. "263371689615545@lid") to resolve.
 * @returns {Promise<string|null>} The resolved standard JID (e.g. "6287771236822@s.whatsapp.net"), or null.
 */
export async function getPhoneJidFromLid(lidJid) {
  if (process.env.NODE_ENV === 'test' || !sock) return null;
  try {
    const usyncQuery = new USyncQuery()
      .withContactProtocol()
      .withUser(new USyncUser().withId(lidJid));
    const result = await sock.executeUSyncQuery(usyncQuery);
    if (result && result.list && result.list.length > 0) {
      console.log(`[WA BOT] USync query result for LID ${lidJid}:`, JSON.stringify(result, null, 2));
      const match = result.list[0];
      if (match && match.id && match.id.endsWith('@s.whatsapp.net')) {
        return match.id;
      }
    }
  } catch (err) {
    console.error(`[WA BOT] Failed to resolve phone JID for LID ${lidJid}:`, err);
  }
  return null;
}

/**
 * Sends OTP verification message to target phone number.
 * @param {string} phone - Target normalized phone number.
 * @param {string} otp - The 6-digit OTP code.
 */
export async function sendOtpToWhatsapp(phone, otp) {
  if (process.env.NODE_ENV === 'test') {
    console.log(`[TEST MODE] OTP for ${phone}: ${otp}`);
    return;
  }
  if (!sock) {
    throw new Error('WhatsApp service is offline. Please try again later.');
  }
  const jid = `${phone}@s.whatsapp.net`;
  return await sock.sendMessage(jid, {
    text: `Kode verifikasi WhatsApp Neat Pocket Anda adalah: *${otp}*\nBerlaku selama 5 menit. Masukkan kode ini di aplikasi web, atau balas pesan ini dengan mengetik: *.verify ${otp}*`
  });
}

/**
 * Main orchestrator for incoming WhatsApp messages.
 * Matches sender JID, checks verification status, routes states or parses text commands.
 * @param {object} m - Message upsert payload from Baileys.
 */
export async function handleIncomingMessage(m) {
  if (m.type !== 'notify') return;
  const message = m.messages[0];
  console.log('[WA BOT] Incoming message event:');
  console.dir(message, {depth: null});

  if (!message.message) {
    console.log('[WA BOT] Ignored: message.message is empty');
    return;
  }
  if (message.key.fromMe) {
    console.log('[WA BOT] Ignored: message is from Me');
    return;
  }

  const senderJid = message.key.remoteJid;
  console.log('[WA BOT] Sender JID:', senderJid);
  
  const isDirect = senderJid.endsWith('@s.whatsapp.net') || 
                   senderJid.endsWith('@lid') || 
                   senderJid.endsWith('@c.us');
                   
  if (!isDirect) {
    console.log('[WA BOT] Ignored: not a direct message JID');
    return;
  }

  // Strip companion device suffix (e.g., :1, :2) and domain
  const cleanJid = getCleanJid(senderJid);
  const rawPhone = cleanJid.split('@')[0];
  const phone = normalizePhoneNumber(rawPhone);
  console.log('[WA BOT] Normalized phone:', phone);
  
  let user = await User.findOne({
    $or: [
      { waJid: cleanJid },
      { phone }
    ],
    waVerified: true
  });
  console.log('[WA BOT] Found verified user:', user ? user.name : 'null');
  
  if (!user && cleanJid.endsWith('@lid')) {
    console.log(`[WA BOT] User not found by LID JID directly. Attempting USync query for phone JID mapping...`);
    const resolvedPhoneJid = await getPhoneJidFromLid(cleanJid);
    if (resolvedPhoneJid) {
      const resolvedRawPhone = resolvedPhoneJid.split('@')[0];
      const resolvedPhone = normalizePhoneNumber(resolvedRawPhone);
      console.log(`[WA BOT] USync resolved JID: ${resolvedPhoneJid}, phone: ${resolvedPhone}`);
      
      user = await User.findOne({ phone: resolvedPhone, waVerified: true });
      if (user) {
        console.log(`[WA BOT] Found user ${user.name} via resolved phone JID. Saving JID mapping to database.`);
        user.waJid = cleanJid;
        await user.save();
      }
    }
  }

  // Extract message body text
  const body = message.message.conversation || 
               message.message.extendedTextMessage?.text || 
               message.message.imageMessage?.caption ||
               '';

  const args = body.trim().split(/\s+/);
  const command = args[0].toLowerCase();

  // Allow unverified users to verify themselves directly via WhatsApp reply with OTP
  if (command === '.verify') {
    const otp = args[1];
    if (!otp || otp.length !== 6) {
      await sock.sendMessage(senderJid, { text: 'Format salah. Gunakan: *.verify [6-digit-otp]*' });
      return;
    }
    const senderPhone = phone;
    const pendingUser = await User.findOne({ otpCode: otp, phone: senderPhone, otpExpires: { $gt: new Date() } });
    if (!pendingUser) {
      await sock.sendMessage(senderJid, { text: '❌ Kode OTP tidak valid atau sudah kedaluwarsa. Silakan minta kode baru dari aplikasi web.' });
      return;
    }
    
    pendingUser.waJid = cleanJid;
    pendingUser.waVerified = true;
    pendingUser.otpCode = null;
    pendingUser.otpExpires = null;
    await pendingUser.save();
    
    await sock.sendMessage(senderJid, {
      text: '✅ WhatsApp Anda berhasil terhubung! Anda sekarang dapat mencatat keuangan menggunakan bot ini.'
    });
    return;
  }

  if (!user) {
    console.log('[WA BOT] Sending registration warning reply to:', senderJid);
    await sock.sendMessage(senderJid, {
      text: '⚠️ Nomor Anda belum terdaftar atau tersinkron dengan WhatsApp bot.\n\nSilakan hubungkan nomor di menu Pengaturan aplikasi web, atau jika Anda sudah memverifikasi di web, balas pesan ini dengan mengetik:\n*.verify [6-digit-otp-terakhir]* untuk sinkronisasi.'
    });
    return;
  }

  // State Machine routing
  const activeSession = await WASession.findOne({ userId: user._id, phone, expiresAt: { $gt: new Date() } });
  if (activeSession) {
    await handleActiveSession(senderJid, user, body, activeSession);
    return;
  }

  // Check for image attachment
  const imageMsg = message.message.imageMessage;
  if (imageMsg) {
    await processImageMessage(senderJid, user, phone, imageMsg);
    return;
  }

  // Fallback to text command processor
  await processTextCommand(senderJid, user, body);
}

/**
 * Handles messages when a user is in an active interactive session.
 * @param {string} senderJid - The recipient JID.
 * @param {object} user - The mongoose user document.
 * @param {string} body - The message content.
 * @param {object} session - The active WASession document.
 */
export async function handleActiveSession(senderJid, user, body, session) {
  const input = body.trim();
  const inputUpper = input.toUpperCase();

  if (inputUpper === 'BATAL') {
    await WASession.findByIdAndDelete(session._id);
    await sock.sendMessage(senderJid, { text: '❌ Transaksi dibatalkan.' });
    return;
  }

  if (session.state === 'pending_confirm') {
    const pocketChoices = session.pendingData.pocketChoices || [];
    const choice = parseInt(input, 10);

    if (inputUpper === 'SIMPAN') {
      const tx = await createTransaction({
        userId: user._id,
        type: session.pendingData.type || 'expense',
        amount: session.pendingData.amount,
        category: session.pendingData.category,
        note: session.pendingData.note,
        date: session.pendingData.date,
        receiptImageUrl: session.pendingData.receiptImageUrl,
        attachments: session.pendingData.attachments || [],
        pocketId: null,
        source: 'whatsapp'
      });
      await WASession.findByIdAndDelete(session._id);
      await sock.sendMessage(senderJid, {
        text: `✅ Tersimpan! Pengeluaran Rp ${tx.transaction.amount.toLocaleString('id-ID')} di ${tx.transaction.category} (${tx.transaction.note || ''}).`
      });
    } else if (!isNaN(choice) && choice >= 1 && choice <= pocketChoices.length) {
      const selectedPocket = pocketChoices[choice - 1];
      const tx = await createTransaction({
        userId: user._id,
        type: session.pendingData.type || 'expense',
        amount: session.pendingData.amount,
        category: session.pendingData.category,
        note: session.pendingData.note,
        date: session.pendingData.date,
        receiptImageUrl: session.pendingData.receiptImageUrl,
        attachments: session.pendingData.attachments || [],
        pocketId: selectedPocket.id,
        source: 'whatsapp'
      });
      await WASession.findByIdAndDelete(session._id);
      await sock.sendMessage(senderJid, {
        text: `✅ Tersimpan! Pengeluaran Rp ${tx.transaction.amount.toLocaleString('id-ID')} di ${tx.transaction.category} (${tx.transaction.note || ''}) ke pocket *${selectedPocket.name}*.`
      });
    } else {
      let errorMsg = 'Silakan balas *SIMPAN* untuk menyimpan transaksi, atau *BATAL* untuk membatalkan.';
      if (pocketChoices.length > 0) {
        errorMsg = `⚠️ Pilihan tidak valid. Silakan balas dengan angka 1 sampai ${pocketChoices.length}, atau balas *SIMPAN* untuk menyimpan tanpa pocket, atau *BATAL*.`;
      }
      await sock.sendMessage(senderJid, { text: errorMsg });
    }
    return;
  }

  if (session.state === 'pending_pocket_select') {
    const choice = parseInt(input, 10);
    const choices = session.pendingData.pocketChoices || [];
    if (isNaN(choice) || choice < 1 || choice > choices.length) {
      await sock.sendMessage(senderJid, {
        text: `⚠️ Pilihan tidak valid. Silakan balas dengan angka 1 sampai ${choices.length}, atau balas *BATAL*.`
      });
      return;
    }

    const selectedPocket = choices[choice - 1];
    const tx = await createTransaction({
      userId: user._id,
      type: 'saving',
      amount: session.pendingData.amount,
      category: 'Tabungan',
      note: `Topup Pocket ${selectedPocket.name}`,
      pocketId: selectedPocket.id,
      source: 'whatsapp'
    });

    await WASession.findByIdAndDelete(session._id);
    await sock.sendMessage(senderJid, {
      text: `✅ Berhasil menabung *Rp ${session.pendingData.amount.toLocaleString('id-ID')}* ke pocket *${selectedPocket.name}*.`
    });
    return;
  }

  if (session.state === 'pending_manual_amount') {
    const cleanAmount = input.replace(/\D/g, '');
    const amount = parseFloat(cleanAmount);
    if (isNaN(amount) || amount <= 0) {
      await sock.sendMessage(senderJid, {
        text: '⚠️ Nominal tidak valid. Silakan ketik nominal angka saja (misal: *50000*) atau balas *BATAL*.'
      });
      return;
    }

    const pockets = await Pocket.find({ userId: user._id });
    const pocketChoices = pockets.map(p => ({ id: p._id.toString(), name: p.name }));

    session.state = 'pending_confirm';
    session.pendingData = {
      type: 'expense',
      amount,
      category: 'Lainnya',
      note: session.pendingData.note || 'Struk Belanja (Manual)',
      receiptImageUrl: session.pendingData.receiptImageUrl,
      attachments: session.pendingData.attachments || [],
      pocketChoices
    };
    await session.save();

    let pocketInstructions = '';
    if (pocketChoices.length > 0) {
      pocketInstructions = '\n\nPilih Pocket untuk mencatat pengeluaran ini:\n' +
        pocketChoices.map((p, idx) => `${idx + 1}. ${p.name}`).join('\n') +
        '\n\nKetik angka pilihan (contoh: *1*), atau balas *SIMPAN* jika tidak ingin menggunakan pocket, atau balas *BATAL* untuk membatalkan.';
    } else {
      pocketInstructions = '\n\nBalas *SIMPAN* untuk menyimpan transaksi, atau *BATAL* untuk membatalkan.';
    }

    await sock.sendMessage(senderJid, {
      text: `💰 Total Belanja: *Rp ${amount.toLocaleString('id-ID')}*${pocketInstructions}`
    });
    return;
  }
}

/**
 * Downloads receipt image, converts it to WebP, parses it via Gemini with manual fallback.
 * @param {string} senderJid - Sender's WhatsApp ID.
 * @param {object} user - User model object.
 * @param {string} phone - User's normalized phone number.
 * @param {object} imageMsg - The Baileys imageMessage object.
 */
export async function processImageMessage(senderJid, user, phone, imageMsg) {
  await sock.sendMessage(senderJid, { text: '🔄 Memproses struk belanja Anda dengan Gemini AI...' });

  try {
    const stream = await downloadContentFromMessage(imageMsg, 'image');
    let buffer = Buffer.alloc(0);
    for await (const chunk of stream) {
      buffer = Buffer.concat([buffer, chunk]);
    }

    const { attachment, url } = await optimizeAndSaveImage(buffer, 'receipt.jpg', user._id);
    let parsed;

    try {
      parsed = await parseReceiptImage(buffer, imageMsg.mimetype || 'image/jpeg');
    } catch (geminiError) {
      console.error('Gemini processing failed, initiating manual amount fallback:', geminiError);

      await WASession.deleteMany({ userId: user._id, phone });
      await WASession.create({
        userId: user._id,
        phone,
        state: 'pending_manual_amount',
        pendingData: {
          receiptImageUrl: url,
          note: imageMsg.caption || 'Struk Belanja (Manual)',
          attachments: attachment?._id ? [attachment._id] : []
        },
        expiresAt: new Date(Date.now() + 10 * 60 * 1000) // 10 minutes TTL
      });

      await sock.sendMessage(senderJid, {
        text: `⚠️ Gagal menganalisis struk otomatis: ${geminiError.message}.\n\nSilakan balas pesan ini dengan mengetikkan *total nominal belanja* Anda secara manual (contoh: *50000*), atau balas *BATAL*.`
      });
      return;
    }

    // Save parsed transaction session for confirmation
    let note = parsed.merchant || 'Struk Belanja';
    if (parsed.items && parsed.items.length > 0) {
      const itemsList = parsed.items.map(item => {
        if (item && typeof item === 'object' && item.name) {
          const qty = item.quantity || 1;
          const priceStr = item.price ? `: Rp ${item.price.toLocaleString('id-ID')}` : '';
          return `- ${item.name} x${qty}${priceStr}`;
        }
        return `- ${String(item)}`;
      }).join('\n');
      note = `${note}\n${itemsList}`;
    }

    let txDate = new Date();
    if (parsed.date) {
      const parsedTime = Date.parse(parsed.date);
      if (!isNaN(parsedTime)) {
        txDate = new Date(parsedTime);
      }
    }

    const pockets = await Pocket.find({ userId: user._id });
    const pocketChoices = pockets.map(p => ({ id: p._id.toString(), name: p.name }));

    await WASession.deleteMany({ userId: user._id, phone });
    await WASession.create({
      userId: user._id,
      phone,
      state: 'pending_confirm',
      pendingData: {
        type: 'expense',
        amount: parsed.amount,
        category: parsed.category || 'Belanja',
        note: note,
        date: txDate,
        receiptImageUrl: url,
        attachments: attachment?._id ? [attachment._id] : [],
        pocketChoices
      },
      expiresAt: new Date(Date.now() + 10 * 60 * 1000) // 10 minutes TTL
    });

    let pocketInstructions = '';
    if (pocketChoices.length > 0) {
      pocketInstructions = '\n\nPilih Pocket untuk mencatat pengeluaran ini:\n' +
        pocketChoices.map((p, idx) => `${idx + 1}. ${p.name}`).join('\n') +
        '\n\nKetik angka pilihan (contoh: *1*), atau balas *SIMPAN* jika tidak ingin menggunakan pocket, atau balas *BATAL* untuk membatalkan.';
    } else {
      pocketInstructions = '\n\nBalas *SIMPAN* untuk menyimpan transaksi, atau *BATAL* untuk membatalkan.';
    }

    const replyText = `🏪 *${parsed.merchant || 'Struk Belanja'}*\n💰 Total: *Rp ${parsed.amount.toLocaleString('id-ID')}*\n📂 Kategori: *${parsed.category || 'Belanja'}*\n📅 Tanggal Struk: *${txDate.toLocaleDateString('id-ID')}*\n📝 Catatan: *${note}*${pocketInstructions}`;
    await sock.sendMessage(senderJid, { text: replyText });

  } catch (error) {
    console.error('General error processing image message:', error);
    await sock.sendMessage(senderJid, {
      text: '⚠️ Terjadi kesalahan sistem saat memproses gambar Anda. Silakan coba kirim ulang.'
    });
  }
}

/**
 * Parses and executes text command messages.
 * @param {string} senderJid - Sender's WhatsApp ID.
 * @param {object} user - User database model.
 * @param {string} body - Message content.
 */
async function processTextCommand(senderJid, user, body) {
  const args = body.trim().split(/\s+/);
  const command = args[0].toLowerCase();

  if (command === '.test') {
    await sock.sendMessage(senderJid, { text: '✅ Test berhasil! Bot WhatsApp Neat Pocket aktif dan merespon dengan benar.' });
    return;
  }

  if (command === 'catat' || command === 'masuk') {
    const rawAmount = args[1] ? args[1].replace(/\./g, '').replace(/,/g, '') : '';
    const amount = parseFloat(rawAmount);
    const note = args.slice(2).join(' ');
    if (isNaN(amount) || amount <= 0 || !note) {
      await sock.sendMessage(senderJid, {
        text: `Format salah. Gunakan:\n*${command} [jumlah] [catatan]*\nContoh: *${command} 50000 makan siang*`
      });
      return;
    }
    const txType = command === 'catat' ? 'expense' : 'income';
    const category = txType === 'expense' ? 'Lainnya' : 'Gaji';
    
    await createTransaction({
      userId: user._id,
      type: txType,
      amount,
      category,
      note,
      source: 'whatsapp'
    });

    await sock.sendMessage(senderJid, {
      text: `✅ Berhasil dicatat: *Rp ${amount.toLocaleString('id-ID')}* untuk *${note}* (${txType === 'expense' ? 'Pengeluaran' : 'Pemasukan'}).`
    });
    return;
  }

  if (command === 'tabung') {
    const rawAmount = args[1] ? args[1].replace(/\./g, '').replace(/,/g, '') : '';
    const amount = parseFloat(rawAmount);
    if (isNaN(amount) || amount <= 0) {
      await sock.sendMessage(senderJid, {
        text: 'Format salah. Gunakan:\n*tabung [jumlah] [nama_pocket]*\nContoh: *tabung 500000 tabungan darurat*'
      });
      return;
    }

    const targetPocketName = args.slice(2).join(' ').replace('#', '').trim();
    const pockets = await Pocket.find({ userId: user._id });

    if (pockets.length === 0) {
      await sock.sendMessage(senderJid, {
        text: '⚠️ Anda belum memiliki pocket. Silakan buat pocket terlebih dahulu di aplikasi web.'
      });
      return;
    }

    // Exact matching or search by name if provided
    if (targetPocketName) {
      const matchedPocket = pockets.find(p => p.name.toLowerCase() === targetPocketName.toLowerCase());
      if (matchedPocket) {
        await createTransaction({
          userId: user._id,
          type: 'saving',
          amount,
          category: 'Tabungan',
          note: `Topup Pocket ${matchedPocket.name}`,
          pocketId: matchedPocket._id,
          source: 'whatsapp'
        });
        await sock.sendMessage(senderJid, {
          text: `✅ Berhasil menabung *Rp ${amount.toLocaleString('id-ID')}* ke pocket *${matchedPocket.name}*.`
        });
      } else {
        await sock.sendMessage(senderJid, {
          text: `⚠️ Pocket "${targetPocketName}" tidak ditemukan. Berikut daftar pocket Anda:\n` + 
                pockets.map((p, idx) => `${idx + 1}. ${p.name}`).join('\n')
        });
      }
      return;
    }

    // If no pocket name provided
    if (pockets.length === 1) {
      // Auto match only pocket
      await createTransaction({
        userId: user._id,
        type: 'saving',
        amount,
        category: 'Tabungan',
        note: `Topup Pocket ${pockets[0].name}`,
        pocketId: pockets[0]._id,
        source: 'whatsapp'
      });
      await sock.sendMessage(senderJid, {
        text: `✅ Berhasil menabung *Rp ${amount.toLocaleString('id-ID')}* ke pocket *${pockets[0].name}*.`
      });
      return;
    }

    const phone = normalizePhoneNumber(user.phone);
    await WASession.deleteMany({ userId: user._id, phone });
    // Prompt user to select a pocket from numbered choices
    await WASession.create({
      userId: user._id,
      phone,
      state: 'pending_pocket_select',
      pendingData: {
        amount,
        pocketChoices: pockets.map(p => ({ id: p._id.toString(), name: p.name }))
      },
      expiresAt: new Date(Date.now() + 10 * 60 * 1000)
    });

    await sock.sendMessage(senderJid, {
      text: `Pilih pocket untuk menabung Rp ${amount.toLocaleString('id-ID')}:\n` + 
            pockets.map((p, idx) => `${idx + 1}. ${p.name}`).join('\n') + 
            '\n\nBalas dengan nomor pilihan Anda, atau balas *BATAL*.'
    });
    return;
  }

  if (command === '.saldo') {
    const summary = await getUserBalanceSummary(user._id);
    await sock.sendMessage(senderJid, {
      text: `💰 *Saldo Bersih Anda saat ini:* Rp ${summary.net.toLocaleString('id-ID')}`
    });
    return;
  }

  if (command === '.pocket') {
    const pockets = await Pocket.find({ userId: user._id });
    if (pockets.length === 0) {
      await sock.sendMessage(senderJid, { text: 'Anda belum memiliki pocket.' });
      return;
    }
    let response = '📂 *Daftar Pocket Anda:*\n';
    pockets.forEach((p, idx) => {
      response += `${idx + 1}. *${p.name}* (${p.kind}): Rp ${p.currentBalance.toLocaleString('id-ID')}`;
      if (p.targetAmount) {
        const pct = Math.round((p.currentBalance / p.targetAmount) * 100);
        response += ` (Target: Rp ${p.targetAmount.toLocaleString('id-ID')} - ${pct}%)`;
      }
      response += '\n';
    });
    await sock.sendMessage(senderJid, { text: response });
    return;
  }

  if (command === '.bulan') {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
    const txs = await Transaction.find({
      userId: user._id,
      date: { $gte: start, $lte: end }
    });
    let income = 0;
    let expense = 0;
    let saving = 0;
    txs.forEach(t => {
      if (t.type === 'income') income += t.amount;
      else if (t.type === 'expense') expense += t.amount;
      else if (t.type === 'saving') saving += t.amount;
    });
    const monthlyText = `📅 *Ringkasan Bulan Ini (${now.toLocaleString('id-ID', { month: 'long', year: 'numeric' })}):*\n` +
           `- Pemasukan: *Rp ${income.toLocaleString('id-ID')}*\n` +
           `- Pengeluaran: *Rp ${expense.toLocaleString('id-ID')}*\n` +
           `- Tabungan: *Rp ${saving.toLocaleString('id-ID')}*\n` +
           `- Bersih (Net): *Rp ${(income - expense - saving).toLocaleString('id-ID')}*`;
    await sock.sendMessage(senderJid, { text: monthlyText });
    return;
  }

  if (command === '.minggu') {
    const start = new Date();
    start.setDate(start.getDate() - 7);
    const txs = await Transaction.find({
      userId: user._id,
      date: { $gte: start }
    }).sort({ date: -1 });

    if (txs.length === 0) {
      await sock.sendMessage(senderJid, { text: 'Tidak ada transaksi dalam 7 hari terakhir.' });
      return;
    }
    let response = '📅 *Transaksi 7 Hari Terakhir:*\n';
    txs.forEach((t) => {
      const dateStr = new Date(t.date).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
      const sign = t.type === 'income' ? '➕' : (t.type === 'expense' ? '➖' : '📂');
      response += `${dateStr} | ${sign} *Rp ${t.amount.toLocaleString('id-ID')}* - ${t.note || t.category}\n`;
    });
    await sock.sendMessage(senderJid, { text: response });
    return;
  }

  // Help command / default prompt
  const helpText = `💡 *Perintah Neat Pocket:*
- *catat [nominal] [catatan]*: Catat pengeluaran.
- *masuk [nominal] [catatan]*: Catat pemasukan.
- *tabung [nominal] [nama_pocket]*: Masukkan uang ke pocket.
- Kirim foto struk belanja untuk pencatatan otomatis menggunakan AI.
- *.saldo*: Cek saldo bersih Anda.
- *.pocket*: Cek daftar pocket & saldo masing-masing.
- *.bulan*: Cek ringkasan pemasukan & pengeluaran bulan ini.
- *.minggu*: Cek riwayat transaksi 7 hari terakhir.`;

  await sock.sendMessage(senderJid, { text: helpText });
}

/**
 * Calculates user's lifetime financial summary.
 * @param {string} userId - User document ID.
 * @returns {Promise<{income: number, expense: number, saving: number, net: number}>} Summary numbers.
 */
async function getUserBalanceSummary(userId) {
  const results = await Transaction.aggregate([
    { $match: { userId: new mongoose.Types.ObjectId(userId) } },
    {
      $group: {
        _id: '$type',
        total: { $sum: '$amount' }
      }
    }
  ]);

  let income = 0;
  let expense = 0;
  let saving = 0;

  results.forEach(res => {
    if (res._id === 'income') income = res.total;
    else if (res._id === 'expense') expense = res.total;
    else if (res._id === 'saving') saving = res.total;
  });

  return { income, expense, saving, net: income - expense - saving };
}

/**
 * Retrieves the bot's own normalized phone number.
 * @returns {string|null} The bot's phone number, or null if offline.
 */
export function getBotPhone() {
  if (process.env.NODE_ENV === 'test') return '6283125996150';
  const creds = sock?.authState?.creds;
  if (!creds || !creds.me || !creds.me.id) return null;
  return getCleanJid(creds.me.id).split('@')[0];
}

/**
 * Sets the WhatsApp socket for testing.
 * @param {object|null} s - The mocked/stubbed socket.
 */
export function setSockForTesting(s) {
  sock = s;
}

/**
 * Safely removes invalid or logged-out WhatsApp session files from disk.
 * Allows Baileys to start fresh and generate a new QR code upon renewal.
 */
export function purgeWaSessionDirectory() {
  try {
    if (sock) {
      try {
        sock.ev?.removeAllListeners();
        sock.end?.(undefined);
      } catch (err) {
        console.warn('[WA BOT] Error cleaning socket during session purge:', err.message);
      }
      sock = null;
    }

    if (fs.existsSync(SESSION_DIR)) {
      fs.rmSync(SESSION_DIR, { recursive: true, force: true });
      console.log(`[WA BOT] Successfully purged invalid session directory at: ${SESSION_DIR}`);
    }
    fs.mkdirSync(SESSION_DIR, { recursive: true });
  } catch (err) {
    console.error(`[WA BOT] Failed to purge session directory: ${err.message}`);
  }
}

/**
 * Handles disconnection events for WhatsApp socket.
 * - Detects 401 Unauthorized / logged-out sessions, clears stale credentials, and triggers immediate QR renewal.
 * - Detects 515 Stream Errored / restartRequired, which occurs right after QR login, and triggers immediate socket restart.
 * - For general network hiccups, reconnects with a short retry delay (3 seconds).
 * 
 * @param {object} lastDisconnect - The disconnection error payload from Baileys.
 */
export function handleWaDisconnection(lastDisconnect) {
  const statusCode = lastDisconnect?.error?.output?.statusCode;
  const loggedOutCode = DisconnectReason?.loggedOut ?? 401;
  const restartRequiredCode = DisconnectReason?.restartRequired ?? 515;

  const isLoggedOut = statusCode === loggedOutCode || statusCode === 401;
  const isRestartRequired = statusCode === restartRequiredCode || statusCode === 515;

  if (reconnectTimeout) {
    clearTimeout(reconnectTimeout);
    reconnectTimeout = null;
  }

  if (isLoggedOut) {
    console.warn('[WA BOT] WhatsApp session logged out / expired (HTTP 401). Purging stale session and requesting QR renewal...');
    purgeWaSessionDirectory();

    reconnectTimeout = setTimeout(() => {
      console.log('[WA BOT] Initiating fresh WhatsApp Bot session for new QR Code generation...');
      initWhatsappBot();
    }, 1000);
  } else if (isRestartRequired) {
    console.log('[WA BOT] WhatsApp stream restart required (code 515). Reconnecting immediately with saved credentials...');
    reconnectTimeout = setTimeout(() => {
      initWhatsappBot();
    }, 1000);
  } else {
    console.log(`[WA BOT] WhatsApp connection closed temporarily (code ${statusCode || 'unknown'}). Attempting reconnection...`);
    reconnectTimeout = setTimeout(() => {
      console.log('[WA BOT] Reconnecting WhatsApp Bot...');
      initWhatsappBot();
    }, 3000);
  }
}
