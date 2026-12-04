import { Router } from 'express';
import { AppError } from '../../utils/AppError.js';
import { assertValidUuid } from '../../utils/validators.js';
import { fromScaledBigInt, normalizeDecimalInput, toScaledBigInt } from '../../utils/money.js';
import { handleCertificateUpload } from '../../middleware/uploadMiddleware.js';
import { evaluateCareerAchievements } from './achievements.catalog.js';

const ACHIEVEMENT_CATEGORIES = new Set([
  'PHASE_1_PASSED',
  'PHASE_2_PASSED',
  'FUNDED_EARNED',
  'PAYOUT_WITHDRAWAL',
  'REAL_WITHDRAWAL',
  'HOUSE_MONEY',
  'DISCIPLINE',
  'CERTIFICATE',
]);

const EXT_TO_MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
};

function inferMimeFromUrl(rawUrl) {
  if (!rawUrl) return null;
  const s = String(rawUrl);
  if (s.startsWith('data:application/pdf')) return 'application/pdf';
  if (s.startsWith('data:image/png')) return 'image/png';
  if (s.startsWith('data:image/jpeg')) return 'image/jpeg';
  if (s.startsWith('data:image/webp')) return 'image/webp';
  const lower = s.toLowerCase();
  for (const [ext, mime] of Object.entries(EXT_TO_MIME)) {
    if (lower.endsWith(ext)) return mime;
  }
  return 'image/png';
}

function derivePhaseLabel(row) {
  const key = String(row.badge_key || '');
  if (row.category === 'PHASE_1_PASSED' || key.endsWith(':PHASE_1')) return 'Phase 1 Passed';
  if (row.category === 'PHASE_2_PASSED' || key.endsWith(':PHASE_2')) return 'Phase 2 Passed';
  if (row.category === 'FUNDED_EARNED') return 'Funded Stage';
  if (row.category === 'PAYOUT_WITHDRAWAL') return 'Funded Withdrawal';
  if (row.category === 'REAL_WITHDRAWAL') return 'Live Withdrawal';
  if (row.category === 'HOUSE_MONEY') return '100% Principal Recovered';
  if (row.account_type === 'LIVE') return 'Live Account';
  if (row.account_type === 'DEMO') return 'Demo Account';
  if (row.account_type === 'PROP_FUNDED') return 'Prop Funded';
  if (row.account_type === 'PROP_CHALLENGE') return 'Prop Evaluation';
  return null;
}

function formatAchievement(row) {
  const rawCert = row.certificate_url ?? null;
  const isLocalFile = Boolean(rawCert && String(rawCert).startsWith('local://'));
  return {
    id: row.id,
    accountId: row.account_id ?? null,
    accountName: row.account_name ?? null,
    accountType: row.account_type ?? null,
    propCurrentPhase: row.prop_current_phase ?? null,
    phaseLabel: derivePhaseLabel(row),
    badgeKey: row.badge_key ?? null,
    currency: row.account_currency ?? 'USD',
    title: row.title,
    category: row.category,
    firmName: row.firm_name ?? null,
    amount:
      row.amount !== null && row.amount !== undefined
        ? fromScaledBigInt(toScaledBigInt(row.amount), 2)
        : null,
    hasCertificate: Boolean(rawCert),
    certificateUrl: isLocalFile ? `/api/achievements/${row.id}/certificate/file` : rawCert,
    certificateMimeType: inferMimeFromUrl(rawCert),
    notes: row.notes ?? null,
    achievedAt: row.achieved_at,
  };
}

export function createAchievementsRouter({ repository, storageService = null, requireAuth }) {
  const router = Router();
  router.use(requireAuth);

  async function evaluateUserAchievements(userId, { persistNew = false, filterAccountId = null } = {}) {
    if (persistNew && typeof repository.pruneLegacyAutoMilestones === 'function') {
      await repository.pruneLegacyAutoMilestones(userId);
    }

    let rows = await repository.findAllByUser(userId);
    let evaluated = null;

    if (typeof repository.fetchCareerSnapshot === 'function') {
      const snapshot = await repository.fetchCareerSnapshot(userId);
      evaluated = evaluateCareerAchievements(snapshot, rows);

      if (
        persistNew &&
        evaluated.newlyUnlockedToPersist.length > 0 &&
        typeof repository.upsertEarnedBadges === 'function'
      ) {
        await repository.upsertEarnedBadges(userId, evaluated.newlyUnlockedToPersist);
        rows = await repository.findAllByUser(userId);
        evaluated = evaluateCareerAchievements(snapshot, rows);
      }
    } else {
      evaluated = evaluateCareerAchievements({}, rows);
    }

    const filteredRows = filterAccountId
      ? rows.filter((r) => r.account_id === filterAccountId)
      : rows;

    return {
      achievements: filteredRows.map(formatAchievement),
      analytics: evaluated.analytics,
    };
  }

  router.get('/', async (req, res, next) => {
    try {
      const accountId = req.query.accountId
        ? assertValidUuid(String(req.query.accountId), 'accountId')
        : null;
      const payload = await evaluateUserAchievements(req.user.id, {
        persistNew: false,
        filterAccountId: accountId,
      });
      return res.status(200).json({
        success: true,
        data: payload,
      });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/sync', async (req, res, next) => {
    try {
      const accountId = req.query.accountId
        ? assertValidUuid(String(req.query.accountId), 'accountId')
        : null;
      const payload = await evaluateUserAchievements(req.user.id, {
        persistNew: true,
        filterAccountId: accountId,
      });
      return res.status(200).json({
        success: true,
        data: payload,
      });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const body = req.body || {};
      if (
        typeof body.title !== 'string' ||
        body.title.trim().length === 0 ||
        body.title.trim().length > 200
      ) {
        throw new AppError('title is required (1 to 200 characters).', {
          statusCode: 400,
          code: 'VALIDATION_ERROR',
        });
      }

      const category = String(body.category || 'CERTIFICATE').trim().toUpperCase();
      if (!ACHIEVEMENT_CATEGORIES.has(category)) {
        throw new AppError('Invalid achievement category.', {
          statusCode: 400,
          code: 'VALIDATION_ERROR',
        });
      }

      const accountId = body.accountId ? assertValidUuid(body.accountId, 'accountId') : null;
      const firmName =
        typeof body.firmName === 'string' && body.firmName.trim()
          ? body.firmName.trim().slice(0, 120)
          : null;

      let amount = null;
      if (body.amount !== undefined && body.amount !== null && body.amount !== '') {
        try {
          amount = normalizeDecimalInput(body.amount, {
            allowNegative: true,
            allowZero: true,
            maxDecimals: 4,
          });
        } catch (err) {
          throw new AppError(`amount: ${err.message}`, {
            statusCode: 400,
            code: 'VALIDATION_ERROR',
          });
        }
      }

      const certificateUrl =
        typeof body.certificateUrl === 'string' && body.certificateUrl.trim()
          ? body.certificateUrl.trim()
          : null;

      const notes =
        typeof body.notes === 'string' && body.notes.trim()
          ? body.notes.trim().slice(0, 1000)
          : null;

      const achievedAt = body.achievedAt || null;

      const created = await repository.createAchievement(req.user.id, {
        accountId,
        title: body.title.trim(),
        category,
        firmName,
        amount,
        certificateUrl,
        notes,
        achievedAt,
      });

      return res.status(201).json({
        success: true,
        data: { achievement: formatAchievement(created) },
      });
    } catch (err) {
      return next(err);
    }
  });

  // Upload & attach real Prop Firm / Broker certificate image or PDF to an achievement
  router.post('/:id/certificate', handleCertificateUpload, async (req, res, next) => {
    try {
      const id = assertValidUuid(req.params.id, 'achievement ID');
      const existing = await repository.findByIdAndUser(id, req.user.id);
      if (!existing) {
        throw new AppError('Achievement not found.', {
          statusCode: 404,
          code: 'ACHIEVEMENT_NOT_FOUND',
        });
      }

      const file = (req.files || [])[0];
      if (!file) {
        throw new AppError('Please attach a PNG, JPEG, WebP, or PDF certificate file.', {
          statusCode: 400,
          code: 'FILE_REQUIRED',
        });
      }

      if (!storageService) {
        throw new AppError('File storage service is not configured.', {
          statusCode: 503,
          code: 'STORAGE_UNAVAILABLE',
        });
      }

      // Delete old stored certificate file if replacing
      if (existing.certificate_url && String(existing.certificate_url).startsWith('local://')) {
        const oldKey = String(existing.certificate_url).slice('local://'.length);
        await storageService.deleteFile(oldKey).catch(() => {});
      }

      const saved = await storageService.saveFile({
        buffer: file.buffer,
        mimeType: file.detectedMimeType || file.mimetype,
        folder: 'achievements',
        ownerId: req.user.id,
      });

      const updated = await repository.updateCertificateByIdAndUser(id, req.user.id, {
        certificateUrl: `local://${saved.storageKey}`,
        notes:
          typeof req.body?.notes === 'string' && req.body.notes.trim()
            ? req.body.notes.trim().slice(0, 1000)
            : undefined,
      });

      return res.status(200).json({
        success: true,
        data: { achievement: formatAchievement(updated) },
      });
    } catch (err) {
      return next(err);
    }
  });

  // Stream uploaded real certificate securely (BR-020 ownership checked)
  router.get('/:id/certificate/file', async (req, res, next) => {
    try {
      const id = assertValidUuid(req.params.id, 'achievement ID');
      const existing = await repository.findByIdAndUser(id, req.user.id);
      if (!existing || !existing.certificate_url) {
        throw new AppError('Certificate file not found.', {
          statusCode: 404,
          code: 'CERTIFICATE_NOT_FOUND',
        });
      }

      if (!String(existing.certificate_url).startsWith('local://') || !storageService) {
        throw new AppError('Certificate file is not stored locally.', {
          statusCode: 404,
          code: 'CERTIFICATE_NOT_FOUND',
        });
      }

      const storageKey = String(existing.certificate_url).slice('local://'.length);
      const mimeType = inferMimeFromUrl(storageKey) || 'application/octet-stream';
      const stream = await storageService.getFileStream(storageKey);

      res.setHeader('Content-Type', mimeType);
      res.setHeader('Cache-Control', 'private, max-age=300');
      stream.on('error', next);
      stream.pipe(res);
    } catch (err) {
      return next(err);
    }
  });

  router.delete('/:id/certificate', async (req, res, next) => {
    try {
      const id = assertValidUuid(req.params.id, 'achievement ID');
      const existing = await repository.findByIdAndUser(id, req.user.id);
      if (!existing) {
        throw new AppError('Achievement not found.', {
          statusCode: 404,
          code: 'ACHIEVEMENT_NOT_FOUND',
        });
      }

      if (
        existing.certificate_url &&
        String(existing.certificate_url).startsWith('local://') &&
        storageService
      ) {
        const oldKey = String(existing.certificate_url).slice('local://'.length);
        await storageService.deleteFile(oldKey).catch(() => {});
      }

      const updated = await repository.updateCertificateByIdAndUser(id, req.user.id, {
        certificateUrl: null,
      });

      return res.status(200).json({
        success: true,
        data: { achievement: formatAchievement(updated) },
      });
    } catch (err) {
      return next(err);
    }
  });

  router.delete('/:id', async (req, res, next) => {
    try {
      const id = assertValidUuid(req.params.id, 'achievement ID');
      const existing =
        typeof repository.findByIdAndUser === 'function'
          ? await repository.findByIdAndUser(id, req.user.id)
          : null;

      const deleted = await repository.deleteByIdAndUser(id, req.user.id);
      if (!deleted) {
        throw new AppError('Achievement not found.', {
          statusCode: 404,
          code: 'ACHIEVEMENT_NOT_FOUND',
        });
      }

      if (
        existing?.certificate_url &&
        String(existing.certificate_url).startsWith('local://') &&
        storageService
      ) {
        const oldKey = String(existing.certificate_url).slice('local://'.length);
        await storageService.deleteFile(oldKey).catch(() => {});
      }

      return res.status(200).json({
        success: true,
        data: { deletedId: deleted.id },
      });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
