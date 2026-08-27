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
  formatUserCategoryTreeForPrompt,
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
    it('should parse valid json receipt with default category and null subcategory', () => {
      const validText = '{"merchant": "KFC", "amount": 120000, "confidence": 0.9}';
      const parsed = parseAndValidateReceiptResponse(validText);
      expect(parsed.merchant).toBe('KFC');
      expect(parsed.amount).toBe(120000);
      expect(parsed.type).toBe('expense');
      expect(parsed.category).toBe('Food & Beverage');
      expect(parsed.subcategory).toBeNull();
      expect(parsed.payment_method).toBe('cash');
    });

    it('should parse category, subcategory, and payment_method cleanly when provided in response', () => {
      const jsonText = JSON.stringify({
        merchant: 'Alfamart',
        amount: 35000,
        type: 'expense',
        category: 'Shopping & Personal',
        subcategory: 'Household Supplies',
        payment_method: 'qris',
        confidence: 0.9
      });
      const parsed = parseAndValidateReceiptResponse(jsonText);
      expect(parsed.merchant).toBe('Alfamart');
      expect(parsed.category).toBe('Shopping & Personal');
      expect(parsed.subcategory).toBe('Household Supplies');
      expect(parsed.payment_method).toBe('qris');
    });

    it('should classify salary and income transfer slips as type income and fallback category to Salary & Wages', () => {
      const salaryText = '{"merchant": "PINETOP TECHNOLOGI", "amount": 9600000, "category": "Gaji", "confidence": 0.95}';
      const parsed = parseAndValidateReceiptResponse(salaryText);
      expect(parsed.merchant).toBe('PINETOP TECHNOLOGI');
      expect(parsed.amount).toBe(9600000);
      expect(parsed.type).toBe('income');
      expect(parsed.category).toBe('Gaji');

      const incomeText = '{"merchant": "BCA Transfer Masuk", "amount": 500000, "type": "income", "confidence": 0.9}';
      const parsedIncome = parseAndValidateReceiptResponse(incomeText);
      expect(parsedIncome.type).toBe('income');
      expect(parsedIncome.category).toBe('Salary & Wages');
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

  describe('formatUserCategoryTreeForPrompt', () => {
    it('should return empty string for null, empty or non-array inputs', () => {
      expect(formatUserCategoryTreeForPrompt(null)).toBe('');
      expect(formatUserCategoryTreeForPrompt([])).toBe('');
      expect(formatUserCategoryTreeForPrompt(undefined)).toBe('');
    });

    it('should format categories and subcategories into structured string', () => {
      const tree = [
        {
          name: 'Food & Beverage',
          type: 'expense',
          subcategories: [{ name: 'Daily Meals' }, { name: 'Groceries' }]
        },
        {
          name: 'Salary & Wages',
          type: 'income',
          subcategories: []
        }
      ];
      const result = formatUserCategoryTreeForPrompt(tree);
      expect(result).toContain('AVAILABLE CATEGORIES & SUBCATEGORIES:');
      expect(result).toContain('- Food & Beverage (expense): Daily Meals, Groceries');
      expect(result).toContain('- Salary & Wages (income): No subcategories');
    });
  });

  describe('generatePromptForReceiptParsing', () => {
    it('should return default generic prompt when no category tree is passed', () => {
      const prompt = generatePromptForReceiptParsing();
      expect(prompt).toContain('JSON');
      expect(prompt).toContain('merchant');
      expect(prompt).toContain('amount');
      expect(prompt).not.toContain('AVAILABLE CATEGORIES & SUBCATEGORIES:');
    });

    it('should include formatted category tree and exact matching instructions when category tree is passed', () => {
      const tree = [
        {
          name: 'Transportation',
          type: 'expense',
          subcategories: [{ name: 'Fuel & Gas' }]
        }
      ];
      const prompt = generatePromptForReceiptParsing(tree);
      expect(prompt).toContain('AVAILABLE CATEGORIES & SUBCATEGORIES:');
      expect(prompt).toContain('- Transportation (expense): Fuel & Gas');
      expect(prompt).toContain('Exact Category Name matching one from the list above');
      expect(prompt).toContain('Exact Subcategory Name matching one from the list above under that category');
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
    it('should return structured mock data object with category and subcategory', () => {
      const mockData = getReceiptParsingMockData();
      expect(mockData).toHaveProperty('merchant');
      expect(mockData).toHaveProperty('amount');
      expect(mockData).toHaveProperty('date');
      expect(mockData).toHaveProperty('type');
      expect(mockData.category).toBe('Shopping & Personal');
      expect(mockData.subcategory).toBe('Household Supplies');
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
      model: 'gemini-3.7-flash',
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
