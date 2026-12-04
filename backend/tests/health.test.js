import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../src/app.js';

function requestJson(server, path) {
  return new Promise((resolve, reject) => {
    const { port } = server.address();
    const req = http.get(`http://127.0.0.1:${port}${path}`, (res) => {
      let body = '';
      res.on('data', (chunk) => {
        body += chunk;
      });
      res.on('end', () => {
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: JSON.parse(body),
        });
      });
    });
    req.on('error', reject);
  });
}

describe('Backend Foundation — Health & Error Handling', () => {
  it('GET /api/health returns 200 and security headers when database is connected', async () => {
    const app = createApp({
      checkDb: async () => ({
        configured: true,
        connected: true,
        serverTime: '2026-11-28T18:00:00.000Z',
      }),
    });
    const server = app.listen(0);

    try {
      const res = await requestJson(server, '/api/health');
      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.equal(res.body.data.status, 'ok');
      assert.equal(res.body.data.database.connected, true);
      assert.equal(res.headers['x-powered-by'], undefined);
      assert.ok(res.headers['x-content-type-options']);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('GET /api/health returns 503 when database is not configured or unreachable', async () => {
    const app = createApp({
      checkDb: async () => ({
        configured: false,
        connected: false,
        message: 'DATABASE_URL is not configured yet.',
      }),
    });
    const server = app.listen(0);

    try {
      const res = await requestJson(server, '/api/health');
      assert.equal(res.status, 503);
      assert.equal(res.body.success, false);
      assert.equal(res.body.data.status, 'degraded');
      assert.equal(res.body.data.database.connected, false);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('Unknown route returns standard 404 JSON error envelope', async () => {
    const app = createApp();
    const server = app.listen(0);

    try {
      const res = await requestJson(server, '/api/nonexistent');
      assert.equal(res.status, 404);
      assert.equal(res.body.success, false);
      assert.equal(res.body.error.code, 'NOT_FOUND');
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
