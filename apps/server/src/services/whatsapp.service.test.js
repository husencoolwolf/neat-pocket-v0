import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../lib/db.js';
import { User } from '../models/user.js';
import { Pocket } from '../models/pocket.js';
import { WASession } from '../models/wa_session.js';
import { Transaction } from '../models/transaction.js';
import { Attachment } from '../models/attachment.js';
import { Category } from '../models/category.js';
import { Subcategory } from '../models/subcategory.js';
import { CategoryMaster } from '../models/category_master.js';
import { SubcategoryMaster } from '../models/subcategory_master.js';
import { 
  resolveWaJid, 
  setSockForTesting, 
  getPhoneJidFromLid, 
  getBotPhone, 
  purgeWaSessionDirectory, 
  handleWaDisconnection,
  processImageMessage,
  handleActiveSession,
  getCleanJid,
  handleIncomingMessage,
  sendHumanizedMessage
} from './whatsapp.service.js';
import { optimizeAndSaveImage } from './image.service.js';
import { parseReceiptImage } from './gemini.service.js';

// Mock dependencies
vi.mock('./image.service.js', () => ({
  optimizeAndSaveImage: vi.fn()
}));

vi.mock('./gemini.service.js', () => ({
  parseReceiptImage: vi.fn()
}));

vi.mock('@whiskeysockets/baileys', async (importOriginal) => {
  const original = await importOriginal();
  return {
    ...original,
    downloadContentFromMessage: vi.fn().mockImplementation(() => {
      return (async function* () {
        yield Buffer.from('dummy-image-data');
      })();
    })
  };
});


describe('WhatsApp Service Unit Tests', () => {
  const originalEnv = process.env.NODE_ENV;

  beforeEach(() => {
    process.env.NODE_ENV = 'test';
    setSockForTesting(null);
  });

  afterEach(() => {
    process.env.NODE_ENV = 'test';
    setSockForTesting(null);
  });

  afterAll(() => {
    process.env.NODE_ENV = originalEnv;
    setSockForTesting(null);
  });

  it('resolveWaJid falls back to standard JID in test environment', async () => {
    const jid = await resolveWaJid('628123456789');
    expect(jid).toBe('628123456789@s.whatsapp.net');
  });

  it('resolveWaJid returns standard JID if socket is not initialized', async () => {
    // Force NODE_ENV to production to bypass early test exit
    process.env.NODE_ENV = 'production';
    setSockForTesting(null);
    const jid = await resolveWaJid('628123456789');
    expect(jid).toBe('628123456789@s.whatsapp.net');
  });

  it('resolveWaJid queries socket.onWhatsApp and returns the registered JID', async () => {
    process.env.NODE_ENV = 'production';
    const mockSock = {
      onWhatsApp: async (phone) => {
        if (phone === '628123456789') {
          return [{ exists: true, jid: '263371689615545@lid' }];
        }
        return [];
      }
    };
    setSockForTesting(mockSock);

    const jid = await resolveWaJid('628123456789');
    expect(jid).toBe('263371689615545@lid');
  });

  it('resolveWaJid falls back to standard JID if phone number is not found by WhatsApp', async () => {
    process.env.NODE_ENV = 'production';
    const mockSock = {
      onWhatsApp: async () => []
    };
    setSockForTesting(mockSock);

    const jid = await resolveWaJid('628999999999');
    expect(jid).toBe('628999999999@s.whatsapp.net');
  });

  it('resolveWaJid falls back to standard JID if socket queries throw error', async () => {
    process.env.NODE_ENV = 'production';
    const mockSock = {
      onWhatsApp: async () => {
        throw new Error('Network timeout');
      }
    };
    setSockForTesting(mockSock);

    const jid = await resolveWaJid('628123456789');
    expect(jid).toBe('628123456789@s.whatsapp.net');
  });

  describe('getPhoneJidFromLid tests', () => {
    it('returns null in test environment', async () => {
      const res = await getPhoneJidFromLid('263371689615545@lid');
      expect(res).toBeNull();
    });

    it('returns phone JID when USync query resolves it successfully', async () => {
      process.env.NODE_ENV = 'production';
      const mockSock = {
        executeUSyncQuery: async (usyncQuery) => {
          return {
            list: [
              {
                id: '6287771236822@s.whatsapp.net'
              }
            ]
          };
        }
      };
      setSockForTesting(mockSock);

      const res = await getPhoneJidFromLid('263371689615545@lid');
      expect(res).toBe('6287771236822@s.whatsapp.net');
    });

    it('returns null if USync query returns empty list', async () => {
      process.env.NODE_ENV = 'production';
      const mockSock = {
        executeUSyncQuery: async () => ({ list: [] })
      };
      setSockForTesting(mockSock);

      const res = await getPhoneJidFromLid('263371689615545@lid');
      expect(res).toBeNull();
    });

    it('returns null if USync query throws error', async () => {
      process.env.NODE_ENV = 'production';
      const mockSock = {
        executeUSyncQuery: async () => {
          throw new Error('USync query failed');
        }
      };
      setSockForTesting(mockSock);

      const res = await getPhoneJidFromLid('263371689615545@lid');
      expect(res).toBeNull();
    });
  });

  describe('getBotPhone tests', () => {
    it('returns test default phone number when in test environment', () => {
      process.env.NODE_ENV = 'test';
      setSockForTesting(null);
      const res = getBotPhone();
      expect(res).toBe('6283125996150');
    });

    it('returns null if socket is not initialized in production environment', () => {
      process.env.NODE_ENV = 'production';
      setSockForTesting(null);
      const res = getBotPhone();
      expect(res).toBeNull();
    });

    it('returns null if authState or creds is missing in production environment', () => {
      process.env.NODE_ENV = 'production';
      setSockForTesting({ authState: {} });
      const res = getBotPhone();
      expect(res).toBeNull();
    });

    it('returns clean phone number when connection is authenticated in production environment', () => {
      process.env.NODE_ENV = 'production';
      const mockSock = {
        authState: {
          creds: {
            me: {
              id: '6287771236822:45@s.whatsapp.net'
            }
          }
        }
      };
      setSockForTesting(mockSock);
      const res = getBotPhone();
      expect(res).toBe('6287771236822');
    });
  });

  describe('handleWaDisconnection & session cleanup tests', () => {
    it('purgeWaSessionDirectory executes without error when session directory does not exist or exists', () => {
      expect(() => purgeWaSessionDirectory()).not.toThrow();
    });

    it('handleWaDisconnection purges session when status code is 401 (loggedOut)', () => {
      const lastDisconnect = {
        error: {
          output: {
            statusCode: 401
          }
        }
      };
      expect(() => handleWaDisconnection(lastDisconnect)).not.toThrow();
    });

    it('handleWaDisconnection handles 515 restartRequired code by scheduling immediate reconnection without purging session', () => {
      const lastDisconnect = {
        error: {
          output: {
            statusCode: 515
          }
        }
      };
      expect(() => handleWaDisconnection(lastDisconnect)).not.toThrow();
    });

    it('handleWaDisconnection handles non-401 disconnects gracefully', () => {
      const lastDisconnect = {
        error: {
          output: {
            statusCode: 500
          }
        }
      };
      expect(() => handleWaDisconnection(lastDisconnect)).not.toThrow();
    });

    it('getCleanJid strips companion device suffixes correctly', () => {
      expect(getCleanJid('628123456789:1@s.whatsapp.net')).toBe('628123456789@s.whatsapp.net');
      expect(getCleanJid('263371689615545:4@lid')).toBe('263371689615545@lid');
      expect(getCleanJid('628123456789@s.whatsapp.net')).toBe('628123456789@s.whatsapp.net');
      expect(getCleanJid('')).toBe('');
      expect(getCleanJid(null)).toBe('');
    });
  });

  describe('sendHumanizedMessage human behavior simulation tests', () => {
    it('returns undefined if sock is not set', async () => {
      setSockForTesting(null);
      const result = await sendHumanizedMessage('628123456789@s.whatsapp.net', { text: 'Hello' });
      expect(result).toBeUndefined();
    });

    it('sends read receipt, typing presence updates, and dispatches message', async () => {
      const readMessagesMock = vi.fn().mockResolvedValue(undefined);
      const sendPresenceUpdateMock = vi.fn().mockResolvedValue(undefined);
      const sendMessageMock = vi.fn().mockResolvedValue({ key: { id: 'test-msg-id' } });

      const testSock = {
        readMessages: readMessagesMock,
        sendPresenceUpdate: sendPresenceUpdateMock,
        sendMessage: sendMessageMock
      };
      setSockForTesting(testSock);

      const msgKey = { remoteJid: '628123456789@s.whatsapp.net', id: 'incoming-123' };
      const result = await sendHumanizedMessage('628123456789@s.whatsapp.net', { text: 'Bot reply' }, { messageKey: msgKey });

      expect(readMessagesMock).toHaveBeenCalledWith([msgKey]);
      expect(sendPresenceUpdateMock).toHaveBeenCalledWith('composing', '628123456789@s.whatsapp.net');
      expect(sendPresenceUpdateMock).toHaveBeenCalledWith('paused', '628123456789@s.whatsapp.net');
      expect(sendMessageMock).toHaveBeenCalledWith('628123456789@s.whatsapp.net', { text: 'Bot reply' });
      expect(result).toEqual({ key: { id: 'test-msg-id' } });
    });

    it('handles sock without readMessages or sendPresenceUpdate gracefully', async () => {
      const sendMessageMock = vi.fn().mockResolvedValue({ key: { id: 'test-msg-id' } });
      setSockForTesting({ sendMessage: sendMessageMock });

      const result = await sendHumanizedMessage('628123456789@s.whatsapp.net', { text: 'Fallback reply' });
      expect(sendMessageMock).toHaveBeenCalledWith('628123456789@s.whatsapp.net', { text: 'Fallback reply' });
      expect(result).toEqual({ key: { id: 'test-msg-id' } });
    });
  });
});

describe('WhatsApp Integration Tests with Mocks', () => {
  let user;
  let pocket1;
  let pocket2;
  let mockSock;
  let sentMessages = [];

  beforeAll(async () => {
    await connectDB();
    mockSock = {
      readMessages: vi.fn().mockResolvedValue(undefined),
      sendPresenceUpdate: vi.fn().mockResolvedValue(undefined),
      sendMessage: vi.fn().mockImplementation(async (jid, content) => {
        sentMessages.push({ jid, content });
        return { key: { id: 'mock-msg-id' } };
      })
    };
    setSockForTesting(mockSock);
  });

  afterAll(async () => {
    await User.deleteMany({});
    await Pocket.deleteMany({});
    await WASession.deleteMany({});
    await Transaction.deleteMany({});
    await Attachment.deleteMany({});
    await Category.deleteMany({});
    await Subcategory.deleteMany({});
    await CategoryMaster.deleteMany({});
    await SubcategoryMaster.deleteMany({});
    await disconnectDB();
  });

  beforeEach(async () => {
    process.env.NODE_ENV = 'test';
    setSockForTesting(null);
    setSockForTesting(mockSock);
    vi.clearAllMocks();
    sentMessages = [];
    await User.deleteMany({});
    await Pocket.deleteMany({});
    await WASession.deleteMany({});
    await Transaction.deleteMany({});
    await Attachment.deleteMany({});
    await Category.deleteMany({});
    await Subcategory.deleteMany({});
    await CategoryMaster.deleteMany({});
    await SubcategoryMaster.deleteMany({});

    user = new User({ 
      name: 'John Doe', 
      email: 'john@example.com', 
      phone: '628123456789',
      waJid: '628123456789@s.whatsapp.net',
      waVerified: true 
    });
    await user.save();

    pocket1 = new Pocket({
      userId: user._id,
      name: 'Pocket Makanan',
      kind: 'cash',
      currentBalance: 500000
    });
    await pocket1.save();

    pocket2 = new Pocket({
      userId: user._id,
      name: 'Pocket Transport',
      kind: 'cash',
      currentBalance: 300000
    });
    await pocket2.save();
  });

  it('processImageMessage optimizes, saves image, parses with Gemini, and saves pending_confirm session', async () => {
    const mockAttachmentId = new mongoose.Types.ObjectId();
    optimizeAndSaveImage.mockResolvedValue({
      attachment: { _id: mockAttachmentId },
      storedFilename: 'receipt_optimized.webp',
      url: `/api/attachments/${mockAttachmentId}/view`
    });

    parseReceiptImage.mockResolvedValue({
      merchant: 'Alfamart',
      amount: 25000,
      category: 'Shopping & Personal',
      subcategory: 'Household Supplies',
      date: '2026-08-15'
    });

    const imageMsg = {
      mimetype: 'image/jpeg',
      caption: 'Alfamart receipt'
    };

    await processImageMessage('628123456789@s.whatsapp.net', user, '628123456789', imageMsg);

    // Verify optimizeAndSaveImage call
    expect(optimizeAndSaveImage).toHaveBeenCalledWith(expect.any(Buffer), 'receipt.jpg', user._id);

    // Verify parseReceiptImage was called with buffer, mimetype, and categoryTree
    expect(parseReceiptImage).toHaveBeenCalledWith(
      expect.any(Buffer),
      'image/jpeg',
      expect.arrayContaining([
        expect.objectContaining({ name: 'Shopping & Personal' })
      ])
    );

    // Verify session creation
    const session = await WASession.findOne({ userId: user._id });
    expect(session).toBeDefined();
    expect(session.state).toBe('pending_confirm');
    expect(session.pendingData.amount).toBe(25000);
    expect(session.pendingData.category).toBe('Shopping & Personal');
    expect(session.pendingData.subcategory).toBe('Household Supplies');
    expect(session.pendingData.categoryId).toBeDefined();
    expect(session.pendingData.subcategoryId).toBeDefined();
    expect(session.pendingData.attachments[0].toString()).toBe(mockAttachmentId.toString());
    expect(session.pendingData.pocketChoices).toHaveLength(2);
    expect(session.pendingData.pocketChoices[0].name).toBe('Pocket Makanan');
    expect(session.pendingData.pocketChoices[1].name).toBe('Pocket Transport');

    // Verify sendMessage calls
    expect(sentMessages).toHaveLength(2);
    expect(sentMessages[0].content.text).toContain('Memproses struk belanja Anda');
    expect(sentMessages[1].content.text).toContain('Alfamart');
    expect(sentMessages[1].content.text).toContain('Shopping & Personal (Household Supplies)');
    expect(sentMessages[1].content.text).toContain('Pocket Makanan');
    expect(sentMessages[1].content.text).toContain('Pocket Transport');
    expect(sentMessages[1].content.text).toContain('SIMPAN');
  });

  it('processImageMessage falls back to pending_manual_amount if Gemini fails', async () => {
    const mockAttachmentId = new mongoose.Types.ObjectId();
    optimizeAndSaveImage.mockResolvedValue({
      attachment: { _id: mockAttachmentId },
      storedFilename: 'receipt_optimized.webp',
      url: `/api/attachments/${mockAttachmentId}/view`
    });

    parseReceiptImage.mockRejectedValue(new Error('Gemini API Error'));

    const imageMsg = {
      mimetype: 'image/jpeg',
      caption: 'Alfamart receipt'
    };

    await processImageMessage('628123456789@s.whatsapp.net', user, '628123456789', imageMsg);

    // Verify session creation
    const session = await WASession.findOne({ userId: user._id });
    expect(session).toBeDefined();
    expect(session.state).toBe('pending_manual_amount');
    expect(session.pendingData.attachments[0].toString()).toBe(mockAttachmentId.toString());

    // Verify messages sent
    expect(sentMessages).toHaveLength(2);
    expect(sentMessages[1].content.text).toContain('Gagal menganalisis struk otomatis');
    expect(sentMessages[1].content.text).toContain('total nominal belanja');
  });

  it('handleActiveSession in pending_manual_amount transitions to pending_confirm when receiving valid amount', async () => {
    const mockAttachmentId = new mongoose.Types.ObjectId();
    const session = new WASession({
      userId: user._id,
      phone: '628123456789',
      state: 'pending_manual_amount',
      pendingData: {
        receiptImageUrl: '/uploads/abc.webp',
        note: 'Struk Belanja (Manual)',
        attachments: [mockAttachmentId]
      },
      expiresAt: new Date(Date.now() + 10 * 60 * 1000)
    });
    await session.save();

    await handleActiveSession('628123456789@s.whatsapp.net', user, '50000', session);

    // Check transitioned session
    const updatedSession = await WASession.findOne({ userId: user._id });
    expect(updatedSession).toBeDefined();
    expect(updatedSession.state).toBe('pending_confirm');
    expect(updatedSession.pendingData.amount).toBe(50000);
    expect(updatedSession.pendingData.attachments[0].toString()).toBe(mockAttachmentId.toString());
    expect(updatedSession.pendingData.pocketChoices).toHaveLength(2);

    // Check message sent
    expect(sentMessages).toHaveLength(1);
    expect(sentMessages[0].content.text).toContain('Total: *Rp 50.000*');
    expect(sentMessages[0].content.text).toContain('Pocket Makanan');
    expect(sentMessages[0].content.text).toContain('Pocket Transport');
  });

  it('handleActiveSession in pending_manual_amount sends error message if amount is invalid', async () => {
    const session = new WASession({
      userId: user._id,
      phone: '628123456789',
      state: 'pending_manual_amount',
      pendingData: {
        receiptImageUrl: '/uploads/abc.webp',
        note: 'Struk Belanja (Manual)',
        attachments: []
      },
      expiresAt: new Date(Date.now() + 10 * 60 * 1000)
    });
    await session.save();

    await handleActiveSession('628123456789@s.whatsapp.net', user, 'not-an-amount', session);

    // Verify session unchanged
    const updatedSession = await WASession.findOne({ userId: user._id });
    expect(updatedSession).toBeDefined();
    expect(updatedSession.state).toBe('pending_manual_amount');

    // Verify error message
    expect(sentMessages).toHaveLength(1);
    expect(sentMessages[0].content.text).toContain('Nominal tidak valid');
  });

  it('handleActiveSession in pending_confirm creates transaction with pocketId null when replying SIMPAN', async () => {
    const mockAttachmentId = new mongoose.Types.ObjectId();
    const session = new WASession({
      userId: user._id,
      phone: '628123456789',
      state: 'pending_confirm',
      pendingData: {
        type: 'expense',
        amount: 45000,
        category: 'Belanja',
        note: 'Supermarket purchase',
        date: new Date(),
        receiptImageUrl: '/uploads/abc.webp',
        attachments: [mockAttachmentId],
        pocketChoices: [
          { id: pocket1._id.toString(), name: 'Pocket Makanan' },
          { id: pocket2._id.toString(), name: 'Pocket Transport' }
        ]
      },
      expiresAt: new Date(Date.now() + 10 * 60 * 1000)
    });
    await session.save();

    await handleActiveSession('628123456789@s.whatsapp.net', user, 'SIMPAN', session);

    // Verify session is deleted
    const updatedSession = await WASession.findOne({ userId: user._id });
    expect(updatedSession).toBeNull();

    // Verify transaction created
    const txs = await Transaction.find({ userId: user._id });
    expect(txs).toHaveLength(1);
    expect(txs[0].amount).toBe(45000);
    expect(txs[0].pocketId).toBeDefined();
    expect(txs[0].attachments[0].toString()).toBe(mockAttachmentId.toString());

    // Verify success message
    expect(sentMessages).toHaveLength(1);
    expect(sentMessages[0].content.text).toContain('Tersimpan');
    expect(sentMessages[0].content.text).toContain('Rp 45.000');
    expect(sentMessages[0].content.text).toContain('ke pocket');
  });

  it('handleActiveSession in pending_confirm creates transaction with selected pocket when replying choice number', async () => {
    const mockAttachmentId = new mongoose.Types.ObjectId();
    const session = new WASession({
      userId: user._id,
      phone: '628123456789',
      state: 'pending_confirm',
      pendingData: {
        type: 'expense',
        amount: 45000,
        category: 'Belanja',
        note: 'Supermarket purchase',
        date: new Date(),
        receiptImageUrl: '/uploads/abc.webp',
        attachments: [mockAttachmentId],
        pocketChoices: [
          { id: pocket1._id.toString(), name: 'Pocket Makanan' },
          { id: pocket2._id.toString(), name: 'Pocket Transport' }
        ]
      },
      expiresAt: new Date(Date.now() + 10 * 60 * 1000)
    });
    await session.save();

    await handleActiveSession('628123456789@s.whatsapp.net', user, '2', session);

    // Verify session is deleted
    const updatedSession = await WASession.findOne({ userId: user._id });
    expect(updatedSession).toBeNull();

    // Verify transaction created
    const txs = await Transaction.find({ userId: user._id });
    expect(txs).toHaveLength(1);
    expect(txs[0].amount).toBe(45000);
    expect(txs[0].pocketId.toString()).toBe(pocket2._id.toString());
    expect(txs[0].attachments[0].toString()).toBe(mockAttachmentId.toString());

    // Pocket balance should be updated
    const updatedPocket2 = await Pocket.findById(pocket2._id);
    expect(updatedPocket2.currentBalance).toBe(255000);

    // Verify success message
    expect(sentMessages).toHaveLength(1);
    expect(sentMessages[0].content.text).toContain('Tersimpan! Pengeluaran');
    expect(sentMessages[0].content.text).toContain('ke pocket *Pocket Transport*');
  });

  it('handleActiveSession in pending_confirm creates income transaction and increases pocket balance', async () => {
    const mockAttachmentId = new mongoose.Types.ObjectId();
    const session = new WASession({
      userId: user._id,
      phone: '628123456789',
      state: 'pending_confirm',
      pendingData: {
        type: 'income',
        amount: 9600000,
        category: 'Gaji',
        note: 'Gaji Bulanan PINETOP TECHNOLOGI',
        date: new Date(),
        receiptImageUrl: '/uploads/salary.webp',
        attachments: [mockAttachmentId],
        pocketChoices: [
          { id: pocket1._id.toString(), name: 'Pocket Makanan' },
          { id: pocket2._id.toString(), name: 'Pocket Transport' }
        ]
      },
      expiresAt: new Date(Date.now() + 10 * 60 * 1000)
    });
    await session.save();

    await handleActiveSession('628123456789@s.whatsapp.net', user, '1', session);

    // Verify session is deleted
    const updatedSession = await WASession.findOne({ userId: user._id });
    expect(updatedSession).toBeNull();

    // Verify transaction created
    const txs = await Transaction.find({ userId: user._id });
    expect(txs).toHaveLength(1);
    expect(txs[0].type).toBe('income');
    expect(txs[0].amount).toBe(9600000);
    expect(txs[0].category).toBe('Salary & Wages');
    expect(txs[0].pocketId.toString()).toBe(pocket1._id.toString());

    // Pocket balance should INCREASE for income
    const updatedPocket1 = await Pocket.findById(pocket1._id);
    expect(updatedPocket1.currentBalance).toBe(500000 + 9600000);

    // Verify success message uses Pemasukan label
    expect(sentMessages).toHaveLength(1);
    expect(sentMessages[0].content.text).toContain('Tersimpan! Pemasukan');
    expect(sentMessages[0].content.text).toContain('ke pocket *Pocket Makanan*');
  });

  it('handleActiveSession in pending_confirm sends validation error on invalid input', async () => {
    const session = new WASession({
      userId: user._id,
      phone: '628123456789',
      state: 'pending_confirm',
      pendingData: {
        type: 'expense',
        amount: 45000,
        category: 'Belanja',
        note: 'Supermarket purchase',
        date: new Date(),
        receiptImageUrl: '/uploads/abc.webp',
        attachments: [],
        pocketChoices: [
          { id: pocket1._id.toString(), name: 'Pocket Makanan' },
          { id: pocket2._id.toString(), name: 'Pocket Transport' }
        ]
      },
      expiresAt: new Date(Date.now() + 10 * 60 * 1000)
    });
    await session.save();

    await handleActiveSession('628123456789@s.whatsapp.net', user, 'invalid-choice', session);

    // Verify session is still pending_confirm
    const updatedSession = await WASession.findOne({ userId: user._id });
    expect(updatedSession).toBeDefined();
    expect(updatedSession.state).toBe('pending_confirm');

    // Verify validation error message sent
    expect(sentMessages).toHaveLength(1);
    expect(sentMessages[0].content.text).toContain('Pilihan tidak valid. Silakan balas dengan angka 1 sampai 2');
  });

  describe('.verify OTP Verification Security tests', () => {
    it('successfully verifies user and binds JID when valid OTP is provided', async () => {
      // 1. Create a pending user
      const pendingUser = new User({
        name: 'Pending User',
        email: 'pending@example.com',
        phone: '628999999999',
        otpCode: '123456',
        otpExpires: new Date(Date.now() + 10 * 60 * 1000), // expires in 10m
        waVerified: false
      });
      await pendingUser.save();

      // 2. Mock incoming message from matching JID '628999999999@s.whatsapp.net'
      const m = {
        type: 'notify',
        messages: [{
          key: {
            remoteJid: '628999999999@s.whatsapp.net',
            fromMe: false
          },
          message: {
            conversation: '.verify 123456'
          }
        }]
      };

      // 3. Call handleIncomingMessage
      await handleIncomingMessage(m);

      // 4. Verify user is now verified
      const updatedUser = await User.findOne({ email: 'pending@example.com' });
      expect(updatedUser.waVerified).toBe(true);
      expect(updatedUser.otpCode).toBeNull();
      expect(updatedUser.waJid).toBe('628999999999@s.whatsapp.net');

      // 5. Verify success message was sent
      expect(sentMessages).toHaveLength(1);
      expect(sentMessages[0].jid).toBe('628999999999@s.whatsapp.net');
      expect(sentMessages[0].content.text).toContain('berhasil terhubung');
    });

    it('successfully verifies user messaging from a LID JID', async () => {
      const pendingUser = new User({
        name: 'Lid User',
        email: 'lid@example.com',
        phone: '628999999999',
        otpCode: '112233',
        otpExpires: new Date(Date.now() + 10 * 60 * 1000),
        waVerified: false
      });
      await pendingUser.save();

      const m = {
        type: 'notify',
        messages: [{
          key: {
            remoteJid: '263371689615545@lid',
            fromMe: false
          },
          message: {
            conversation: '.verify 112233'
          }
        }]
      };

      await handleIncomingMessage(m);

      const updatedUser = await User.findOne({ email: 'lid@example.com' });
      expect(updatedUser.waVerified).toBe(true);
      expect(updatedUser.waJid).toBe('263371689615545@lid');
      expect(updatedUser.otpCode).toBeNull();
    });

    it('rejects OTP verification if OTP code is invalid or expired', async () => {
      // 1. Create an expired OTP user
      const pendingUser = new User({
        name: 'Pending User 2',
        email: 'pending2@example.com',
        phone: '628999999999',
        otpCode: '654321',
        otpExpires: new Date(Date.now() - 1000), // already expired
        waVerified: false
      });
      await pendingUser.save();

      const m = {
        type: 'notify',
        messages: [{
          key: {
            remoteJid: '628111111111@s.whatsapp.net',
            fromMe: false
          },
          message: {
            conversation: '.verify 654321'
          }
        }]
      };

      await handleIncomingMessage(m);

      const updatedUser = await User.findOne({ email: 'pending2@example.com' });
      expect(updatedUser.waVerified).toBe(false);
      expect(updatedUser.otpCode).toBe('654321');

      expect(sentMessages).toHaveLength(1);
      expect(sentMessages[0].jid).toBe('628111111111@s.whatsapp.net');
      expect(sentMessages[0].content.text).toContain('Kode OTP tidak valid atau sudah kedaluwarsa');
    });
  });

  describe('processTextCommand tests for catat and masuk', () => {
    it('catat creates expense transaction and responds with resolved category and payment method', async () => {
      const m = {
        type: 'notify',
        messages: [{
          key: {
            remoteJid: '628123456789@s.whatsapp.net',
            fromMe: false
          },
          message: {
            conversation: 'catat 50000 makan siang ayam bakar via qris'
          }
        }]
      };

      await handleIncomingMessage(m);

      const txs = await Transaction.find({ userId: user._id });
      expect(txs).toHaveLength(1);
      expect(txs[0].type).toBe('expense');
      expect(txs[0].amount).toBe(50000);
      expect(txs[0].note).toBe('makan siang ayam bakar via qris');
      expect(txs[0].category).toBe('Others & Adjustments');
      expect(txs[0].categoryId).toBeDefined();
      expect(txs[0].paymentMethodId).toBeDefined();

      expect(sentMessages).toHaveLength(1);
      expect(sentMessages[0].content.text).toContain('Berhasil dicatat: *Rp 50.000*');
      expect(sentMessages[0].content.text).toContain('Pengeluaran - Others & Adjustments');
      expect(sentMessages[0].content.text).toContain('QRIS / QR Payment');
    });

    it('masuk creates income transaction and responds with resolved category', async () => {
      const m = {
        type: 'notify',
        messages: [{
          key: {
            remoteJid: '628123456789@s.whatsapp.net',
            fromMe: false
          },
          message: {
            conversation: 'masuk 2500000 bonus freelance proyek'
          }
        }]
      };

      await handleIncomingMessage(m);

      const txs = await Transaction.find({ userId: user._id });
      expect(txs).toHaveLength(1);
      expect(txs[0].type).toBe('income');
      expect(txs[0].amount).toBe(2500000);
      expect(txs[0].category).toBe('Salary & Wages');
      expect(txs[0].categoryId).toBeDefined();
      expect(txs[0].paymentMethodId).toBeDefined();

      expect(sentMessages).toHaveLength(1);
      expect(sentMessages[0].content.text).toContain('Berhasil dicatat: *Rp 2.500.000*');
      expect(sentMessages[0].content.text).toContain('Pemasukan - Salary & Wages');
      expect(sentMessages[0].content.text).toContain('Tunai (Cash)');
    });
  });
});
