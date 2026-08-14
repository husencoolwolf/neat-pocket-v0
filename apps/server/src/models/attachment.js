import mongoose from 'mongoose';

/**
 * Schema definition for Attachment document.
 * Represents metadata for stored file attachments uploaded by users.
 *
 * @typedef {Object} AttachmentDocument
 * @property {mongoose.Schema.Types.ObjectId} userId - Reference to the User owner.
 * @property {string} filename - Original filename uploaded by the user.
 * @property {string} storedFilename - Unique filename assigned on disk/storage.
 * @property {string} mimeType - MIME type of the file (defaults to 'image/webp').
 * @property {number} size - File size in bytes.
 * @property {Date} createdAt - Timestamp of creation.
 * @property {Date} updatedAt - Timestamp of last update.
 */
const attachmentSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  filename: { type: String, required: true },
  storedFilename: { type: String, required: true },
  mimeType: { type: String, default: 'image/webp' },
  size: { type: Number, required: true }
}, { timestamps: true });

/**
 * Mongoose model for Attachment.
 * Reuses existing model if already registered, otherwise creates and registers a new model.
 */
export const Attachment = mongoose.models.Attachment || mongoose.model('Attachment', attachmentSchema);
