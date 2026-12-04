import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';

const TEST_JWT_SECRET = 'test_jwt_secret_key_that_is_at_least_32_chars_long';

function createInMemoryStrategiesRepository() {
  const strategies = new Map();
  const mockTradeStats = new Map(); // strategyId -> { total_closed_trades, winning_trades, losing_trades, break_even_trades, gross_profit, gross_loss, net_profit_loss }

  function hydrate(row) {
    const stats = mockTradeStats.get(row.id) || {
      total_closed_trades: 0,
      winning_trades: 0,
      losing_trades: 0,
      break_even_trades: 0,
      gross_profit: '0',
      gross_loss: '0',
      net_profit_loss: '0',
    };
    return { ...row, ...stats };
  }

  return {
    mockTradeStats,

    async createStrategy(userId, input) {
      const now = new Date().toISOString();
      const row = {
        id: crypto.randomUUID(),
        user_id: userId,
        name: input.name,
        description: input.description,
        trading_rules: input.tradingRules,
        entry_conditions: input.entryConditions,
        exit_conditions: input.exitConditions,
        risk_management_rules: input.riskManagementRules,
        applicable_pairs: input.applicablePairs,
        applicable_sessions: input.applicableSessions,
        status: input.status,
        deleted_at: null,
        created_at: now,
        updated_at: now,
      };
      strategies.set(row.id, row);
      return hydrate(row);
    },

    async findAllByUser(userId, filters = {}) {
      const results = [];
      for (const row of strategies.values()) {
        if (row.user_id !== userId) continue;
        if (!filters.includeDeleted && row.deleted_at) continue;
        if (filters.status && row.status !== filters.status) continue;
        results.push(hydrate(row));
      }
      return results;
    },

    async findByIdAndUser(strategyId, userId) {
      const row = strategies.get(strategyId);
      if (!row || row.user_id !== userId || row.deleted_at) return null;
      return hydrate(row);
    },

    async updateByIdAndUser(strategyId, userId, updates) {
      const row = strategies.get(strategyId);
      if (!row || row.user_id !== userId || row.deleted_at) return null;
      if (updates.name !== undefined) row.name = updates.name;
      if (updates.description !== undefined) row.description = updates.description;
      if (updates.tradingRules !== undefined) row.trading_rules = updates.tradingRules;
      if (updates.entryConditions !== undefined) row.entry_conditions = updates.entryConditions;
      if (updates.exitConditions !== undefined) row.exit_conditions = updates.exitConditions;
      if (updates.riskManagementRules !== undefined) row.risk_management_rules = updates.riskManagementRules;
      if (updates.applicablePairs !== undefined) row.applicable_pairs = updates.applicablePairs;
      if (updates.applicableSessions !== undefined) row.applicable_sessions = updates.applicableSessions;
      if (updates.status !== undefined) row.status = updates.status;
      row.updated_at = new Date().toISOString();
      return hydrate(row);
    },

    async deleteByIdAndUser(strategyId, userId) {
      const row = strategies.get(strategyId);
      if (!row || row.user_id !== userId || row.deleted_at) return null;
      row.deleted_at = new Date().toISOString();
      row.status = 'ARCHIVED';
      return { id: strategyId };
    },
  };
}

function sendRequest(server, { method = 'GET', path, headers = {}, body = null }) {
  return new Promise((resolve, reject) => {
    const { port } = server.address();
    const payload = body ? JSON.stringify(body) : null;
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path,
        method,
        headers: {
          ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}),
          ...headers,
        },
      },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => {
          raw += chunk;
        });
        res.on('end', () => {
          resolve({
            status: res.statusCode,
            body: raw ? JSON.parse(raw) : null,
          });
        });
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

function signToken(userId) {
  return jwt.sign({ email: 'trader@example.com', role: 'TRADER' }, TEST_JWT_SECRET, {
    subject: userId,
    expiresIn: '15m',
  });
}

describe('Trading Strategies Module (/api/strategies & /api/v1/strategies)', () => {
  it('supports profile-owned strategy CRUD, analytics calculation, archiving, and cross-user isolation (BR-004, BR-020)', async () => {
    const repo = createInMemoryStrategiesRepository();
    const app = createApp({
      getJwtSecret: () => TEST_JWT_SECRET,
      strategiesRepository: repo,
      rateLimitEnabled: false,
    });
    const server = app.listen(0);

    const userA = crypto.randomUUID();
    const userB = crypto.randomUUID();
    const tokenA = signToken(userA);
    const tokenB = signToken(userB);

    try {
      // Unauthenticated blocked
      const unauth = await sendRequest(server, { path: '/api/strategies' });
      assert.equal(unauth.status, 401);

      // User A creates a strategy
      const createRes = await sendRequest(server, {
        method: 'POST',
        path: '/api/strategies',
        headers: { Authorization: `Bearer ${tokenA}` },
        body: {
          name: 'London Breakout',
          description: 'Range breakout at London open',
          applicablePairs: ['eur/usd', 'GBP/USD'],
          applicableSessions: ['london', 'overlap', 'ny_am', 'asia', 'no_session'],
        },
      });
      assert.equal(createRes.status, 201);
      const strategyId = createRes.body.data.strategy.id;
      assert.deepEqual(createRes.body.data.strategy.applicablePairs, ['EUR/USD', 'GBP/USD']);
      assert.deepEqual(createRes.body.data.strategy.applicableSessions, [
        'LONDON',
        'OVERLAP',
        'NY_AM',
        'ASIA',
        'NO_SESSION',
      ]);
      assert.equal(createRes.body.data.strategy.analytics.winRate, null);
      assert.equal(createRes.body.data.strategy.analytics.profitFactor, null);

      // Simulate closed trades across accounts for this strategy
      repo.mockTradeStats.set(strategyId, {
        total_closed_trades: 3,
        winning_trades: 2,
        losing_trades: 1,
        break_even_trades: 0,
        gross_profit: '450.0000',
        gross_loss: '150.0000',
        net_profit_loss: '300.0000',
      });

      const getRes = await sendRequest(server, {
        path: `/api/v1/strategies/${strategyId}`,
        headers: { Authorization: `Bearer ${tokenA}` },
      });
      assert.equal(getRes.status, 200);
      assert.equal(getRes.body.data.strategy.analytics.totalTrades, 3);
      assert.equal(getRes.body.data.strategy.analytics.winRate, '66.67');
      assert.equal(getRes.body.data.strategy.analytics.profitFactor, '3.00');
      assert.equal(getRes.body.data.strategy.analytics.averageWin, '225.00');
      assert.equal(getRes.body.data.strategy.analytics.averageLoss, '150.00');
      assert.equal(getRes.body.data.strategy.analytics.netProfitLoss, '300.00');

      // User B cannot view, update, archive, or delete User A's strategy
      const getB = await sendRequest(server, {
        path: `/api/strategies/${strategyId}`,
        headers: { Authorization: `Bearer ${tokenB}` },
      });
      assert.equal(getB.status, 404);

      const deleteB = await sendRequest(server, {
        method: 'DELETE',
        path: `/api/strategies/${strategyId}`,
        headers: { Authorization: `Bearer ${tokenB}` },
      });
      assert.equal(deleteB.status, 404);

      // Archive strategy
      const archiveRes = await sendRequest(server, {
        method: 'POST',
        path: `/api/strategies/${strategyId}/archive`,
        headers: { Authorization: `Bearer ${tokenA}` },
      });
      assert.equal(archiveRes.status, 200);
      assert.equal(archiveRes.body.data.strategy.status, 'ARCHIVED');

      // Filter by status=ACTIVE returns 0
      const activeList = await sendRequest(server, {
        path: '/api/strategies?status=ACTIVE',
        headers: { Authorization: `Bearer ${tokenA}` },
      });
      assert.equal(activeList.status, 200);
      assert.equal(activeList.body.data.strategies.length, 0);

      // Soft-delete strategy: excluded by default, visible with includeDeleted=true
      const delRes = await sendRequest(server, {
        method: 'DELETE',
        path: `/api/strategies/${strategyId}`,
        headers: { Authorization: `Bearer ${tokenA}` },
      });
      assert.equal(delRes.status, 200);
      assert.equal(delRes.body.data.deletedId, strategyId);

      const defaultList = await sendRequest(server, {
        path: '/api/strategies',
        headers: { Authorization: `Bearer ${tokenA}` },
      });
      assert.equal(defaultList.body.data.strategies.length, 0);

      const withDeletedList = await sendRequest(server, {
        path: '/api/strategies?includeDeleted=true',
        headers: { Authorization: `Bearer ${tokenA}` },
      });
      assert.equal(withDeletedList.body.data.strategies.length, 1);
      assert.ok(withDeletedList.body.data.strategies[0].deletedAt);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
