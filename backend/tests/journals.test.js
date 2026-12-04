import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';
import { AppError } from '../src/utils/AppError.js';
import { createLocalStorageProvider } from '../src/services/storageService.js';

const TEST_JWT_SECRET = 'test_jwt_secret_key_that_is_at_least_32_chars_long';

const SAMPLE_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41,
  0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00,
  0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
  0x42, 0x60, 0x82,
]);

function createInMemoryJournalsRepository({ accounts }) {
  const journals = new Map();
  const screenshots = new Map();

  function hydrate(j) {
    const acc = accounts.get(j.account_id);
    const list = [];
    for (const s of screenshots.values()) {
      if (s.daily_journal_id === j.id && s.user_id === j.user_id) {
        list.push({
          id: s.id,
          dailyJournalId: s.daily_journal_id,
          storageProvider: s.storage_provider,
          mimeType: s.mime_type,
          fileSizeBytes: s.file_size_bytes,
          caption: s.caption,
          createdAt: s.created_at,
        });
      }
    }

    return {
      ...j,
      account_name: acc?.name ?? null,
      account_currency: acc?.currency ?? null,
      screenshots: list,
    };
  }

  return {
    async verifyAccountOwnership(accountId, userId) {
      const acc = accounts.get(accountId);
      if (!acc || acc.user_id !== userId) return null;
      return { id: acc.id, name: acc.name, currency: acc.currency };
    },

    async createJournal(userId, data) {
      for (const existing of journals.values()) {
        if (existing.account_id === data.accountId && existing.journal_date === data.journalDate) {
          throw new AppError('A daily journal entry already exists for this account and date.', {
            statusCode: 409,
            code: 'JOURNAL_EXISTS',
          });
        }
      }

      const now = new Date().toISOString();
      const row = {
        id: crypto.randomUUID(),
        user_id: userId,
        account_id: data.accountId,
        journal_date: data.journalDate,
        is_no_trade_day: data.isNoTradeDay,
        sit_out_assessment: data.sitOutAssessment ?? null,
        no_trade_reasons: data.noTradeReasons ?? [],
        goals: data.goals,
        market_observations: data.marketObservations,
        emotions: data.emotions,
        performance_reflection: data.performanceReflection,
        mistakes: data.mistakes,
        lessons: data.lessons,
        notes: data.notes,
        created_at: now,
        updated_at: now,
      };
      journals.set(row.id, row);
      return hydrate(row);
    },

    async findAllByUser(userId, filters = {}) {
      const out = [];
      for (const j of journals.values()) {
        if (j.user_id !== userId) continue;
        if (filters.accountId && j.account_id !== filters.accountId) continue;
        if (filters.startDate && j.journal_date < filters.startDate) continue;
        if (filters.endDate && j.journal_date > filters.endDate) continue;
        if (filters.isNoTradeDay !== undefined && j.is_no_trade_day !== filters.isNoTradeDay) {
          continue;
        }
        out.push(hydrate(j));
      }
      return out;
    },

    async findByIdAndUser(journalId, userId) {
      const j = journals.get(journalId);
      if (!j || j.user_id !== userId) return null;
      return hydrate(j);
    },

    async findTradesForDateAndAccount(accountId, journalDate, userId) {
      return [];
    },

    async updateByIdAndUser(journalId, userId, updates) {
      const j = journals.get(journalId);
      if (!j || j.user_id !== userId) return null;
      if (updates.journalDate !== undefined) j.journal_date = updates.journalDate;
      if (updates.isNoTradeDay !== undefined) j.is_no_trade_day = updates.isNoTradeDay;
      if (updates.sitOutAssessment !== undefined) j.sit_out_assessment = updates.sitOutAssessment;
      if (updates.noTradeReasons !== undefined) j.no_trade_reasons = updates.noTradeReasons;
      if (updates.goals !== undefined) j.goals = updates.goals;
      if (updates.marketObservations !== undefined) j.market_observations = updates.marketObservations;
      if (updates.emotions !== undefined) j.emotions = updates.emotions;
      if (updates.performanceReflection !== undefined) {
        j.performance_reflection = updates.performanceReflection;
      }
      if (updates.mistakes !== undefined) j.mistakes = updates.mistakes;
      if (updates.lessons !== undefined) j.lessons = updates.lessons;
      if (updates.notes !== undefined) j.notes = updates.notes;
      j.updated_at = new Date().toISOString();
      return hydrate(j);
    },

    async deleteByIdAndUser(journalId, userId) {
      const j = journals.get(journalId);
      if (!j || j.user_id !== userId) return null;
      const storageKeys = [];
      for (const [sid, s] of screenshots.entries()) {
        if (s.daily_journal_id === journalId && s.user_id === userId) {
          storageKeys.push(s.storage_key);
          screenshots.delete(sid);
        }
      }
      journals.delete(journalId);
      return { deletedId: journalId, storageKeys };
    },

    async insertScreenshots(userId, journalId, items) {
      const inserted = [];
      for (const item of items) {
        const row = {
          id: crypto.randomUUID(),
          user_id: userId,
          daily_journal_id: journalId,
          storage_provider: item.storageProvider,
          storage_key: item.storageKey,
          mime_type: item.mimeType,
          file_size_bytes: item.fileSizeBytes,
          caption: item.caption,
          created_at: new Date().toISOString(),
        };
        screenshots.set(row.id, row);
        inserted.push(row);
      }
      return inserted;
    },

    async findScreenshotByIdAndUser(screenshotId, userId) {
      const s = screenshots.get(screenshotId);
      if (!s || s.user_id !== userId) return null;
      return s;
    },

    async deleteScreenshotByIdAndUser(screenshotId, userId) {
      const s = screenshots.get(screenshotId);
      if (!s || s.user_id !== userId) return null;
      screenshots.delete(screenshotId);
      return { id: screenshotId, storage_key: s.storage_key };
    },
  };
}

function sendJsonRequest(server, { method = 'GET', path: reqPath, headers = {}, body = null }) {
  return new Promise((resolve, reject) => {
    const { port } = server.address();
    const payload = body ? JSON.stringify(body) : null;
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: reqPath,
        method,
        headers: {
          ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}),
          ...headers,
        },
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const buf = Buffer.concat(chunks);
          const ct = res.headers['content-type'] || '';
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body: ct.includes('application/json') && buf.length ? JSON.parse(buf.toString('utf8')) : buf,
          });
        });
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

function sendMultipartUpload(server, { path: reqPath, headers = {}, filename, mimeType, fileBuffer }) {
  return new Promise((resolve, reject) => {
    const { port } = server.address();
    const boundary = `----FormBoundary${crypto.randomBytes(8).toString('hex')}`;
    const bodyBuffer = Buffer.concat([
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="screenshots"; filename="${filename}"\r\nContent-Type: ${mimeType}\r\n\r\n`
      ),
      fileBuffer,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);

    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: reqPath,
        method: 'POST',
        headers: {
          'Content-Type': `multipart/form-data; boundary=${boundary}`,
          'Content-Length': bodyBuffer.length,
          ...headers,
        },
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          resolve({ status: res.statusCode, body: raw ? JSON.parse(raw) : null });
        });
      }
    );
    req.on('error', reject);
    req.write(bodyBuffer);
    req.end();
  });
}

function signToken(userId) {
  return jwt.sign({ email: 'trader@example.com', role: 'TRADER' }, TEST_JWT_SECRET, {
    subject: userId,
    expiresIn: '15m',
  });
}

describe('Daily Journals & Attachments Module (/api/journals & /api/v1/journals)', () => {
  it('supports no-trade day journals (BR-015), screenshot uploads & edit preservation (BR-016), and ownership checks (BR-020)', async () => {
    const tmpUploadRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'fj-journals-'));
    const storageService = createLocalStorageProvider({ rootDir: tmpUploadRoot });

    const userA = crypto.randomUUID();
    const userB = crypto.randomUUID();
    const accountA = crypto.randomUUID();

    const accounts = new Map([
      [accountA, { id: accountA, user_id: userA, name: 'Live USD', currency: 'USD' }],
    ]);
    const journalsRepo = createInMemoryJournalsRepository({ accounts });

    const app = createApp({
      getJwtSecret: () => TEST_JWT_SECRET,
      journalsRepository: journalsRepo,
      storageService,
      rateLimitEnabled: false,
    });
    const server = app.listen(0);

    const tokenA = signToken(userA);
    const tokenB = signToken(userB);

    try {
      // 1. Create a no-trade day journal using date & tradingGoals aliases (BR-015)
      const createRes = await sendJsonRequest(server, {
        method: 'POST',
        path: '/api/journals',
        headers: { Authorization: `Bearer ${tokenA}` },
        body: {
          accountId: accountA,
          date: '2026-11-28',
          isNoTradeDay: true,
          sitOutAssessment: 'Yes — disciplined sit-out',
          noTradeReasons: ['No setup showed up', 'News / high impact'],
          tradingGoals: 'Wait for clean NY session liquidity sweep',
          marketObservations: 'EUR/USD stayed inside tight pre-NFP range',
          emotions: ['Patient', 'Disciplined'],
          lessons: 'No setup = no trade',
        },
      });
      assert.equal(createRes.status, 201);
      const journalId = createRes.body.data.journal.id;
      assert.equal(createRes.body.data.journal.isNoTradeDay, true);
      assert.equal(
        createRes.body.data.journal.sitOutAssessment,
        'Yes — disciplined sit-out'
      );
      assert.deepEqual(createRes.body.data.journal.noTradeReasons, [
        'No setup showed up',
        'News / high impact',
      ]);
      assert.equal(
        createRes.body.data.journal.tradingGoals,
        'Wait for clean NY session liquidity sweep'
      );

      // GET /api/journals/:id includes trades array for that date/account
      const detailRes = await sendJsonRequest(server, {
        path: `/api/journals/${journalId}`,
        headers: { Authorization: `Bearer ${tokenA}` },
      });
      assert.equal(detailRes.status, 200);
      assert.ok(Array.isArray(detailRes.body.data.journal.trades));

      // 2. Duplicate entry for same account + date returns 409
      const dupRes = await sendJsonRequest(server, {
        method: 'POST',
        path: '/api/journals',
        headers: { Authorization: `Bearer ${tokenA}` },
        body: {
          accountId: accountA,
          journalDate: '2026-11-28',
          isNoTradeDay: true,
        },
      });
      assert.equal(dupRes.status, 409);

      // 3. Upload screenshot to journal
      const uploadRes = await sendMultipartUpload(server, {
        path: `/api/journals/${journalId}/screenshots`,
        headers: { Authorization: `Bearer ${tokenA}` },
        filename: 'range.png',
        mimeType: 'image/png',
        fileBuffer: SAMPLE_PNG,
      });
      assert.equal(uploadRes.status, 201);
      const shotId = uploadRes.body.data.screenshots[0].id;

      // 4. Updating journal preserves existing screenshots (BR-016)
      const patchRes = await sendJsonRequest(server, {
        method: 'PATCH',
        path: `/api/v1/journals/${journalId}`,
        headers: { Authorization: `Bearer ${tokenA}` },
        body: { notes: 'Good discipline today' },
      });
      assert.equal(patchRes.status, 200);
      assert.equal(patchRes.body.data.journal.screenshots.length, 1);

      // 5. User B cannot access User A's journal or screenshot
      const crossJournal = await sendJsonRequest(server, {
        path: `/api/journals/${journalId}`,
        headers: { Authorization: `Bearer ${tokenB}` },
      });
      assert.equal(crossJournal.status, 404);

      const crossShot = await sendJsonRequest(server, {
        path: `/api/journals/${journalId}/screenshots/${shotId}/file`,
        headers: { Authorization: `Bearer ${tokenB}` },
      });
      assert.equal(crossShot.status, 404);

      // 6. User A can stream screenshot file
      const ownShot = await sendJsonRequest(server, {
        path: `/api/journals/${journalId}/screenshots/${shotId}/file`,
        headers: { Authorization: `Bearer ${tokenA}` },
      });
      assert.equal(ownShot.status, 200);
      assert.deepEqual(ownShot.body, SAMPLE_PNG);

      // 7. Filter by isNoTradeDay=true and delete journal cleans up screenshot file
      const listRes = await sendJsonRequest(server, {
        path: '/api/journals?isNoTradeDay=true',
        headers: { Authorization: `Bearer ${tokenA}` },
      });
      assert.equal(listRes.body.data.journals.length, 1);

      const delRes = await sendJsonRequest(server, {
        method: 'DELETE',
        path: `/api/journals/${journalId}`,
        headers: { Authorization: `Bearer ${tokenA}` },
      });
      assert.equal(delRes.status, 200);
    } finally {
      await new Promise((resolve) => server.close(resolve));
      await fs.rm(tmpUploadRoot, { recursive: true, force: true });
    }
  });
});
