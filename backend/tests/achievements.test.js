import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import jwt from 'jsonwebtoken';
import { createPglitePool } from '../src/config/db.js';
import { initializeDatabase } from '../src/database/initDb.js';
import { createApp } from '../src/app.js';
import { createLocalStorageProvider } from '../src/services/storageService.js';
import { createAuthRepository } from '../src/modules/auth/auth.repository.js';
import { createAccountsRepository } from '../src/modules/accounts/accounts.repository.js';
import { createTradesRepository } from '../src/modules/trades/trades.repository.js';
import { createAnalyticsRepository } from '../src/modules/analytics/analytics.repository.js';
import { createPropLedgerRepository } from '../src/modules/propFirms/propLedger.repository.js';
import { createLiveAccountsRepository } from '../src/modules/liveAccounts/liveAccounts.repository.js';
import { createAchievementsRepository } from '../src/modules/achievements/achievements.repository.js';
import { evaluateCareerAchievements } from '../src/modules/achievements/achievements.catalog.js';

const TEST_JWT_SECRET = 'test_jwt_secret_key_that_is_at_least_32_chars_long';

function signToken(userId, email = 'trophies@example.com') {
  return jwt.sign({ email, role: 'TRADER' }, TEST_JWT_SECRET, {
    subject: userId,
    expiresIn: '15m',
  });
}

function sendRequest(server, { method = 'GET', path: reqPath, headers = {}, body = null }) {
  return new Promise((resolve, reject) => {
    const { port } = server.address();
    const isBuffer = Buffer.isBuffer(body);
    const payload = isBuffer ? body : body ? JSON.stringify(body) : null;
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: reqPath,
        method,
        headers: {
          ...(payload && !isBuffer
            ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }
            : {}),
          ...headers,
        },
      },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          const buf = Buffer.concat(chunks);
          const contentType = res.headers['content-type'] || '';
          if (contentType.includes('application/json')) {
            resolve({ status: res.statusCode, json: JSON.parse(buf.toString('utf8')), buffer: buf });
          } else {
            resolve({ status: res.statusCode, buffer: buf, headers: res.headers });
          }
        });
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

function buildMultipartForm(fieldName, filename, mimeType, fileBytes) {
  const boundary = '----FXJTestBoundary123456';
  const head = Buffer.from(
    `--${boundary}\r\nContent-Disposition: form-data; name="${fieldName}"; filename="${filename}"\r\nContent-Type: ${mimeType}\r\n\r\n`,
    'utf8'
  );
  const tail = Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8');
  return {
    contentType: `multipart/form-data; boundary=${boundary}`,
    body: Buffer.concat([head, fileBytes, tail]),
  };
}

describe('Achievements & Account Integration — Unit Evaluation Tests', () => {
  it('tracks real achievements per Prop phase, Prop payout & Real withdrawal without milestone clutter', () => {
    const snapshot = {
      accounts: [
        {
          id: 'prop-1',
          name: 'FTMO 100k',
          account_type: 'PROP_FUNDED',
          broker_or_firm: 'FTMO',
          starting_balance: '100000.0000',
          target_balance: null,
          current_phase: 'FUNDED',
          phase_history: [
            { phase: 'PHASE_1', status: 'PASSED', resetCycle: 1, netProfit: '10000.00' },
            { phase: 'PHASE_2', status: 'PASSED', resetCycle: 1, netProfit: '5000.00' },
          ],
          phase2_target_amount: '5000.0000',
        },
        {
          id: 'prop-2',
          name: 'FundedNext 50k',
          account_type: 'PROP_CHALLENGE',
          broker_or_firm: 'FundedNext',
          starting_balance: '50000.0000',
          target_balance: null,
          current_phase: 'PHASE_2',
          phase_history: [
            { phase: 'PHASE_1', status: 'PASSED', resetCycle: 1, netProfit: '4000.00' },
          ],
          phase2_target_amount: '2500.0000',
        },
        {
          id: 'live-1',
          name: 'Exness Real',
          account_type: 'LIVE',
          broker_or_firm: 'Exness',
          starting_balance: '2000.0000',
          target_balance: '3000.0000',
        },
      ],
      trades: [
        {
          id: 'tr-1',
          account_id: 'live-1',
          trade_date: '2026-04-05',
          status: 'CLOSED',
          outcome: 'WIN',
          net_result: '1250.0000',
          plan_compliance: true,
        },
      ],
      cashflows: [
        {
          id: 'cf-1',
          account_id: 'live-1',
          flow_type: 'WITHDRAWAL',
          amount: '2100.0000',
          flow_date: '2026-04-06',
          method: 'USDT / Crypto',
        },
      ],
      payouts: [
        {
          id: 'po-1',
          account_id: 'prop-1',
          net_payout_amount: '2400.0000',
          fee_refund_amount: '500.0000',
          payout_date: '2026-04-10',
          payout_method: 'Rise / Bank',
          status: 'RECEIVED',
          firm_name: 'FTMO',
        },
      ],
      expenses: [{ id: 'ex-1', amount: '500.0000' }],
    };

    const result = evaluateCareerAchievements(snapshot, []);
    const badgeKeys = new Set(result.newlyUnlockedToPersist.map((b) => b.badgeKey));

    // 2-Step prop-1: 1 card for Phase 1 pass + 1 card for Phase 2 & Funded + 1 card for Payout (NO duplicate Phase 2 card)
    assert.ok(badgeKeys.has('PROP_PASS:prop-1:C1:PHASE_1'));
    assert.ok(!badgeKeys.has('PROP_PASS:prop-1:C1:PHASE_2'));
    assert.ok(badgeKeys.has('PROP_FUNDED:prop-1'));
    assert.ok(badgeKeys.has('PROP_PAYOUT:po-1'));
    assert.ok(badgeKeys.has('PROP_PASS:prop-2:C1:PHASE_1'));

    // Real account achievement (withdrawals only, zero synthetic milestone clutter)
    assert.ok(badgeKeys.has('REAL_WDR:cf-1'));
    assert.ok(!badgeKeys.has('REAL_FIRST_WIN:live-1'));
    assert.ok(!badgeKeys.has('REAL_PROFIT_1K:live-1'));
    assert.ok(!badgeKeys.has('REAL_HOUSE_MONEY:live-1'));
    assert.equal(result.trophies, undefined);

    // Verify every discovery links cleanly to an accountId
    for (const d of result.newlyUnlockedToPersist) {
      assert.ok(d.accountId, `Expected accountId on ${d.badgeKey}`);
    }

    assert.equal(result.analytics.byAccount.length, 3);
    const ftmoAcc = result.analytics.byAccount.find((a) => a.accountId === 'prop-1');
    assert.equal(ftmoAcc.cashoutTotal, 2900);
    assert.deepEqual(ftmoAcc.passedPhases, ['Phase 1', 'Phase 2']);
  });
});

describe('Achievements Per-Account Integration & Certificate Upload API (/api/achievements)', () => {
  it('syncs Prop phase & Real account milestones per account, filters by ?accountId, uploads/streams certs, and enforces BR-020', async () => {
    const dbPool = await createPglitePool();
    await initializeDatabase(dbPool);
    const tempUploadRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'fxj-ach-certs-'));
    const storageService = createLocalStorageProvider({ rootDir: tempUploadRoot });

    const userId1 = crypto.randomUUID();
    const userId2 = crypto.randomUUID();
    await dbPool.query(
      `INSERT INTO users (id, email, password_hash, display_name, role)
       VALUES ($1, 'trophy1@example.com', 'hash1', 'Trader One', 'TRADER'),
              ($2, 'trophy2@example.com', 'hash2', 'Trader Two', 'TRADER')`,
      [userId1, userId2]
    );

    const liveAccId = crypto.randomUUID();
    const propAccId = crypto.randomUUID();
    await dbPool.query(
      `INSERT INTO trading_accounts (id, user_id, name, account_type, broker_or_firm, starting_balance, target_balance, currency, status)
       VALUES ($1, $3, 'Exness Real', 'LIVE', 'Exness', 1000.0000, 1400.0000, 'USD', 'ACTIVE'),
              ($2, $3, 'FTMO 50k', 'PROP_FUNDED', 'FTMO', 50000.0000, NULL, 'USD', 'ACTIVE')`,
      [liveAccId, propAccId, userId1]
    );

    await dbPool.query(
      `INSERT INTO prop_firm_rules (account_id, user_id, prop_firm_name, current_phase, phase_history)
       VALUES ($1, $2, 'FTMO', 'FUNDED', $3::jsonb)`,
      [
        propAccId,
        userId1,
        JSON.stringify([{ phase: 'PHASE_1', status: 'PASSED', resetCycle: 1, netProfit: '5000.00' }]),
      ]
    );

    await dbPool.query(
      `INSERT INTO trades (user_id, account_id, trade_date, pair, position, status, outcome, net_result)
       VALUES ($1, $2, '2026-04-10', 'EURUSD', 'BUY', 'CLOSED', 'WIN', 500.0000)`,
      [userId1, liveAccId]
    );

    await dbPool.query(
      `INSERT INTO account_cashflows (account_id, user_id, flow_type, amount, flow_date, method)
       VALUES ($1, $2, 'WITHDRAWAL', 1100.0000, '2026-04-12', 'USDT / Crypto')`,
      [liveAccId, userId1]
    );

    const app = createApp({
      getJwtSecret: () => TEST_JWT_SECRET,
      storageService,
      authRepository: createAuthRepository(dbPool),
      accountsRepository: createAccountsRepository(dbPool),
      tradesRepository: createTradesRepository(dbPool),
      analyticsRepository: createAnalyticsRepository(dbPool),
      propLedgerRepository: createPropLedgerRepository(dbPool),
      liveAccountsRepository: createLiveAccountsRepository(dbPool),
      achievementsRepository: createAchievementsRepository(dbPool),
    });

    const server = await new Promise((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });

    try {
      const token1 = signToken(userId1, 'trophy1@example.com');
      const token2 = signToken(userId2, 'trophy2@example.com');

      const syncedRes = await sendRequest(server, {
        method: 'POST',
        path: '/api/achievements/sync',
        headers: { Authorization: `Bearer ${token1}` },
      });
      assert.equal(syncedRes.status, 200);
      // 1 live withdrawal + 1 funded 1-step graduation card = 2 cards total (no duplicate phase cards)
      assert.equal(syncedRes.json.data.achievements.length, 2);

      const liveItems = syncedRes.json.data.achievements.filter((a) => a.accountId === liveAccId);
      const propItems = syncedRes.json.data.achievements.filter((a) => a.accountId === propAccId);
      assert.equal(liveItems.length, 1);
      assert.equal(liveItems[0].category, 'REAL_WITHDRAWAL');
      assert.equal(propItems.length, 1);
      assert.equal(propItems[0].category, 'FUNDED_EARNED');

      // Query filtering by ?accountId returns only that account's achievements
      const filteredPropRes = await sendRequest(server, {
        path: `/api/achievements?accountId=${propAccId}`,
        headers: { Authorization: `Bearer ${token1}` },
      });
      assert.equal(filteredPropRes.status, 200);
      assert.equal(filteredPropRes.json.data.achievements.length, propItems.length);
      assert.ok(filteredPropRes.json.data.achievements.every((a) => a.accountId === propAccId));

      const targetAchId = propItems[0].id;

      // Upload genuine PNG certificate onto that specific Prop phase/funded achievement
      const validPngBytes = Buffer.from([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
        0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
      ]);
      const multipart = buildMultipartForm('file', 'ftmo-cert.png', 'image/png', validPngBytes);
      const uploadRes = await sendRequest(server, {
        method: 'POST',
        path: `/api/achievements/${targetAchId}/certificate`,
        headers: {
          Authorization: `Bearer ${token1}`,
          'Content-Type': multipart.contentType,
          'Content-Length': multipart.body.length,
        },
        body: multipart.body,
      });
      assert.equal(uploadRes.status, 200);
      assert.equal(uploadRes.json.data.achievement.hasCertificate, true);

      const streamRes = await sendRequest(server, {
        path: uploadRes.json.data.achievement.certificateUrl,
        headers: { Authorization: `Bearer ${token1}` },
      });
      assert.equal(streamRes.status, 200);
      assert.deepEqual(streamRes.buffer, validPngBytes);

      const crossStream = await sendRequest(server, {
        path: uploadRes.json.data.achievement.certificateUrl,
        headers: { Authorization: `Bearer ${token2}` },
      });
      assert.equal(crossStream.status, 404);
    } finally {
      await new Promise((resolve) => server.close(resolve));
      await fs.rm(tempUploadRoot, { recursive: true, force: true }).catch(() => {});
      await dbPool.close?.();
    }
  });
});
