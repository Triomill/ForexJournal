import multer from 'multer';
import { AppError } from '../utils/AppError.js';

export const MAX_SCREENSHOT_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

/**
 * Verifies actual file magic bytes so renamed non-image files (e.g. .html or .exe) are rejected.
 */
export function detectImageMimeFromMagicBytes(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return null;
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  // WebP: "RIFF" .... "WEBP"
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }

  return null;
}

export function detectCertificateMimeFromMagicBytes(buffer) {
  const imageMime = detectImageMimeFromMagicBytes(buffer);
  if (imageMime) return imageMime;
  if (Buffer.isBuffer(buffer) && buffer.length >= 5) {
    if (buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
      return 'application/pdf';
    }
  }
  return null;
}

const CERTIFICATE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
]);

const uploadCertificate = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB
  },
  fileFilter(_req, file, cb) {
    if (!CERTIFICATE_MIME_TYPES.has(file.mimetype)) {
      return cb(
        new AppError('Certificates must be PNG, JPEG, WebP, or PDF files.', {
          statusCode: 400,
          code: 'INVALID_FILE_TYPE',
        })
      );
    }
    return cb(null, true);
  },
});

export function handleCertificateUpload(req, res, next) {
  const middleware = uploadCertificate.any();

  middleware(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(
          new AppError('Certificate file must be 10 MB or smaller.', {
            statusCode: 400,
            code: 'FILE_TOO_LARGE',
          })
        );
      }
      return next(new AppError(err.message, { statusCode: 400, code: 'UPLOAD_ERROR' }));
    }
    if (err) return next(err);

    const files = req.files || [];
    for (const file of files) {
      const detectedMime = detectCertificateMimeFromMagicBytes(file.buffer);
      if (!detectedMime || !CERTIFICATE_MIME_TYPES.has(detectedMime)) {
        return next(
          new AppError('Uploaded file signature is not a valid PNG, JPEG, WebP, or PDF certificate.', {
            statusCode: 400,
            code: 'INVALID_FILE_SIGNATURE',
          })
        );
      }
      file.detectedMimeType = detectedMime;
    }

    return next();
  });
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_SCREENSHOT_SIZE_BYTES,
  },
  fileFilter(_req, file, cb) {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return cb(
        new AppError('Only PNG, JPEG, and WebP images are allowed.', {
          statusCode: 400,
          code: 'INVALID_FILE_TYPE',
        })
      );
    }
    return cb(null, true);
  },
});

const ALLOWED_UPLOAD_FIELDS = new Set(['screenshots', 'screenshot', 'files', 'file']);

export function handleScreenshotUpload(req, res, next) {
  const middleware = upload.any();

  middleware(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(
          new AppError('Each screenshot must be 5 MB or smaller.', {
            statusCode: 400,
            code: 'FILE_TOO_LARGE',
          })
        );
      }
      return next(
        new AppError(err.message, {
          statusCode: 400,
          code: 'UPLOAD_ERROR',
        })
      );
    }

    if (err) {
      return next(err);
    }

    const files = req.files || [];
    for (const file of files) {
      if (!ALLOWED_UPLOAD_FIELDS.has(file.fieldname)) {
        return next(
          new AppError(`Unexpected upload field "${file.fieldname}". Use "screenshots" or "file".`, {
            statusCode: 400,
            code: 'INVALID_UPLOAD_FIELD',
          })
        );
      }

      const detectedMime = detectImageMimeFromMagicBytes(file.buffer);
      if (!detectedMime || !ALLOWED_MIME_TYPES.has(detectedMime)) {
        return next(
          new AppError('Uploaded file content is not a valid PNG, JPEG, or WebP image.', {
            statusCode: 400,
            code: 'INVALID_FILE_SIGNATURE',
          })
        );
      }
      file.detectedMimeType = detectedMime;
    }

    return next();
  });
}
