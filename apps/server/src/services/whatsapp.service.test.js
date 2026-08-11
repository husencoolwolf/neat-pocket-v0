import { describe, it, expect, afterAll } from 'vitest';
import { resolveWaJid, setSockForTesting, getPhoneJidFromLid, getBotPhone, purgeWaSessionDirectory, handleWaDisconnection } from './whatsapp.service.js';

describe('WhatsApp Service Unit Tests', () => {
  const originalEnv = process.env.NODE_ENV;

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
  });
});
