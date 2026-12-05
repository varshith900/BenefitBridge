import { decodeProtectedHeader, importX509, jwtVerify } from 'jose';

const DEFAULT_FIREBASE_PROJECT_ID = 'benefitbridge-a5107';
const FIREBASE_PUBLIC_KEYS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const DEFAULT_KEY_CACHE_TTL_MS = 60 * 60 * 1000;
const KEY_REFRESH_COOLDOWN_MS = 30 * 1000;
const CLOCK_TOLERANCE_SECONDS = 60;

export const DEFAULT_ALLOWED_ORIGINS = [
  'https://benefitbridge-a5107.web.app',
  'https://benefitbridge-a5107.firebaseapp.com',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
];

export const RESEND_API_URL = 'https://api.resend.com/emails';

export function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function sendJson(res, statusCode, payload) {
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    return res.status(statusCode).json(payload);
  }
  if (!res.headersSent && typeof res.setHeader === 'function') {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
  }
  res.statusCode = statusCode;
  res.end(JSON.stringify(payload));
  return res;
}

export function sendBadRequest(res, error, message, details = message) {
  return sendJson(res, 400, {
    error,
    message,
    details,
  });
}

export function getAllowedOrigins() {
  const extraOrigins = String(process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  return new Set([...DEFAULT_ALLOWED_ORIGINS, ...extraOrigins]);
}

export function applyCorsHeaders(req, res) {
  const origin = req?.headers?.origin;
  const isAllowed = typeof origin === 'string' && getAllowedOrigins().has(origin);

  if (res && !res.headersSent && typeof res.setHeader === 'function') {
    if (isAllowed) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }

    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Max-Age', '86400');
  }

  return isAllowed;
}

export function handleCorsPreflight(req, res) {
  const isAllowedOrigin = applyCorsHeaders(req, res);
  if (req?.method === 'OPTIONS') {
    const origin = req.headers?.origin;
    if (origin && !isAllowedOrigin) {
      sendJson(res, 403, {
        error: 'FORBIDDEN_ORIGIN',
        message: 'Origin not allowed.',
      });
      return true;
    }
    if (typeof res.status === 'function' && typeof res.send === 'function') {
      res.status(204).send('');
      return true;
    }
    res.statusCode = 204;
    res.end();
    return true;
  }
  return false;
}

export function extractBearerToken(authHeader) {
  if (typeof authHeader !== 'string') return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const token = match[1].trim();
  return token.length > 0 ? token : null;
}

export function parseRequestBody(rawBody, maxBytes = 32 * 1024) {
  if (typeof rawBody === 'string') {
    if (Buffer.byteLength(rawBody, 'utf8') > maxBytes) {
      const err = new Error('Request payload exceeds maximum allowed size.');
      err.status = 413;
      throw err;
    }
    if (!rawBody.trim()) return null;
    return JSON.parse(rawBody);
  }
  if (rawBody !== undefined && rawBody !== null) {
    const serialized = JSON.stringify(rawBody);
    if (Buffer.byteLength(serialized, 'utf8') > maxBytes) {
      const err = new Error('Request payload exceeds maximum allowed size.');
      err.status = 413;
      throw err;
    }
  }
  return rawBody;
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeSecrets(message, secrets = []) {
  let sanitized = String(message || 'Unknown error');
  for (const secret of secrets) {
    if (typeof secret === 'string' && secret.trim().length >= 4) {
      sanitized = sanitized.split(secret.trim()).join('[REDACTED]');
    }
  }
  return sanitized;
}

function resolveFirebaseProjectId(env = process.env) {
  const defaultProjectId =
    (env.FIREBASE_PROJECT_ID || '').trim() || DEFAULT_FIREBASE_PROJECT_ID;
  const serviceAccountRaw = (env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
  if (!serviceAccountRaw) return defaultProjectId;
  try {
    const parsed = JSON.parse(serviceAccountRaw);
    if (isPlainObject(parsed) && typeof parsed.project_id === 'string' && parsed.project_id.trim()) {
      return parsed.project_id.trim();
    }
  } catch {
    // Fall back to default project ID if service account JSON is not valid
  }
  return defaultProjectId;
}

function parseMaxAgeMs(cacheControlHeader) {
  const match = String(cacheControlHeader || '').match(/max-age=(\d+)/i);
  if (!match) return DEFAULT_KEY_CACHE_TTL_MS;
  const seconds = Number(match[1]);
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : DEFAULT_KEY_CACHE_TTL_MS;
}

function createAuthError(message, code) {
  const err = new Error(message);
  err.code = code;
  return err;
}

export function createFirebaseTokenVerifier(deps = {}) {
  const fetchFn = deps.fetchFn || fetch;
  const nowFn = deps.nowFn || (() => Date.now());
  const getProjectId = deps.getProjectId || (() => resolveFirebaseProjectId());

  let cachedKeys = null;
  let cacheExpiresAt = 0;
  let lastFetchedAt = 0;
  let inFlightFetch = null;

  async function fetchPublicKeys() {
    if (inFlightFetch) return inFlightFetch;

    inFlightFetch = (async () => {
      const response = await fetchFn(FIREBASE_PUBLIC_KEYS_URL, { method: 'GET' });
      if (!response.ok) {
        throw createAuthError(
          `Failed to fetch Firebase public keys (${response.status}).`,
          'auth/cert-fetch-failed'
        );
      }

      const certs = await response.json();
      if (!isPlainObject(certs)) {
        throw createAuthError('Invalid Firebase public keys payload.', 'auth/cert-fetch-failed');
      }

      const nextKeys = new Map();
      for (const [kid, pem] of Object.entries(certs)) {
        if (typeof pem === 'string' && pem.includes('BEGIN CERTIFICATE')) {
          const publicKey = await importX509(pem, 'RS256');
          nextKeys.set(kid, publicKey);
        }
      }

      if (nextKeys.size === 0) {
        throw createAuthError(
          'No valid certificates found in Firebase public keys.',
          'auth/cert-fetch-failed'
        );
      }

      const fetchedAt = nowFn();
      const cacheControl =
        typeof response.headers?.get === 'function' ? response.headers.get('cache-control') : '';
      cachedKeys = nextKeys;
      lastFetchedAt = fetchedAt;
      cacheExpiresAt = fetchedAt + parseMaxAgeMs(cacheControl);
      return cachedKeys;
    })();

    try {
      return await inFlightFetch;
    } finally {
      inFlightFetch = null;
    }
  }

  async function getKeyForKid(kid) {
    const now = nowFn();
    if (cachedKeys && now < cacheExpiresAt) {
      const existing = cachedKeys.get(kid);
      if (existing) return existing;
      if (now - lastFetchedAt < KEY_REFRESH_COOLDOWN_MS) return null;
    }

    const refreshed = await fetchPublicKeys();
    return refreshed.get(kid) || null;
  }

  return async function verifyIdToken(token) {
    if (typeof token !== 'string' || !token.trim()) {
      throw createAuthError('Firebase ID token must be a non-empty string.', 'auth/argument-error');
    }

    const projectId = getProjectId();
    let header;
    try {
      header = decodeProtectedHeader(token);
    } catch {
      throw createAuthError('Invalid Firebase ID token header.', 'auth/argument-error');
    }

    if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid.trim()) {
      throw createAuthError(
        'Firebase ID token has unsupported algorithm or missing kid.',
        'auth/argument-error'
      );
    }

    const publicKey = await getKeyForKid(header.kid);
    if (!publicKey) {
      throw createAuthError('Firebase ID token has unknown kid.', 'auth/invalid-token');
    }

    const nowMs = nowFn();
    const { payload } = await jwtVerify(token, publicKey, {
      algorithms: ['RS256'],
      audience: projectId,
      issuer: `https://securetoken.google.com/${projectId}`,
      clockTolerance: CLOCK_TOLERANCE_SECONDS,
      currentDate: new Date(nowMs),
    });

    const maxAllowedIssuedAt = Math.floor(nowMs / 1000) + CLOCK_TOLERANCE_SECONDS;
    if (typeof payload.iat !== 'number' || payload.iat > maxAllowedIssuedAt) {
      throw createAuthError('Firebase ID token issued-at time is invalid.', 'auth/invalid-token');
    }
    if (typeof payload.auth_time !== 'number' || payload.auth_time > maxAllowedIssuedAt) {
      throw createAuthError('Firebase ID token auth_time is invalid.', 'auth/invalid-token');
    }
    if (typeof payload.sub !== 'string' || !payload.sub.trim() || payload.sub.length > 128) {
      throw createAuthError('Firebase ID token subject (uid) is invalid.', 'auth/invalid-token');
    }

    return {
      ...payload,
      uid: payload.sub,
    };
  };
}

export async function sendResendEmail({ apiKey, payload, fetchFn = fetch }) {
  const response = await fetchFn(RESEND_API_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const text = await response.text();
  let parsed = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const err = new Error(
      (isPlainObject(parsed) && typeof parsed.message === 'string' && parsed.message) ||
        `Resend API request failed with status ${response.status}.`
    );
    err.status = response.status;
    throw err;
  }

  return parsed;
}
