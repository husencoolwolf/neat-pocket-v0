import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';

dotenv.config();

const apiKey = process.env.GEMINI_API_KEY;
// Initialize Google Gen AI client only if API key is provided
const ai = apiKey ? new GoogleGenAI({ apiKey }) : null;

/**
 * Checks if the service is currently running in mock/test mode.
 * 
 * Why: This allows local development and unit test suites to run without making actual API calls
 * to Google Gemini, avoiding rate limits, token costs, and requiring API keys for test runners.
 * 
 * @param {object|null} aiClient - The initialized GoogleGenAI client instance.
 * @returns {boolean} True if the service should use mock data, false otherwise.
 */
export function isReceiptParsingMockMode(aiClient) {
  return process.env.NODE_ENV === 'test' || !aiClient;
}

/**
 * Returns structured mock receipt details for testing or fallback mode.
 * 
 * @returns {{ merchant: string, amount: number, date: string, category: string, items: string[], confidence: number }} The mock receipt details.
 */
export function getReceiptParsingMockData() {
  return {
    merchant: 'Alfamart Mock',
    amount: 87500,
    date: new Date().toISOString().split('T')[0],
    category: 'Belanja',
    items: ['Air Mineral', 'Roti'],
    confidence: 0.95
  };
}

/**
 * Generates the instruction prompt for Gemini AI to enforce structured JSON output.
 * 
 * Why: Giving specific JSON schemas and categories minimizes output variance and ensures
 * that parsed fields map correctly to database fields.
 * 
 * @returns {string} The system instruction prompt.
 */
export function generatePromptForReceiptParsing() {
  return `Kamu adalah asisten pencatatan keuangan. Analisis gambar struk/receipt/bukti transfer ini dan ekstrak informasi berikut dalam format JSON.

Kembalikan HANYA JSON tanpa penjelasan tambahan markdown codeblocks (\`\`\`json):
{
  "merchant": "nama toko/merchant (string)",
  "amount": angka_total_dalam_rupiah (number, tanpa titik/koma),
  "date": "YYYY-MM-DD",
  "category": "kategori yang paling sesuai dari: Makan, Belanja, Transport, Kesehatan, Hiburan, Tagihan, Transfer, Lainnya",
  "items": [
    { 
      "name": "nama item (string)", 
      "quantity": jumlah_item (number, default 1 jika tidak tertulis), 
      "price": harga_total_untuk_item_tersebut_dalam_rupiah (number, tanpa titik/koma) 
    }
  ],
  "confidence": 0.0-1.0
}

Jika gambar bukan struk/receipt/bukti transfer, kembalikan: { "error": "bukan struk" }`;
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
 * @returns {Promise<object>} Extracted structured data.
 * @throws {Error} If the parsing fails due to API errors, JSON parsing, or validation.
 */
export async function parseReceiptImage(buffer, mimeType) {
  // 1. Check if mock/test mode is active
  if (isReceiptParsingMockMode(ai)) {
    console.log('[GEMINI SERVICE] Running in MOCK mode. Returning mock receipt data.');
    return getReceiptParsingMockData();
  }

  // 2. Build instructions and parameters
  const prompt = generatePromptForReceiptParsing();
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
