/**
 * @fileoverview Gemini AI Receipt Parsing Service.
 * Follows Laravel Clean Architecture & Modularity Principles.
 * Provides helper functions for prompt generation, response text cleaning,
 * and JSON validation, coordinated by a high-level orchestrator.
 */

import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
dotenv.config();

// Initialize Google Gemini API Client
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || 'test-key' });

/**
 * Checks if the service should operate in mock mode.
 * 
 * Why: In test environments or when no valid API key is present, mock mode allows
 * tests and offline development to run deterministically without network calls.
 * 
 * @param {object} [genAIInstance] - Optional instance to inspect.
 * @returns {boolean} True if running in test environment or with placeholder key.
 */
export function isReceiptParsingMockMode(genAIInstance = ai) {
  return process.env.NODE_ENV === 'test' || !process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY === 'test-key' || !genAIInstance;
}

/**
 * Returns mock receipt data for test environments.
 * 
 * @returns {{ merchant: string, amount: number, date: string, type: string, category: string, subcategory: string|null, payment_method: string, items: string[], confidence: number }} The mock receipt details.
 */
export function getReceiptParsingMockData() {
  return {
    merchant: 'Alfamart Mock',
    amount: 87500,
    date: new Date().toISOString().split('T')[0],
    type: 'expense',
    category: 'Shopping & Personal',
    subcategory: 'Household Supplies',
    payment_method: 'cash',
    items: ['Air Mineral', 'Roti'],
    confidence: 0.95
  };
}

/**
 * Formats the user's category tree into an instruction string for Gemini prompt.
 * 
 * @param {Array<object>} [userCategoryTree] - List of user categories with populated subcategories.
 * @returns {string} Formatted available categories string.
 */
export function formatUserCategoryTreeForPrompt(userCategoryTree) {
  if (!Array.isArray(userCategoryTree) || userCategoryTree.length === 0) {
    return '';
  }
  const formattedTree = userCategoryTree
    .map(cat => `- ${cat.name} (${cat.type}): ${(cat.subcategories || []).map(s => s.name).join(', ') || 'No subcategories'}`)
    .join('\n');
  return `\nAVAILABLE CATEGORIES & SUBCATEGORIES:\n${formattedTree}\n`;
}

/**
 * Generates the instruction prompt for Gemini AI to enforce structured JSON output.
 * 
 * Why: Giving specific JSON schemas and categories minimizes output variance and ensures
 * that parsed fields map correctly to database fields.
 * 
 * @param {Array<object>|null} [userCategoryTree=null] - Optional hierarchical category list.
 * @returns {string} The system instruction prompt.
 */
export function generatePromptForReceiptParsing(userCategoryTree = null) {
  const hasCategoryTree = Array.isArray(userCategoryTree) && userCategoryTree.length > 0;
  const availableCategoriesBlock = hasCategoryTree ? formatUserCategoryTreeForPrompt(userCategoryTree) : '';
  
  const categoryInstruction = hasCategoryTree
    ? `"category": "Exact Category Name matching one from the list above",\n  "subcategory": "Exact Subcategory Name matching one from the list above under that category, or null if none match"`
    : `"category": "kategori yang paling sesuai dari: Gaji, Pemasukan, Makan, Belanja, Transport, Kesehatan, Hiburan, Tagihan, Transfer, Investasi, Lainnya",\n  "subcategory": null`;

  return `Kamu adalah asisten pencatatan keuangan cerdas. Analisis gambar struk belanja / receipt / slip gaji / bukti transfer ini dan ekstrak informasi berikut dalam format JSON.

PENTING: Tentukan secara akurat apakah ini adalah pengeluaran (expense) atau pemasukan (income).
- Gunakan type "income" jika ini adalah bukti transfer masuk, penerimaan dana, slip gaji, payroll, pembayaran masuk ke rekening pengguna, cashback, atau hasil penjualan.
- Gunakan type "expense" jika ini adalah struk belanja toko/resto, bukti pembayaran tagihan, pembelian barang/jasa, atau transfer uang keluar.
${availableCategoriesBlock}
Kembalikan HANYA JSON tanpa penjelasan tambahan markdown codeblocks (\`\`\`json):
{
  "merchant": "nama toko / merchant / pengirim dana / perusahaan (string)",
  "amount": angka_total_dalam_rupiah (number, tanpa titik/koma),
  "date": "YYYY-MM-DD",
  "type": "expense atau income (string, default: expense)",
  ${categoryInstruction},
  "payment_method": "metode pembayaran (pilih salah satu: cash, bank_transfer, qris, debit_card, credit_card, e_wallet, paylater, auto_debit, other, default: cash)",
  "items": [
    { 
      "name": "nama item / rincian pembayaran (string)", 
      "quantity": jumlah_item (number, default 1 jika tidak tertulis), 
      "price": harga_total_untuk_item_tersebut_dalam_rupiah (number, tanpa titik/koma) 
    }
  ],
  "confidence": 0.0-1.0
}

Jika gambar bukan struk/receipt/bukti transfer/slip transaksi, kembalikan: { "error": "bukan struk" }`;
}

/**
 * Cleans the response text from the Gemini model, stripping markdown wrappers.
 * 
 * Why: Although prompted to output raw JSON, models sometimes wrap their output
 * in markdown block wrappers (e.g. \`\`\`json ... \`\`\`). We strip these to ensure
 * the string is cleanly parseable by JSON.parse.
 * 
 * @param {string} text - Raw model response text.
 * @returns {string} The cleaned response text.
 */
export function cleanReceiptParsingResponseText(text) {
  if (!text) return '';
  // Match the JSON object boundaries directly if present
  const match = text.match(/\{[\s\S]*\}/);
  if (match) {
    return match[0];
  }
  return text
    .trim()
    .replace(/^```json\s*/i, '') // Remove opening ```json
    .replace(/^```\s*/i, '')     // Remove opening ```
    .replace(/```$/, '')          // Remove closing ```
    .trim();
}

/**
 * Parses and validates the response object returned by the Gemini AI parser.
 * 
 * Why: If the model determines that the image is not a valid receipt, it returns a JSON object
 * with an "error" key. We inspect this and throw an explicit error to signal validation failure.
 * 
 * @param {string} jsonText - The cleaned JSON response text.
 * @returns {object} The parsed and validated receipt object.
 * @throws {Error} If the parsed object indicates that the image is not a receipt or validation fails.
 */
export function parseAndValidateReceiptResponse(jsonText) {
  console.log('[GEMINI SERVICE] Attempting to parse JSON response...');
  try {
    const parsed = JSON.parse(jsonText);
    console.log('[GEMINI SERVICE] JSON successfully parsed:', JSON.stringify(parsed, null, 2));

    if (parsed && parsed.error === 'bukan struk') {
      console.warn('[GEMINI SERVICE] Validation Warning: Gemini classified this image as NOT a valid receipt/struk.');
      throw new Error('Gambar terdeteksi bukan struk/bukti transfer valid');
    }

    if (parsed && typeof parsed === 'object') {
      const isIncome = parsed.type === 'income' || 
                       parsed.category === 'Gaji' || 
                       parsed.category === 'Pemasukan' ||
                       parsed.category === 'Salary & Wages';
      parsed.type = isIncome ? 'income' : 'expense';

      if (!parsed.category || typeof parsed.category !== 'string' || !parsed.category.trim()) {
        parsed.category = isIncome ? 'Salary & Wages' : 'Food & Beverage';
      } else {
        parsed.category = parsed.category.trim();
      }

      parsed.subcategory = (parsed.subcategory && typeof parsed.subcategory === 'string' && parsed.subcategory.trim())
        ? parsed.subcategory.trim()
        : null;

      parsed.payment_method = (parsed.payment_method && typeof parsed.payment_method === 'string' && parsed.payment_method.trim())
        ? parsed.payment_method.trim().toLowerCase()
        : 'cash';
    }

    return parsed;
  } catch (err) {
    console.error('[GEMINI SERVICE] JSON Parsing failed. Raw string was:', jsonText);
    throw err;
  }
}

/**
 * Parses receipt/struk image using Google Gemini AI, extracting merchant, amount, category, date, and items.
 * 
 * Why: This is the main orchestrator following the Orchestrator Pattern. It checks mock settings,
 * retrieves prompts, converts input buffer to base64, runs API calls, and parses/validates the result.
 * 
 * @param {Buffer} buffer - Raw image buffer.
 * @param {string} mimeType - Image mime type (e.g. image/jpeg, image/png).
 * @param {Array<object>|null} [userCategoryTree=null] - Optional user category tree.
 * @returns {Promise<object>} Extracted structured data.
 * @throws {Error} If the parsing fails due to API errors, JSON parsing, or validation.
 */
export async function parseReceiptImage(buffer, mimeType, userCategoryTree = null) {
  // 1. Check if mock/test mode is active
  if (isReceiptParsingMockMode(ai)) {
    console.log('[GEMINI SERVICE] Running in MOCK mode. Returning mock receipt data.');
    return getReceiptParsingMockData();
  }

  // 2. Build instructions and parameters
  const prompt = generatePromptForReceiptParsing(userCategoryTree);
  const base64Data = buffer.toString('base64');

  const models = ['gemini-3.7-flash', 'gemini-3.6-flash', 'gemini-3.5-flash', 'gemini-2.5-flash'];
  let lastError = null;

  for (const modelName of models) {
    try {
      console.log(`[GEMINI SERVICE] Attempting receipt parsing with model: ${modelName}...`);
      // 3. Invoke Google Gemini API using @google/genai SDK
      const response = await ai.models.generateContent({
        model: modelName,
        contents: [
          {
            inlineData: {
              data: base64Data,
              mimeType
            }
          },
          {
            text: prompt
          }
        ]
      });

      // 4. Retrieve and clean response text
      const text = response.text || '';
      console.log(`[GEMINI SERVICE] Raw API response text from Gemini (${modelName}):\n`, text);
      
      const cleanText = cleanReceiptParsingResponseText(text);
      console.log('[GEMINI SERVICE] Cleaned JSON string:\n', cleanText);

      // 5. Parse, validate, and return the structured result
      return parseAndValidateReceiptResponse(cleanText);
    } catch (error) {
      console.warn(`[GEMINI SERVICE] Extraction failed with model ${modelName}:`, error.message);
      lastError = error;
      // Proceed to the next model in the fallback chain
    }
  }

  console.error('[GEMINI SERVICE] All fallback models failed to parse the receipt.');
  throw new Error(`Gagal membaca struk dengan AI: ${lastError?.message || 'Semua model gagal merespon'}`);
}
