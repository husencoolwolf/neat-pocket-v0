import sharp from 'sharp';
import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';

/**
 * Generates a safe and unique WebP filename.
 * Uses a random UUID and sanitizes the original filename's base to prevent path traversal
 * and ensure it is clean and valid.
 * 
 * @param {string} originalFilename - The original uploaded file name.
 * @returns {string} The safe, unique WebP filename.
 */
export function generateUniqueWebpFilename(originalFilename) {
  // Extract basename to prevent path traversal, then replace special characters
  const baseName = path.basename(originalFilename || 'image');
  const cleanBase = baseName
    .replace(/\.[^/.]+$/, "") // Remove original extension
    .replace(/[^a-zA-Z0-9-_]/g, "_") // Replace non-alphanumeric with underscores
    .substring(0, 50); // Limit name length to keep filesystem path clean
    
  const uniqueId = crypto.randomUUID();
  return `${cleanBase}_${uniqueId}.webp`;
}

/**
 * Optimizes an image buffer using sharp, converts it to WebP format with 80% quality,
 * and saves it locally in public/uploads directory.
 * 
 * @param {Buffer} buffer - The image buffer to optimize and save.
 * @param {string} originalFilename - The original name of the uploaded image file.
 * @returns {Promise<{ url: string, filename: string }>} An object containing the public URL and filename.
 */
export async function optimizeAndSaveImage(buffer, originalFilename) {
  // Define uploads directory relative to current working directory
  const uploadsDir = path.join(process.cwd(), 'public', 'uploads');

  // Ensure target directory exists recursively
  await fs.mkdir(uploadsDir, { recursive: true });

  // Generate unique WebP filename
  const filename = generateUniqueWebpFilename(originalFilename);
  const destPath = path.join(uploadsDir, filename);

  // Compress and convert buffer to WebP with quality: 80
  await sharp(buffer)
    .webp({ quality: 80 })
    .toFile(destPath);

  // Return the public URL and filename
  return {
    url: `/uploads/${filename}`,
    filename
  };
}
