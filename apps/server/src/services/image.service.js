import sharp from 'sharp';
import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { Attachment } from '../models/attachment.js';

/**
 * Generates a safe and unique WebP filename using userId prefix, timestamp, and random UUID.
 * 
 * @param {string} originalFilename - The original uploaded file name.
 * @param {string|Object} [userId] - The user ID associated with the uploaded file.
 * @returns {string} The safe, unique WebP filename.
 */
export function generateUniqueWebpFilename(originalFilename, userId) {
  const userPrefix = userId ? String(userId) : 'user';
  const timestamp = Date.now();
  const uniqueId = crypto.randomUUID();
  return `${userPrefix}_${timestamp}_${uniqueId}.webp`;
}

/**
 * Optimizes an image buffer using sharp, converts it to WebP format with 80% quality,
 * saves it locally in public/uploads directory, and creates an Attachment record if userId is provided.
 * 
 * @param {Buffer} buffer - The image buffer to optimize and save.
 * @param {string} originalFilename - The original name of the uploaded image file.
 * @param {string|Object} [userId] - The optional user ID associated with the upload.
 * @returns {Promise<{ attachment: Object|null, storedFilename: string, url: string }>} Object containing attachment document, storedFilename, and URL.
 */
export async function optimizeAndSaveImage(buffer, originalFilename, userId) {
  // Define uploads directory relative to current working directory
  const uploadsDir = path.join(process.cwd(), 'public', 'uploads');

  // Ensure target directory exists recursively
  await fs.mkdir(uploadsDir, { recursive: true });

  // Generate unique WebP filename using user prefix and timestamp
  const storedFilename = generateUniqueWebpFilename(originalFilename, userId);
  const destPath = path.join(uploadsDir, storedFilename);

  // Compress and convert buffer to WebP with quality: 80
  await sharp(buffer)
    .webp({ quality: 80 })
    .toFile(destPath);

  let attachmentDoc = null;
  if (userId) {
    attachmentDoc = await Attachment.create({
      userId,
      filename: path.basename(originalFilename || 'attachment.jpg'),
      storedFilename,
      mimeType: 'image/webp',
      size: buffer.length
    });
  }

  const url = attachmentDoc
    ? `/api/attachments/${attachmentDoc._id}/view`
    : `/uploads/${storedFilename}`;

  return {
    attachment: attachmentDoc,
    storedFilename,
    url
  };
}

