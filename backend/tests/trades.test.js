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

// Minimal valid 1x1 PNG binary signature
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

function createInMemoryTradesRepository({ accounts, strategies }) {
  const trades = new Map();
  const psychology = new Map();
  const screenshots = new Map();

  function hydrateTrade(trade) {
    const acc = accounts.get(trade.account_id);
    const strat = trade.strategy_id ? strategies.get(trade.strategy_id) : null;
    const psych = psychology.get(trade.id);
    const tradeShots = [];

    for (const s of screenshots.values()) {
      if (s.trade_id === trade.id && s.user_id === trade.user_id) {
        tradeShots.push({
          id: s.id,
          tradeId: s.trade_id,
          category: s.category,
          storageProvider: s.storage_provider,
          mimeType: s.mime_type,
          fileSizeBytes: s.file_size_bytes,
          caption: s.caption,
          createdAt: s.created_at,
        });
      }
    }

    return {
      ...trade,
      account_name: acc?.name ?? null,
      account_currency: acc?.currency ?? null,
      strategy_name: strat && !strat.deleted_at ? strat.name : null,
      tp_id: psych?.id ?? null,
      emotions_before: psych?.emotions_before ?? [],
      emotions_during: psych?.emotions_during ?? [],
      emotions_after: psych?.emotions_after ?? [],
      entry_confidence: psych?.entry_confidence ?? null,
      mistakes: psych?.mistakes ?? [],
      plan_compliance: psych?.plan_compliance ?? null,
      lessons_learned: psych?.lessons_learned ?? null,
      tp_notes: psych?.notes ?? null,
      tp_updated_at: psych?.updated_at ?? null,
      screenshots: tradeShots,
    };
  }

  return {
    trades,
    screenshots,

    async withTransaction(callback) {
      return callback({});
    },

    async verifyAccountOwnership(accountId, userId) {
      const acc = accounts.get(accountId);
      if (!acc || acc.user_id !== userId) return null;
      return { id: acc.id, currency: acc.currency };
    },

    async verifyStrategyOwnership(strategyId, userId) {
      const strat = strategies.get(strategyId);
      if (!strat || strat.user_id !== userId || strat.deleted_at) return null;
      return { id: strat.id };
    },

    async createTrade(userId, data) {
      if (data.externalTransactionId) {
        for (const existing of trades.values()) {
          if (
            existing.account_id === data.accountId &&
            existing.external_transaction_id === data.externalTransactionId
          ) {
            throw new AppError('Duplicate imported trade for this account.', {
              statusCode: 409,
              code: 'DUPLICATE_IMPORT',
            });
          }
        }
      }

      const now = new Date().toISOString();
      const row = {
        id: crypto.randomUUID(),
        user_id: userId,
        account_id: data.accountId,
        strategy_id: data.strategyId,
        broker_connection_id: null,
        source: data.source,
        external_transaction_id: data.externalTransactionId,
        trade_date: data.tradeDate,
        opened_at: data.openedAt,
        closed_at: data.closedAt,
        pair: data.pair,
        position: data.position,
        status: data.status,
        net_result: data.netResult,
        outcome: data.outcome,
        r_multiple: data.rMultiple ?? null,
        entry_price: data.entryPrice,
        exit_price: data.exitPrice,
        lot_size: data.lotSize,
        stop_loss: data.stopLoss,
        take_profit: data.takeProfit,
        commission: data.commission,
        swap: data.swap,
        trading_session: data.tradingSession,
        trade_grade: data.tradeGrade,
        notes: data.notes,
        created_at: now,
        updated_at: now,
      };
      trades.set(row.id, row);
      return { id: row.id };
    },

    async findAllByUser(userId, filters) {
      const matched = [];
      for (const t of trades.values()) {
        if (t.user_id !== userId) continue;
        if (filters.accountId && t.account_id !== filters.accountId) continue;
        if (filters.strategyId && t.strategy_id !== filters.strategyId) continue;
        if (filters.dateFrom && t.trade_date < filters.dateFrom) continue;
        if (filters.dateTo && t.trade_date > filters.dateTo) continue;
        if (filters.pair && t.pair !== filters.pair) continue;
        if (filters.position && t.position !== filters.position) continue;
        if (filters.status && t.status !== filters.status) continue;
        if (filters.outcome && t.outcome !== filters.outcome) continue;
        if (filters.tradingSession && t.trading_session !== filters.tradingSession) continue;
        if (filters.tradeGrade && t.trade_grade !== filters.tradeGrade) continue;

        const psych = psychology.get(t.id);
        if (filters.planCompliance !== undefined && psych?.plan_compliance !== filters.planCompliance) {
          continue;
        }
        if (filters.emotion) {
          const allEmotions = [
            ...(psych?.emotions_before || []),
            ...(psych?.emotions_during || []),
            ...(psych?.emotions_after || []),
          ];
          if (!allEmotions.includes(filters.emotion)) continue;
        }
        if (filters.search) {
          const q = filters.search.toLowerCase();
          const stratName = t.strategy_id ? (strategies.get(t.strategy_id)?.name || '').toLowerCase() : '';
          if (
            !t.pair.toLowerCase().includes(q) &&
            !(t.notes || '').toLowerCase().includes(q) &&
            !stratName.includes(q)
          ) {
            continue;
          }
        }
        matched.push(hydrateTrade(t));
      }

      const start = (filters.page - 1) * filters.limit;
      return {
        rows: matched.slice(start, start + filters.limit),
        total: matched.length,
      };
    },

    async findByIdAndUser(tradeId, userId) {
      const t = trades.get(tradeId);
      if (!t || t.user_id !== userId) return null;
      return hydrateTrade(t);
    },

    async updateByIdAndUser(tradeId, userId, updates) {
      const t = trades.get(tradeId);
      if (!t || t.user_id !== userId) return null;
      if (updates.accountId !== undefined) t.account_id = updates.accountId;
      if (updates.strategyId !== undefined) t.strategy_id = updates.strategyId;
      if (updates.tradeDate !== undefined) t.trade_date = updates.tradeDate;
      if (updates.openedAt !== undefined) t.opened_at = updates.openedAt;
      if (updates.closedAt !== undefined) t.closed_at = updates.closedAt;
      if (updates.pair !== undefined) t.pair = updates.pair;
      if (updates.position !== undefined) t.position = updates.position;
      if (updates.status !== undefined) t.status = updates.status;
      if (updates.netResult !== undefined) t.net_result = updates.netResult;
      if (updates.outcome !== undefined) t.outcome = updates.outcome;
      if (updates.rMultiple !== undefined) t.r_multiple = updates.rMultiple;
      if (updates.entryPrice !== undefined) t.entry_price = updates.entryPrice;
      if (updates.exitPrice !== undefined) t.exit_price = updates.exitPrice;
      if (updates.lotSize !== undefined) t.lot_size = updates.lotSize;
      if (updates.stopLoss !== undefined) t.stop_loss = updates.stopLoss;
      if (updates.takeProfit !== undefined) t.take_profit = updates.takeProfit;
      if (updates.commission !== undefined) t.commission = updates.commission;
      if (updates.swap !== undefined) t.swap = updates.swap;
      if (updates.tradingSession !== undefined) t.trading_session = updates.tradingSession;
      if (updates.tradeGrade !== undefined) t.trade_grade = updates.tradeGrade;
      if (updates.notes !== undefined) t.notes = updates.notes;
      t.updated_at = new Date().toISOString();
      return hydrateTrade(t);
    },

    async deleteByIdAndUser(tradeId, userId) {
      const t = trades.get(tradeId);
      if (!t || t.user_id !== userId) return null;
      const storageKeys = [];
      for (const [sid, s] of screenshots.entries()) {
        if (s.trade_id === tradeId && s.user_id === userId) {
          storageKeys.push(s.storage_key);
          screenshots.delete(sid);
        }
      }
      psychology.delete(tradeId);
      trades.delete(tradeId);
      return { deletedId: tradeId, storageKeys };
    },

    async upsertPsychology(tradeId, userId, psych) {
      const now = new Date().toISOString();
      const existing = psychology.get(tradeId);
      const row = {
        id: existing?.id || crypto.randomUUID(),
        user_id: userId,
        trade_id: tradeId,
        emotions_before: psych.emotionsBefore,
        emotions_during: psych.emotionsDuring,
        emotions_after: psych.emotionsAfter,
        entry_confidence: psych.entryConfidence,
        mistakes: psych.mistakes,
        plan_compliance: psych.planCompliance,
        lessons_learned: psych.lessonsLearned,
        notes: psych.notes,
        updated_at: now,
      };
      psychology.set(tradeId, row);
      return row;
    },

    async insertScreenshots(userId, tradeId, items) {
      const inserted = [];
      for (const item of items) {
        const row = {
          id: crypto.randomUUID(),
          user_id: userId,
          trade_id: tradeId,
          category: item.category,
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

    async listScreenshotsByTradeAndUser(tradeId, userId) {
      return [...screenshots.values()].filter(
        (s) => s.trade_id === tradeId && s.user_id === userId
      );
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
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          const buf = Buffer.concat(chunks);
          const contentType = res.headers['content-type'] || '';
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body: contentType.includes('application/json') && buf.length ? JSON.parse(buf.toString('utf8')) : buf,
          });
        });
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

function sendMultipartUpload(server, { path: reqPath, headers = {}, fieldName = 'screenshots', filename, mimeType, fileBuffer, fields = {} }) {
  return new Promise((resolve, reject) => {
    const { port } = server.address();
    const boundary = `----FormBoundary${crypto.randomBytes(8).toString('hex')}`;
    const parts = [];

    for (const [key, val] of Object.entries(fields)) {
      parts.push(
        Buffer.from(
          `--${boundary}\r\nContent-Disposition: form-data; name="${key}"\r\n\r\n${val}\r\n`
        )
      );
    }

    parts.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${fieldName}"; filename="${filename}"\r\nContent-Type: ${mimeType}\r\n\r\n`
      )
    );
    parts.push(fileBuffer);
    parts.push(Buffer.from(`\r\n--${boundary}--\r\n`));

    const bodyBuffer = Buffer.concat(parts);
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
          resolve({
            status: res.statusCode,
            body: raw ? JSON.parse(raw) : null,
          });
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

describe('Trade Management, Psychology & Screenshots (/api/trades & /api/screenshots)', () => {
  it('supports manual trades without optional technical fields (BR-005/006), outcome classification (BR-007..010), filtering, duplication, and BR-018', async () => {
    const userA = crypto.randomUUID();
    const userB = crypto.randomUUID();
    const accountA = crypto.randomUUID();
    const accountB = crypto.randomUUID();
    const strategyA = crypto.randomUUID();

    const accounts = new Map([
      [accountA, { id: accountA, user_id: userA, name: 'Live USD', currency: 'USD' }],
      [accountB, { id: accountB, user_id: userB, name: 'Other Account', currency: 'EUR' }],
    ]);
    const strategies = new Map([
      [strategyA, { id: strategyA, user_id: userA, name: 'Breakout', deleted_at: null }],
    ]);

    const tradesRepo = createInMemoryTradesRepository({ accounts, strategies });
    const app = createApp({
      getJwtSecret: () => TEST_JWT_SECRET,
      tradesRepository: tradesRepo,
      rateLimitEnabled: false,
    });
    const server = app.listen(0);

    const tokenA = signToken(userA);
    const tokenB = signToken(userB);

    try {
      // 1. Manual trade entry WITHOUT entryPrice, exitPrice, or lotSize (BR-005 & BR-006)
      const winTradeRes = await sendJsonRequest(server, {
        method: 'POST',
        path: '/api/trades',
        headers: { Authorization: `Bearer ${tokenA}` },
        body: {
          accountId: accountA,
          strategyId: strategyA,
          tradeDate: '2026-11-28',
          pair: 'eur/usd',
          position: 'buy',
          netResult: '250.50',
          tradingSession: 'london',
          psychology: {
            preTradeEmotion: 'Calm',
            duringTradeEmotion: 'Focused',
            postTradeEmotion: 'Satisfied',
            entryConfidence: 8,
            planCompliance: true,
          },
        },
      });
      assert.equal(winTradeRes.status, 201);
      const winTrade = winTradeRes.body.data.trade;
      assert.equal(winTrade.outcome, 'WIN');
      assert.equal(winTrade.tradeStatus, 'CLOSED');
      assert.equal(winTrade.currency, 'USD');
      assert.equal(winTrade.pair, 'EUR/USD');
      assert.equal(winTrade.entryPrice, null);
      assert.equal(winTrade.exitPrice, null);
      assert.equal(winTrade.lotSize, null);
      assert.equal(winTrade.psychology.planCompliance, true);
      assert.deepEqual(winTrade.psychology.emotionsBefore, ['Calm']);

      // 2. Loss, break-even, and open (pending) trades
      const lossRes = await sendJsonRequest(server, {
        method: 'POST',
        path: '/api/trades',
        headers: { Authorization: `Bearer ${tokenA}` },
        body: {
          accountId: accountA,
          tradeDate: '2026-11-28',
          pair: 'GBP/USD',
          position: 'SELL',
          netResult: -100,
        },
      });
      assert.equal(lossRes.body.data.trade.outcome, 'LOSS');

      const beRes = await sendJsonRequest(server, {
        method: 'POST',
        path: '/api/trades',
        headers: { Authorization: `Bearer ${tokenA}` },
        body: {
          accountId: accountA,
          tradeDate: '2026-11-28',
          pair: 'USD/JPY',
          position: 'BUY',
          netResult: 0,
        },
      });
      assert.equal(beRes.body.data.trade.outcome, 'BREAK_EVEN');

      const openRes = await sendJsonRequest(server, {
        method: 'POST',
        path: '/api/trades',
        headers: { Authorization: `Bearer ${tokenA}` },
        body: {
          accountId: accountA,
          tradeDate: '2026-11-28',
          pair: 'AUD/USD',
          position: 'BUY',
          status: 'OPEN',
        },
      });
      assert.equal(openRes.status, 201);
      assert.equal(openRes.body.data.trade.outcome, 'PENDING');
      assert.equal(openRes.body.data.trade.netResult, null);

      // Closing an OPEN trade without netResult fails; closing with positive netResult becomes WIN
      const badClose = await sendJsonRequest(server, {
        method: 'PATCH',
        path: `/api/trades/${openRes.body.data.trade.id}`,
        headers: { Authorization: `Bearer ${tokenA}` },
        body: { status: 'CLOSED' },
      });
      assert.equal(badClose.status, 400);

      const goodClose = await sendJsonRequest(server, {
        method: 'PATCH',
        path: `/api/trades/${openRes.body.data.trade.id}`,
        headers: { Authorization: `Bearer ${tokenA}` },
        body: { status: 'CLOSED', netResult: 75 },
      });
      assert.equal(goodClose.status, 200);
      assert.equal(goodClose.body.data.trade.outcome, 'WIN');

      // 3. Cannot record trade into User B's account (BR-020)
      const crossAccount = await sendJsonRequest(server, {
        method: 'POST',
        path: '/api/trades',
        headers: { Authorization: `Bearer ${tokenA}` },
        body: {
          accountId: accountB,
          tradeDate: '2026-11-28',
          pair: 'EUR/USD',
          position: 'BUY',
          netResult: 50,
        },
      });
      assert.equal(crossAccount.status, 404);

      // User B cannot view User A's trade
      const crossRead = await sendJsonRequest(server, {
        path: `/api/trades/${winTrade.id}`,
        headers: { Authorization: `Bearer ${tokenB}` },
      });
      assert.equal(crossRead.status, 404);

      // 4. Duplicate imported trade prevention (BR-018)
      const import1 = await sendJsonRequest(server, {
        method: 'POST',
        path: '/api/trades',
        headers: { Authorization: `Bearer ${tokenA}` },
        body: {
          accountId: accountA,
          source: 'IMPORT',
          externalTransactionId: 'MT5-998877',
          tradeDate: '2026-11-28',
          pair: 'EUR/USD',
          position: 'BUY',
          netResult: 40,
        },
      });
      assert.equal(import1.status, 201);

      const importDup = await sendJsonRequest(server, {
        method: 'POST',
        path: '/api/trades',
        headers: { Authorization: `Bearer ${tokenA}` },
        body: {
          accountId: accountA,
          source: 'IMPORT',
          externalTransactionId: 'MT5-998877',
          tradeDate: '2026-11-28',
          pair: 'EUR/USD',
          position: 'BUY',
          netResult: 40,
        },
      });
      assert.equal(importDup.status, 409);
      assert.equal(importDup.body.error.code, 'DUPLICATE_IMPORT');

      // 5. Combinable filters (startDate/endDate/tradeStatus) + pagination + trade duplication
      const filtered = await sendJsonRequest(server, {
        path: '/api/v1/trades?startDate=2026-11-01&endDate=2026-11-30&tradeStatus=CLOSED&outcome=WIN&planCompliance=true&emotion=Calm',
        headers: { Authorization: `Bearer ${tokenA}` },
      });
      assert.equal(filtered.status, 200);
      assert.equal(filtered.body.data.trades.length, 1);
      assert.equal(filtered.body.data.trades[0].id, winTrade.id);

      const dupTrade = await sendJsonRequest(server, {
        method: 'POST',
        path: `/api/trades/${winTrade.id}/duplicate`,
        headers: { Authorization: `Bearer ${tokenA}` },
      });
      assert.equal(dupTrade.status, 201);
      assert.notEqual(dupTrade.body.data.trade.id, winTrade.id);
      assert.equal(dupTrade.body.data.trade.psychology.entryConfidence, 8);

      // 6. Strategy deletion preserves historical trades (BR-014 simulation)
      strategies.get(strategyA).deleted_at = new Date().toISOString();
      winTradeRes.body.data.trade.strategy_id = null;
      const tradeAfterStrategyDelete = await sendJsonRequest(server, {
        path: `/api/trades/${winTrade.id}`,
        headers: { Authorization: `Bearer ${tokenA}` },
      });
      assert.equal(tradeAfterStrategyDelete.status, 200);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('handles secure screenshot uploads (magic-byte check), authenticated streaming, trade edit preservation (BR-016), and deletion', async () => {
    const tmpUploadRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'fj-uploads-'));
    const storageService = createLocalStorageProvider({ rootDir: tmpUploadRoot });

    const userA = crypto.randomUUID();
    const userB = crypto.randomUUID();
    const accountA = crypto.randomUUID();

    const accounts = new Map([
      [accountA, { id: accountA, user_id: userA, name: 'Live USD', currency: 'USD' }],
    ]);
    const strategies = new Map();
    const tradesRepo = createInMemoryTradesRepository({ accounts, strategies });

    const app = createApp({
      getJwtSecret: () => TEST_JWT_SECRET,
      tradesRepository: tradesRepo,
      storageService,
      rateLimitEnabled: false,
    });
    const server = app.listen(0);

    const tokenA = signToken(userA);
    const tokenB = signToken(userB);

    try {
      const tradeRes = await sendJsonRequest(server, {
        method: 'POST',
        path: '/api/trades',
        headers: { Authorization: `Bearer ${tokenA}` },
        body: {
          accountId: accountA,
          tradeDate: '2026-11-28',
          pair: 'EUR/USD',
          position: 'BUY',
          netResult: 120,
        },
      });
      const tradeId = tradeRes.body.data.trade.id;

      // 1. Reject disguised non-image file (e.g., HTML claiming image/png)
      const fakePng = await sendMultipartUpload(server, {
        path: `/api/trades/${tradeId}/screenshots`,
        headers: { Authorization: `Bearer ${tokenA}` },
        filename: '../../evil.png',
        mimeType: 'image/png',
        fileBuffer: Buffer.from('<html><script>alert(1)</script></html>'),
      });
      assert.equal(fakePng.status, 400);
      assert.equal(fakePng.body.error.code, 'INVALID_FILE_SIGNATURE');

      // 2. Upload valid PNG screenshot with category
      const uploadRes = await sendMultipartUpload(server, {
        path: `/api/trades/${tradeId}/screenshots`,
        headers: { Authorization: `Bearer ${tokenA}` },
        filename: 'setup.png',
        mimeType: 'image/png',
        fileBuffer: SAMPLE_PNG,
        fields: { category: 'BEFORE_ENTRY', caption: '4H supply zone' },
      });
      assert.equal(uploadRes.status, 201);
      assert.equal(uploadRes.body.data.screenshots.length, 1);
      const screenshot = uploadRes.body.data.screenshots[0];
      assert.equal(screenshot.category, 'BEFORE_ENTRY');
      assert.equal(screenshot.caption, '4H supply zone');

      // 3. Editing trade details does NOT remove existing screenshots (Section 4.6)
      const editRes = await sendJsonRequest(server, {
        method: 'PATCH',
        path: `/api/trades/${tradeId}`,
        headers: { Authorization: `Bearer ${tokenA}` },
        body: { notes: 'Updated reflection notes' },
      });
      assert.equal(editRes.status, 200);
      assert.equal(editRes.body.data.trade.screenshots.length, 1);

      // 4. User B cannot access User A's screenshot file
      const forbiddenFile = await sendJsonRequest(server, {
        path: `/api/screenshots/${screenshot.id}/file`,
        headers: { Authorization: `Bearer ${tokenB}` },
      });
      assert.equal(forbiddenFile.status, 404);

      // 5. User A can stream the screenshot file with nosniff header
      const ownFile = await sendJsonRequest(server, {
        path: `/api/screenshots/${screenshot.id}/file`,
        headers: { Authorization: `Bearer ${tokenA}` },
      });
      assert.equal(ownFile.status, 200);
      assert.equal(ownFile.headers['content-type'], 'image/png');
      assert.equal(ownFile.headers['x-content-type-options'], 'nosniff');
      assert.deepEqual(ownFile.body, SAMPLE_PNG);

      // 6. Delete screenshot via nested trade route removes DB record and file on disk
      const delRes = await sendJsonRequest(server, {
        method: 'DELETE',
        path: `/api/trades/${tradeId}/screenshots/${screenshot.id}`,
        headers: { Authorization: `Bearer ${tokenA}` },
      });
      assert.equal(delRes.status, 200);

      const missingAfterDelete = await sendJsonRequest(server, {
        path: `/api/screenshots/${screenshot.id}/file`,
        headers: { Authorization: `Bearer ${tokenA}` },
      });
      assert.equal(missingAfterDelete.status, 404);
    } finally {
      await new Promise((resolve) => server.close(resolve));
      await fs.rm(tmpUploadRoot, { recursive: true, force: true });
    }
  });

  it('supports BE drift, MISSED trades, Win/Loss auto-sign, multi-account copy logging, rMultiple, and 0-100 confidence', async () => {
    const userA = crypto.randomUUID();
    const acc1 = crypto.randomUUID();
    const acc2 = crypto.randomUUID();

    const accounts = new Map([
      [acc1, { id: acc1, user_id: userA, name: 'Live USD', currency: 'USD' }],
      [acc2, { id: acc2, user_id: userA, name: 'FTMO 100k', currency: 'USD' }],
    ]);
    const tradesRepo = createInMemoryTradesRepository({ accounts, strategies: new Map() });

    const app = createApp({
      getJwtSecret: () => TEST_JWT_SECRET,
      tradesRepository: tradesRepo,
      rateLimitEnabled: false,
    });
    const server = app.listen(0);
    const tokenA = signToken(userA);

    try {
      // 1. Multi-account copy trade with WIN auto-sign, rMultiple, NY_AM, S grade, confidence 85
      const copyRes = await sendJsonRequest(server, {
        method: 'POST',
        path: '/api/trades',
        headers: { Authorization: `Bearer ${tokenA}` },
        body: {
          accountIds: [acc1, acc2],
          tradeDate: '2026-11-29',
          pair: 'XAUUSD',
          position: 'BUY',
          outcome: 'WIN',
          netResult: -250,
          rMultiple: 2.5,
          tradingSession: 'NY_AM',
          tradeGrade: 'S',
          psychology: {
            emotionsBefore: ['Disciplined', 'Focused'],
            entryConfidence: 85,
            planCompliance: true,
          },
        },
      });
      assert.equal(copyRes.status, 201);
      assert.equal(copyRes.body.data.trades.length, 2);
      assert.equal(copyRes.body.data.trades[0].netResult, '250.00');
      assert.equal(copyRes.body.data.trades[0].rMultiple, '2.50');
      assert.equal(copyRes.body.data.trades[0].tradingSession, 'NY_AM');
      assert.equal(copyRes.body.data.trades[0].tradeGrade, 'S');
      assert.equal(copyRes.body.data.trades[0].psychology.entryConfidence, 85);

      // 2. LOSS auto-sign from positive typed amount
      const lossRes = await sendJsonRequest(server, {
        method: 'POST',
        path: '/api/trades',
        headers: { Authorization: `Bearer ${tokenA}` },
        body: {
          accountId: acc1,
          tradeDate: '2026-11-29',
          pair: 'EURUSD',
          position: 'SELL',
          outcome: 'LOSS',
          netResult: 120,
        },
      });
      assert.equal(lossRes.status, 201);
      assert.equal(lossRes.body.data.trade.outcome, 'LOSS');
      assert.equal(lossRes.body.data.trade.netResult, '-120.00');

      // 3. BREAK_EVEN with positive/negative BE Drift
      const beDriftRes = await sendJsonRequest(server, {
        method: 'POST',
        path: '/api/trades',
        headers: { Authorization: `Bearer ${tokenA}` },
        body: {
          accountId: acc1,
          tradeDate: '2026-11-29',
          pair: 'US30',
          position: 'BUY',
          outcome: 'BREAK_EVEN',
          netResult: -2.4,
        },
      });
      assert.equal(beDriftRes.status, 201);
      assert.equal(beDriftRes.body.data.trade.outcome, 'BREAK_EVEN');
      assert.equal(beDriftRes.body.data.trade.netResult, '-2.40');

      // 4. MISSED trade stored with $0.00 and MISSED outcome
      const missedRes = await sendJsonRequest(server, {
        method: 'POST',
        path: '/api/trades',
        headers: { Authorization: `Bearer ${tokenA}` },
        body: {
          accountId: acc1,
          tradeDate: '2026-11-29',
          pair: 'BTCUSDT',
          position: 'BUY',
          outcome: 'MISSED',
        },
      });
      assert.equal(missedRes.status, 201);
      assert.equal(missedRes.body.data.trade.outcome, 'MISSED');
      assert.equal(missedRes.body.data.trade.netResult, '0.00');
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
