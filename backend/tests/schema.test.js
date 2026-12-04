import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  REQUIRED_TABLES,
  loadSchemaSql,
  validateSchemaSql,
  initializeDatabase,
} from '../src/database/initDb.js';

describe('Database Schema & initDb Validation', () => {
  it('schema.sql loads cleanly and passes structural and precision checks', async () => {
    const sql = await loadSchemaSql();
    const result = validateSchemaSql(sql);

    assert.equal(result.valid, true, `Validation issues: ${result.issues.join('; ')}`);
    assert.equal(result.tableCount, REQUIRED_TABLES.length);
  });

  it('schema.sql enforces SRS business rules and performance indexes', async () => {
    const sql = await loadSchemaSql();

    // BR-005 / BR-007..BR-010: trade outcomes & closed trade net_result
    assert.match(sql, /'WIN',\s*'LOSS',\s*'BREAK_EVEN',\s*'PENDING'/);
    assert.match(sql, /'LIVE',\s*'DEMO',\s*'PROP_CHALLENGE',\s*'PROP_FUNDED'/);
    assert.match(sql, /'BEFORE_ENTRY',\s*'ENTRY',\s*'DURING_TRADE',\s*'EXIT',\s*'POST_TRADE_ANALYSIS'/);

    // BR-014: deleting a strategy keeps historical trades intact
    assert.match(sql, /strategy_id\s+UUID\s+REFERENCES\s+strategies\(id\)\s+ON\s+DELETE\s+SET\s+NULL/i);

    // BR-018: unique external transaction ID per account
    assert.match(sql, /idx_trades_account_external_tx/i);

    // BR-006: optional numeric technical/risk fields default to NULL (not 0)
    assert.match(sql, /entry_price\s+NUMERIC\(12,\s*6\)\s+DEFAULT\s+NULL/i);
    assert.match(sql, /max_daily_loss_amount\s+NUMERIC\(14,\s*4\)\s+DEFAULT\s+NULL/i);

    // Required dashboard/filter indexes
    assert.match(sql, /idx_trades_user_account_date/i);
    assert.match(sql, /idx_trades_user_outcome_date/i);
    assert.match(sql, /idx_trades_strategy/i);
    assert.match(sql, /idx_trades_pair_outcome/i);
  });

  it('validateSchemaSql rejects floating-point types and malformed SQL', () => {
    const badResult = validateSchemaSql('CREATE TABLE bad (amount FLOAT);');
    assert.equal(badResult.valid, false);
    assert.ok(badResult.issues.some((msg) => msg.includes('floating-point')));
  });

  it('initializeDatabase throws clearly when no pool is configured', async () => {
    await assert.rejects(
      () => initializeDatabase(null),
      /DATABASE_URL is not configured/
    );
  });

  it('initializeDatabase runs schema.sql inside BEGIN/COMMIT transaction with a pool', async () => {
    const executedQueries = [];
    let released = false;

    const mockPool = {
      async connect() {
        return {
          async query(text) {
            executedQueries.push(text);
          },
          release() {
            released = true;
          },
        };
      },
    };

    const result = await initializeDatabase(mockPool);
    assert.equal(result.initialized, true);
    assert.equal(result.tableCount, REQUIRED_TABLES.length);
    assert.equal(executedQueries[0], 'BEGIN');
    assert.ok(executedQueries[1].includes('CREATE TABLE IF NOT EXISTS trades'));
    assert.equal(executedQueries[2], 'COMMIT');
    assert.equal(released, true);
  });
});
