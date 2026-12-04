import fs from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { AppError } from '../utils/AppError.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_UPLOAD_ROOT = path.resolve(__dirname, '../../uploads');

const MIME_TO_EXT = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
};

/**
 * Local disk storage provider used during development.
 * Can be replaced by an S3/R2 provider implementing saveFile, getFileStream, and deleteFile.
 */
export function createLocalStorageProvider({ rootDir = DEFAULT_UPLOAD_ROOT } = {}) {
  const resolvedRoot = path.resolve(rootDir);

  function resolveSafePath(storageKey) {
    const normalizedKey = String(storageKey || '').replace(/\\/g, '/');
    const targetPath = path.resolve(resolvedRoot, normalizedKey);

    if (!targetPath.startsWith(resolvedRoot + path.sep)) {
      throw new AppError('Invalid storage key path.', {
        statusCode: 400,
        code: 'INVALID_STORAGE_KEY',
      });
    }
    return targetPath;
  }

  return {
    providerName: 'LOCAL',

    async saveFile({ buffer, mimeType, folder = 'trades', ownerId }) {
      const ext = MIME_TO_EXT[mimeType];
      if (!ext) {
        throw new AppError('Unsupported image MIME type.', {
          statusCode: 400,
          code: 'INVALID_FILE_TYPE',
        });
      }

      const safeFolder = String(folder).replace(/[^a-zA-Z0-9_-]/g, '');
      const safeOwner = String(ownerId).replace(/[^a-zA-Z0-9_-]/g, '');
      const filename = `${crypto.randomUUID()}${ext}`;
      const storageKey = `${safeFolder}/${safeOwner}/${filename}`;
      const fullPath = resolveSafePath(storageKey);

      await fs.mkdir(path.dirname(fullPath), { recursive: true });
      await fs.writeFile(fullPath, buffer);

      return {
        storageProvider: 'LOCAL',
        storageKey,
      };
    },

    async getFileStream(storageKey) {
      const fullPath = resolveSafePath(storageKey);
      try {
        await fs.access(fullPath);
      } catch {
        throw new AppError('Screenshot file not found.', {
          statusCode: 404,
          code: 'FILE_NOT_FOUND',
        });
      }
      return createReadStream(fullPath);
    },

    async deleteFile(storageKey) {
      const fullPath = resolveSafePath(storageKey);
      try {
        await fs.unlink(fullPath);
      } catch (err) {
        if (err?.code !== 'ENOENT') {
          throw err;
        }
      }
    },
  };
}
