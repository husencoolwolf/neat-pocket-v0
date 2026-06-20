import { describe, it, expect, vi, beforeEach } from 'vitest';

// Use vi.hoisted to declare mocks that must be available before modules are imported.
const { mockGenerateContent } = vi.hoisted(() => {
  const mockGen = vi.fn();
  return { mockGenerateContent: mockGen };
});

vi.mock('@google/genai', () => {
  return {
    GoogleGenAI: vi.fn().mockImplementation(() => {
      return {
        models: {
          generateContent: mockGenerateContent,
        },
      };
    }),
  };
});

// Import the service and helper functions
import {
  parseReceiptImage,
  cleanReceiptParsingResponseText,
  parseAndValidateReceiptResponse,
  generatePromptForReceiptParsing,
  isReceiptParsingMockMode,
  getReceiptParsingMockData
} from './gemini.service.js';

describe('Gemini Receipt Parser - Helper Utilities', () => {
  describe('cleanReceiptParsingResponseText', () => {
    it('should strip markdown json wrappers and clean whitespaces', () => {
      const wrapped = ' ```json\n{\n  "merchant": "Indomaret"\n}\n``` ';
      const cleaned = cleanReceiptParsingResponseText(wrapped);
      expect(cleaned).toBe('{\n  "merchant": "Indomaret"\n}');
    });

    it('should strip markdown generic codeblocks', () => {
      const wrapped = '```\n{"amount": 15000}```';
      const cleaned = cleanReceiptParsingResponseText(wrapped);
      expect(cleaned).toBe('{"amount": 15000}');
    });

    it('should return already clean text as-is', () => {
      const text = '{"merchant": "A"}';
      expect(cleanReceiptParsingResponseText(text)).toBe(text);
    });
  });

  describe('parseAndValidateReceiptResponse', () => {
    it('should parse valid json receipt', () => {
      const validText = '{"merchant": "KFC", "amount": 120000, "confidence": 0.9}';
      const parsed = parseAndValidateReceiptResponse(validText);
      expect(parsed.merchant).toBe('KFC');
      expect(parsed.amount).toBe(120000);
    });

    it('should throw custom error if image is not a receipt ("bukan struk")', () => {
      const errorText = '{"error": "bukan struk"}';
      expect(() => parseAndValidateReceiptResponse(errorText)).toThrow(
        'Gambar terdeteksi bukan struk/bukti transfer valid'
      );
    });

    it('should throw error for invalid JSON format', () => {
      const invalidText = 'not json';
      expect(() => parseAndValidateReceiptResponse(invalidText)).toThrow();
    });
  });

  describe('generatePromptForReceiptParsing', () => {
    it('should return a descriptive non-empty prompt string', () => {
      const prompt = generatePromptForReceiptParsing();
      expect(prompt).toContain('JSON');
      expect(prompt).toContain('merchant');
      expect(prompt).toContain('amount');
    });
  });

  describe('isReceiptParsingMockMode', () => {
    const originalEnv = process.env;

    beforeEach(() => {
      vi.resetModules();
      process.env = { ...originalEnv };
    });

    it('should return true if NODE_ENV is test', () => {
      process.env.NODE_ENV = 'test';
      expect(isReceiptParsingMockMode(null)).toBe(true);
    });

    it('should return true if client is null', () => {
      process.env.NODE_ENV = 'production';
      expect(isReceiptParsingMockMode(null)).toBe(true);
    });

    it('should return false if NODE_ENV is production and client is provided', () => {
      process.env.NODE_ENV = 'production';
      expect(isReceiptParsingMockMode({})).toBe(false);
    });
  });

  describe('getReceiptParsingMockData', () => {
    it('should return structured mock data object', () => {
      const mockData = getReceiptParsingMockData();
      expect(mockData).toHaveProperty('merchant');
      expect(mockData).toHaveProperty('amount');
      expect(mockData).toHaveProperty('date');
      expect(mockData).toHaveProperty('category');
      expect(mockData).toHaveProperty('items');
      expect(mockData).toHaveProperty('confidence');
    });
  });
});

describe('Gemini Receipt Parser - Main Orchestrator', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...originalEnv };
  });

  it('should return mock object when in test mode', async () => {
    process.env.NODE_ENV = 'test';
    const dummyBuffer = Buffer.from('image');
    const result = await parseReceiptImage(dummyBuffer, 'image/png');
    
    expect(result.merchant).toBe('Alfamart Mock');
    expect(result.confidence).toBe(0.95);
  });

  it('should call Gemini API when not in mock mode and return parsed object', async () => {
    // Force non-mock mode in test by temporarily overriding process.env.NODE_ENV
    process.env.NODE_ENV = 'development';
    process.env.GEMINI_API_KEY = 'valid-key';

    const mockResponseText = '```json\n{"merchant": "Warung Padang", "amount": 25000, "confidence": 0.8}\n```';
    mockGenerateContent.mockResolvedValue({
      text: mockResponseText,
    });

    const dummyBuffer = Buffer.from('image-content');
    const result = await parseReceiptImage(dummyBuffer, 'image/jpeg');

    expect(result.merchant).toBe('Warung Padang');
    expect(result.amount).toBe(25000);
    expect(result.confidence).toBe(0.8);

    expect(mockGenerateContent).toHaveBeenCalledWith({
      model: 'gemini-2.5-flash',
      contents: [
        {
          inlineData: {
            data: dummyBuffer.toString('base64'),
            mimeType: 'image/jpeg',
          },
        },
        { text: expect.stringContaining('JSON') },
      ],
    });
  });

  it('should handle API errors by logging and throwing a clean user-facing error message', async () => {
    process.env.NODE_ENV = 'development';
    process.env.GEMINI_API_KEY = 'valid-key';

    mockGenerateContent.mockRejectedValue(new Error('Quota exceeded'));

    const dummyBuffer = Buffer.from('image-content');
    await expect(parseReceiptImage(dummyBuffer, 'image/png')).rejects.toThrow(
      'Gagal membaca struk dengan AI: Quota exceeded'
    );
  });
});
