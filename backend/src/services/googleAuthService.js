import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { AppError } from '../utils/AppError.js';

const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const GOOGLE_CERTS_ENDPOINT = 'https://www.googleapis.com/oauth2/v3/certs';
const GOOGLE_ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];

function base64UrlEncode(buf) {
  return Buffer.from(buf)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

export function createGoogleAuthService({
  clientId = '',
  clientSecret = '',
  redirectUri = '',
  frontendUrl = 'http://localhost:5173',
  fetchImpl = globalThis.fetch,
} = {}) {
  const primaryFrontend = String(frontendUrl || 'http://localhost:5173')
    .split(',')[0]
    .trim()
    .replace(/\/+$/, '');

  const resolvedRedirectUri = redirectUri || `${primaryFrontend}/api/auth/google/callback`;

  let cachedCerts = null;
  let cachedCertsExpiresAt = 0;

  function isEnabled() {
    return Boolean(clientId && clientSecret);
  }

  function assertEnabled() {
    if (!isEnabled()) {
      throw new AppError(
        'Google authentication is not configured on this server. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.',
        { statusCode: 503, code: 'GOOGLE_NOT_CONFIGURED' }
      );
    }
  }

  function createAuthorizationRequest({ state, nonce, codeVerifier }) {
    assertEnabled();
    const challenge = base64UrlEncode(crypto.createHash('sha256').update(codeVerifier).digest());

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: resolvedRedirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      nonce,
      code_challenge: challenge,
      code_challenge_method: 'S256',
      prompt: 'select_account',
    });

    return `${GOOGLE_AUTH_ENDPOINT}?${params.toString()}`;
  }

  async function fetchGoogleJwks(forceRefresh = false) {
    if (!forceRefresh && cachedCerts && Date.now() < cachedCertsExpiresAt) {
      return cachedCerts;
    }

    const res = await fetchImpl(GOOGLE_CERTS_ENDPOINT);
    if (!res.ok) {
      throw new AppError('Unable to reach Google public key endpoint.', {
        statusCode: 502,
        code: 'GOOGLE_JWKS_ERROR',
      });
    }

    const data = await res.json();
    const keys = Array.isArray(data?.keys) ? data.keys : [];
    const cacheControl = res.headers?.get?.('cache-control') || '';
    const maxAgeMatch = /max-age=(\d+)/i.exec(cacheControl);
    const maxAgeMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 300_000;

    cachedCerts = keys;
    cachedCertsExpiresAt = Date.now() + Math.max(60_000, maxAgeMs);
    return keys;
  }

  async function verifyIdToken(idToken, { expectedNonce = null } = {}) {
    if (!clientId) {
      throw new AppError('GOOGLE_CLIENT_ID is required to verify Google ID tokens.', {
        statusCode: 503,
        code: 'GOOGLE_NOT_CONFIGURED',
      });
    }
    if (!idToken || typeof idToken !== 'string') {
      throw new AppError('Google ID token is missing.', {
        statusCode: 401,
        code: 'INVALID_GOOGLE_TOKEN',
      });
    }

    const decodedHeader = jwt.decode(idToken, { complete: true });
    const kid = decodedHeader?.header?.kid;
    const alg = decodedHeader?.header?.alg;
    if (!kid || alg !== 'RS256') {
      throw new AppError('Invalid Google ID token header.', {
        statusCode: 401,
        code: 'INVALID_GOOGLE_TOKEN',
      });
    }

    let keys = await fetchGoogleJwks(false);
    let jwk = keys.find((k) => k.kid === kid);
    if (!jwk) {
      keys = await fetchGoogleJwks(true);
      jwk = keys.find((k) => k.kid === kid);
    }
    if (!jwk) {
      throw new AppError('Unable to verify Google token signature key.', {
        statusCode: 401,
        code: 'INVALID_GOOGLE_TOKEN',
      });
    }

    const publicKey = crypto.createPublicKey({ key: jwk, format: 'jwk' });
    let payload;
    try {
      payload = jwt.verify(idToken, publicKey, {
        algorithms: ['RS256'],
        audience: clientId,
        issuer: GOOGLE_ISSUERS,
      });
    } catch {
      throw new AppError('Google identity token verification failed or expired.', {
        statusCode: 401,
        code: 'INVALID_GOOGLE_TOKEN',
      });
    }

    if (expectedNonce && payload.nonce !== expectedNonce) {
      throw new AppError('Google authentication nonce mismatch.', {
        statusCode: 401,
        code: 'INVALID_GOOGLE_NONCE',
      });
    }

    if (!payload.sub || !payload.email) {
      throw new AppError('Google account did not return a verified identity and email.', {
        statusCode: 400,
        code: 'GOOGLE_PROFILE_INCOMPLETE',
      });
    }

    if (payload.email_verified !== true) {
      throw new AppError('Your Google account email must be verified with Google before signing in.', {
        statusCode: 403,
        code: 'GOOGLE_EMAIL_UNVERIFIED',
      });
    }

    return {
      sub: String(payload.sub),
      email: String(payload.email).trim().toLowerCase(),
      emailVerified: true,
      firstName: typeof payload.given_name === 'string' ? payload.given_name.trim() : '',
      lastName: typeof payload.family_name === 'string' ? payload.family_name.trim() : '',
      fullName: typeof payload.name === 'string' ? payload.name.trim() : '',
      picture: typeof payload.picture === 'string' ? payload.picture.trim() : '',
    };
  }

  async function exchangeCodeAndVerify({ code, codeVerifier, expectedNonce }) {
    assertEnabled();
    const body = new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: resolvedRedirectUri,
      grant_type: 'authorization_code',
      ...(codeVerifier ? { code_verifier: codeVerifier } : {}),
    });

    const tokenRes = await fetchImpl(GOOGLE_TOKEN_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });

    const tokenData = await tokenRes.json().catch(() => null);
    if (!tokenRes.ok || !tokenData?.id_token) {
      throw new AppError(
        tokenData?.error_description || 'Google authorization code exchange failed.',
        { statusCode: 401, code: 'GOOGLE_EXCHANGE_FAILED' }
      );
    }

    return verifyIdToken(tokenData.id_token, { expectedNonce });
  }

  return {
    isEnabled,
    getRedirectUri: () => resolvedRedirectUri,
    createAuthorizationRequest,
    exchangeCodeAndVerify,
    verifyIdToken,
  };
}
