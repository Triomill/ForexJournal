import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { PGlite } from '@electric-sql/pglite';
import { env } from './env.js';

const { Pool } = pg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKEND_ROOT = path.resolve(__dirname, '../..');

function resolveSslConfig(databaseUrl, nodeEnv, explicitSsl) {
  if (explicitSsl === 'false') {
    return false;
  }

  const urlRequiresSsl =
    typeof databaseUrl === 'string' &&
    (databaseUrl.includes('sslmode=require') ||
      databaseUrl.includes('neon.tech') ||
      databaseUrl.includes('supabase.co'));

  if (explicitSsl === 'true' || nodeEnv === 'production' || urlRequiresSsl) {
    return { rejectUnauthorized: false };
  }

  return false;
}

function isPostgresUrl(url) {
  return typeof url === 'string' && (url.startsWith('postgres://') || url.startsWith('postgresql://'));
}

function resolvePgliteDataDir(databaseUrl) {
  if (!databaseUrl) {
    return path.join(BACKEND_ROOT, 'data', 'pgdata');
  }
  if (databaseUrl.startsWith('pglite://')) {
    const target = databaseUrl.slice('pglite://'.length).trim();
    if (!target || target === 'memory') {
      return undefined;
    }
    return path.isAbsolute(target) ? target : path.resolve(BACKEND_ROOT, target);
  }
  return path.join(BACKEND_ROOT, 'data', 'pgdata');
}

function isMultiStatementSql(sql) {
  // Strip SQL comments and string/dollar-quoted blocks before checking for multiple semicolons
  const stripped = sql
    .replace(/--.*$/gm, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\$\$[\s\S]*?\$\$/g, '$$block$$')
    .replace(/'(?:''|[^'])*'/g, "''");

  const statements = stripped
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean);

  return statements.length > 1;
}

/**
 * Wraps an embedded PGlite instance with a pg.Pool-compatible interface
 * (.query, .connect -> { query, release }, .end, .on) for lightweight local development.
 */
export function createPglitePool(dataDir) {
  if (dataDir) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  let dbInstance = null;
  let initPromise = null;
  let lockChain = Promise.resolve();

  async function ensureReady() {
    if (dbInstance) return dbInstance;
    if (!initPromise) {
      initPromise = PGlite.create(dataDir).then((instance) => {
        dbInstance = instance;
        return instance;
      });
    }
    return initPromise;
  }

  function acquireLock() {
    let releaseCurrent;
    const nextLock = new Promise((resolve) => {
      releaseCurrent = resolve;
    });
    const waitForPrev = lockChain;
    lockChain = waitForPrev.then(() => nextLock);
    return waitForPrev.then(() => releaseCurrent);
  }

  async function runQuery(db, text, params = []) {
    if ((!params || params.length === 0) && isMultiStatementSql(text)) {
      const results = await db.exec(text);
      return results[results.length - 1] || { rows: [], rowCount: 0 };
    }
    return db.query(text, params);
  }

  return {
    isEmbeddedPglite: true,
    dataDir: dataDir || 'memory',

    on() {
      // No-op compatibility with pg.Pool event listeners
    },

    async query(text, params = []) {
      const release = await acquireLock();
      try {
        const db = await ensureReady();
        return await runQuery(db, text, params);
      } finally {
        release();
      }
    },

    async connect() {
      const releaseLock = await acquireLock();
      let released = false;
      try {
        const db = await ensureReady();
        return {
          async query(text, params = []) {
            if (released) {
              throw new Error('Cannot query on a released database client.');
            }
            return runQuery(db, text, params);
          },
          release() {
            if (!released) {
              released = true;
              releaseLock();
            }
          },
        };
      } catch (err) {
        releaseLock();
        throw err;
      }
    },

    async end() {
      if (dbInstance) {
        await dbInstance.close();
        dbInstance = null;
        initPromise = null;
      }
    },
  };
}

function createDatabasePool() {
  if (isPostgresUrl(env.databaseUrl)) {
    const pgPool = new Pool({
      connectionString: env.databaseUrl,
      max: env.dbPoolMax,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
      ssl: resolveSslConfig(env.databaseUrl, env.nodeEnv, env.dbSsl),
    });

    pgPool.on('error', (err) => {
      console.error('Unexpected PostgreSQL pool error:', err.message);
    });

    return pgPool;
  }

  // In test mode without an explicit pglite:// URL, avoid creating disk DBs unless requested
  if (env.nodeEnv === 'test' && !env.databaseUrl.startsWith('pglite://')) {
    return null;
  }

  const dataDir = resolvePgliteDataDir(env.databaseUrl);
  return createPglitePool(dataDir);
}

/**
 * Shared PostgreSQL connection pool (uses pg.Pool for postgresql:// URLs, or embedded PGlite locally).
 * Keeps PostgreSQL NUMERIC values as strings to avoid JS floating-point precision issues.
 */
export const pool = createDatabasePool();

export async function query(text, params = []) {
  if (!pool) {
    throw new Error('DATABASE_URL is not configured.');
  }
  return pool.query(text, params);
}

export async function testDatabaseConnection() {
  if (!pool) {
    return {
      configured: false,
      connected: false,
      message: 'DATABASE_URL is not configured yet.',
    };
  }

  try {
    const result = await pool.query('SELECT 1 AS ok, NOW() AS server_time');
    return {
      configured: true,
      engine: pool.isEmbeddedPglite ? 'pglite' : 'postgresql',
      connected: result.rows[0]?.ok === 1,
      serverTime: result.rows[0]?.server_time ?? null,
    };
  } catch (err) {
    return {
      configured: true,
      engine: pool.isEmbeddedPglite ? 'pglite' : 'postgresql',
      connected: false,
      message: err.message,
    };
  }
}

export async function closeDatabasePool() {
  if (pool) {
    await pool.end();
  }
}
