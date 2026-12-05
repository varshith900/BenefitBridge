import { GoogleGenerativeAI } from '@google/generative-ai';
import { decodeProtectedHeader, importX509, jwtVerify } from 'jose';

const DEFAULT_FIREBASE_PROJECT_ID = 'benefitbridge-a5107';
const FIREBASE_PUBLIC_KEYS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const DEFAULT_KEY_CACHE_TTL_MS = 60 * 60 * 1000;
const KEY_REFRESH_COOLDOWN_MS = 30 * 1000;
const CLOCK_TOLERANCE_SECONDS = 60;
const DEFAULT_ALLOWED_ORIGINS = [
  'https://benefitbridge-a5107.web.app',
  'https://benefitbridge-a5107.firebaseapp.com',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
];

const PREFERRED_MODELS = [
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-2.0-flash',
  'gemini-1.5-flash',
  'gemini-1.5-flash-latest',
];

const FALLBACK_FLASH_MODELS = [
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-2.0-flash',
];

const RETRY_BACKOFF_MS = [800, 1800];
const TRANSIENT_CAUSE_CODES = new Set([
  'ECONNRESET',
  'ETIMEDOUT',
  'ECONNREFUSED',
  'EAI_AGAIN',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_HEADERS_TIMEOUT',
  'UND_ERR_SOCKET',
]);

const MODEL_CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_TURNS = 60;
const MAX_PARTS_PER_TURN = 50;
const MAX_SYSTEM_INSTRUCTION_CHARS = 12000;
const MAX_AUTOFILL_BASE64_LENGTH = 14 * 1024 * 1024; // ~10MB binary file
const ALLOWED_AUTOFILL_MIME_TYPES =
  /^(image\/(jpeg|jpg|png|webp|gif|heic|heif)|application\/pdf)$/i;

const AUTOFILL_SYSTEM_INSTRUCTION =
  'You are a secure document data extractor. Never output the full text of the document. Only output valid JSON matching the requested schema.';

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function sanitizeErrorMessage(message, apiKey) {
  let sanitized = String(message || 'Unknown error');
  if (apiKey && apiKey.length >= 6) {
    sanitized = sanitized.split(apiKey).join('[REDACTED_API_KEY]');
  }
  sanitized = sanitized.replace(/([?&]key=)[^&\s]+/gi, '$1[REDACTED_API_KEY]');
  return sanitized;
}

function extractRetryAfterSeconds(error) {
  if (Array.isArray(error?.errorDetails)) {
    for (const detail of error.errorDetails) {
      if (detail?.retryDelay) {
        const match = String(detail.retryDelay).match(/(\d+)/);
        if (match) return Number(match[1]);
      }
    }
  }
  const msg = String(error?.message || '');
  const retryDelayMatch = msg.match(/retryDelay.*?(\d+)s/i) || msg.match(/retry in\s+(\d+)/i);
  return retryDelayMatch ? Number(retryDelayMatch[1]) : undefined;
}

export function extractBearerToken(authHeader) {
  if (typeof authHeader !== 'string') return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const token = match[1].trim();
  return token.length > 0 ? token : null;
}

function parseRequestBody(rawBody) {
  if (typeof rawBody === 'string') {
    if (!rawBody.trim()) return null;
    return JSON.parse(rawBody);
  }
  return rawBody;
}

function validateSystemInstruction(systemInstruction) {
  if (systemInstruction === undefined) return undefined;
  if (typeof systemInstruction === 'string') {
    if (systemInstruction.length > MAX_SYSTEM_INSTRUCTION_CHARS) {
      return { error: 'systemInstruction exceeds maximum allowed length.' };
    }
    return { value: systemInstruction };
  }
  if (isPlainObject(systemInstruction) && Array.isArray(systemInstruction.parts)) {
    const validParts = systemInstruction.parts.every(
      (part) =>
        isPlainObject(part) &&
        typeof part.text === 'string' &&
        part.text.length <= MAX_SYSTEM_INSTRUCTION_CHARS
    );
    if (!validParts || systemInstruction.parts.length === 0) {
      return { error: 'Invalid systemInstruction parts.' };
    }
    return {
      value: {
        role: typeof systemInstruction.role === 'string' ? systemInstruction.role : 'system',
        parts: systemInstruction.parts.map((part) => ({ text: part.text })),
      },
    };
  }
  return { error: 'Invalid systemInstruction format.' };
}

function validateTools(tools) {
  if (tools === undefined) return undefined;
  if (!Array.isArray(tools) || tools.length > 5) {
    return { error: 'tools must be an array with at most 5 entries.' };
  }
  const validated = [];
  for (const toolGroup of tools) {
    if (!isPlainObject(toolGroup) || !Array.isArray(toolGroup.functionDeclarations)) {
      return { error: 'Each tool entry must include functionDeclarations.' };
    }
    if (toolGroup.functionDeclarations.length > 50) {
      return { error: 'Too many functionDeclarations in tool group.' };
    }
    const declarations = [];
    for (const decl of toolGroup.functionDeclarations) {
      if (
        !isPlainObject(decl) ||
        typeof decl.name !== 'string' ||
        !/^[a-zA-Z0-9_-]{1,64}$/.test(decl.name) ||
        typeof decl.description !== 'string'
      ) {
        return { error: 'Invalid functionDeclaration entry.' };
      }
      const cleanDecl = {
        name: decl.name,
        description: decl.description,
      };
      if (decl.parameters !== undefined) {
        if (!isPlainObject(decl.parameters)) {
          return { error: `Invalid parameters schema for tool "${decl.name}".` };
        }
        cleanDecl.parameters = decl.parameters;
      }
      declarations.push(cleanDecl);
    }
    validated.push({ functionDeclarations: declarations });
  }
  return { value: validated };
}

function sanitizeFunctionResponsePart(part) {
  if (
    !isPlainObject(part.functionResponse) ||
    typeof part.functionResponse.name !== 'string' ||
    !/^[a-zA-Z0-9_-]{1,64}$/.test(part.functionResponse.name)
  ) {
    return null;
  }
  const rawResp = part.functionResponse.response;
  const safeResp = isPlainObject(rawResp) ? rawResp : { result: rawResp ?? null };
  const sanitized = {
    name: part.functionResponse.name,
    response: safeResp,
  };
  if (typeof part.functionResponse.id === 'string' && part.functionResponse.id.trim()) {
    sanitized.id = part.functionResponse.id;
  }
  return { functionResponse: sanitized };
}

export function validateAgentContents(contents) {
  if (!Array.isArray(contents) || contents.length === 0 || contents.length > MAX_TURNS) {
    return { error: `contents must be a non-empty array with at most ${MAX_TURNS} turns.` };
  }

  const sanitizedTurns = [];
  for (let i = 0; i < contents.length; i++) {
    const turn = contents[i];
    if (!isPlainObject(turn)) {
      return { error: `Turn ${i} must be an object.` };
    }
    if (!['user', 'model', 'function'].includes(turn.role)) {
      return { error: `Turn ${i} has invalid role.` };
    }
    if (!Array.isArray(turn.parts) || turn.parts.length === 0 || turn.parts.length > MAX_PARTS_PER_TURN) {
      return { error: `Turn ${i} must have a non-empty parts array.` };
    }

    const sanitizedParts = [];
    for (const part of turn.parts) {
      if (!isPlainObject(part)) {
        return { error: `Turn ${i} contains an invalid part.` };
      }

      if (turn.role === 'user') {
        if (typeof part.text === 'string') {
          sanitizedParts.push({ text: part.text });
        } else if (
          isPlainObject(part.inlineData) &&
          typeof part.inlineData.data === 'string' &&
          typeof part.inlineData.mimeType === 'string'
        ) {
          sanitizedParts.push({
            inlineData: {
              data: part.inlineData.data,
              mimeType: part.inlineData.mimeType,
            },
          });
        } else if (part.functionResponse !== undefined) {
          const fnPart = sanitizeFunctionResponsePart(part);
          if (!fnPart) {
            return { error: `Turn ${i} (user) contains invalid functionResponse.` };
          }
          sanitizedParts.push(fnPart);
        } else {
          return { error: `Turn ${i} (user) contains unsupported part fields.` };
        }
      } else if (turn.role === 'model') {
        const hasValidField =
          typeof part.text === 'string' ||
          isPlainObject(part.functionCall) ||
          isPlainObject(part.executableCode) ||
          isPlainObject(part.codeExecutionResult) ||
          typeof part.thoughtSignature === 'string';
        if (!hasValidField) {
          return { error: `Turn ${i} (model) contains unsupported part fields.` };
        }
        if (isPlainObject(part.functionCall)) {
          if (
            typeof part.functionCall.name !== 'string' ||
            !/^[a-zA-Z0-9_-]{1,64}$/.test(part.functionCall.name)
          ) {
            return { error: `Turn ${i} (model) contains invalid functionCall name.` };
          }
        }
        sanitizedParts.push(part);
      } else if (turn.role === 'function') {
        const fnPart = sanitizeFunctionResponsePart(part);
        if (!fnPart) {
          return { error: `Turn ${i} (function) contains invalid functionResponse.` };
        }
        sanitizedParts.push(fnPart);
      }
    }

    // Gemini 2.5+ rejects role 'function' and expects functionResponse parts under role 'user'.
    const normalizedRole = turn.role === 'function' ? 'user' : turn.role;
    sanitizedTurns.push({
      role: normalizedRole,
      parts: sanitizedParts,
    });
  }

  return { value: sanitizedTurns };
}

export function validateAutofillPayload(body) {
  if (typeof body.documentType !== 'string' || !body.documentType.trim() || body.documentType.length > 120) {
    return { error: 'documentType must be a non-empty string.' };
  }
  if (!Array.isArray(body.expectedFields) || body.expectedFields.length === 0 || body.expectedFields.length > 20) {
    return { error: 'expectedFields must be a non-empty array.' };
  }
  const fields = [];
  for (const field of body.expectedFields) {
    if (
      !isPlainObject(field) ||
      typeof field.key !== 'string' ||
      !/^[a-zA-Z0-9_]{1,64}$/.test(field.key) ||
      typeof field.label !== 'string' ||
      !field.label.trim()
    ) {
      return { error: 'Invalid expectedFields item.' };
    }
    fields.push({ key: field.key, label: field.label.trim() });
  }

  if (!isPlainObject(body.file)) {
    return { error: 'file payload is required.' };
  }
  const { data, mimeType } = body.file;
  if (typeof mimeType !== 'string' || !ALLOWED_AUTOFILL_MIME_TYPES.test(mimeType)) {
    return { error: 'Unsupported file mimeType. Upload an image (PNG, JPG, WebP) or PDF.' };
  }
  if (typeof data !== 'string' || data.length === 0 || data.length > MAX_AUTOFILL_BASE64_LENGTH) {
    return { error: 'Invalid or oversized file payload.' };
  }

  return {
    value: {
      documentType: body.documentType.trim(),
      expectedFields: fields,
      file: { data, mimeType },
    },
  };
}

export function buildAutofillPrompt(documentType, expectedFields) {
  const fieldNames = expectedFields.map((f) => f.key).join(', ');
  return `
Extract the following fields from this ${documentType}: ${fieldNames}.

Respond ONLY with a JSON array of objects. Do not wrap in markdown or backticks.
If a field is not found or unclear, do not include it in the array.

Format for each object:
{
  "field": "the field key",
  "value": "the extracted value. For dates use YYYY-MM-DD. For income use a range like '250001-500000'. For state use 2-letter code.",
  "confidence": "High, Medium, or Low",
  "evidence": "A short 3-5 word snippet from the document proving the value"
}
`;
}

export function createModelResolver(fetchFn) {
  let cachedModel = null;
  let cachedAt = 0;

  return async function resolveModel(apiKey) {
    const now = Date.now();
    if (cachedModel && now - cachedAt < MODEL_CACHE_TTL_MS) {
      return cachedModel;
    }

    let availableModels = [];
    try {
      const res = await fetchFn('https://generativelanguage.googleapis.com/v1beta/models', {
        method: 'GET',
        headers: {
          'x-goog-api-key': apiKey,
        },
      });
      if (res.ok) {
        const data = await res.json();
        availableModels = Array.isArray(data?.models)
          ? data.models
              .filter(
                (m) =>
                  Array.isArray(m?.supportedGenerationMethods) &&
                  m.supportedGenerationMethods.includes('generateContent') &&
                  typeof m?.name === 'string'
              )
              .map((m) => m.name.replace(/^models\//, ''))
          : [];
      }
    } catch {
      // Fallback to default below if model discovery fails
    }

    let selected = PREFERRED_MODELS.find((candidate) => availableModels.includes(candidate));
    if (!selected && availableModels.length > 0) {
      selected =
        availableModels.find((name) => name.includes('gemini') && name.includes('flash')) ||
        availableModels.find((name) => name.includes('gemini')) ||
        availableModels[0];
    }
    if (!selected) {
      selected = 'gemini-2.5-flash';
    }

    cachedModel = selected;
    cachedAt = now;
    return selected;
  };
}

function sendJson(res, statusCode, payload) {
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

function sendBadRequest(res, error, message, details = message) {
  return sendJson(res, 400, {
    error,
    message,
    details,
  });
}

function getAllowedOrigins() {
  const extraOrigins = String(process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  return new Set([...DEFAULT_ALLOWED_ORIGINS, ...extraOrigins]);
}

function applyCorsHeaders(req, res) {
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

/**
 * Resolves the Firebase project ID and optional service account configuration.
 */
export function resolveFirebaseConfig(env = process.env) {
  const defaultProjectId =
    (env.FIREBASE_PROJECT_ID || '').trim() || DEFAULT_FIREBASE_PROJECT_ID;
  const serviceAccountRaw = (env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();

  if (!serviceAccountRaw) {
    return { projectId: defaultProjectId, serviceAccount: null };
  }

  try {
    const serviceAccount = JSON.parse(serviceAccountRaw);
    if (!isPlainObject(serviceAccount)) {
      throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON must be a JSON object.');
    }
    if (typeof serviceAccount.private_key === 'string') {
      serviceAccount.private_key = serviceAccount.private_key.replace(/\\n/g, '\n');
    }
    const projectId =
      (typeof serviceAccount.project_id === 'string' && serviceAccount.project_id.trim()) ||
      defaultProjectId;
    return { projectId, serviceAccount };
  } catch (initErr) {
    const wrapped = new Error(
      `Firebase configuration initialization failed: ${initErr?.message || 'unknown error'}`
    );
    wrapped.isInitError = true;
    throw wrapped;
  }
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

/**
 * Verifies Firebase Auth ID tokens directly in ESM via Google x509 certs and `jose`.
 */
export function createFirebaseTokenVerifier(deps = {}) {
  const fetchFn = deps.fetchFn || fetch;
  const nowFn = deps.nowFn || (() => Date.now());
  const getConfig = deps.getConfig || (() => resolveFirebaseConfig());

  let cachedKeys = null;
  let cacheExpiresAt = 0;
  let lastFetchedAt = 0;
  let inFlightFetch = null;

  async function fetchPublicKeys() {
    if (inFlightFetch) {
      return inFlightFetch;
    }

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
      // Avoid hammering Google's cert endpoint on repeated unknown kids.
      if (now - lastFetchedAt < KEY_REFRESH_COOLDOWN_MS) {
        return null;
      }
    }

    const refreshed = await fetchPublicKeys();
    return refreshed.get(kid) || null;
  }

  return async function verifyIdToken(token) {
    if (typeof token !== 'string' || !token.trim()) {
      throw createAuthError('Firebase ID token must be a non-empty string.', 'auth/argument-error');
    }

    const { projectId } = getConfig();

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

function isRateLimitError(err, sanitizedMsg) {
  const lower = sanitizedMsg.toLowerCase();
  return (
    err?.status === 429 ||
    sanitizedMsg.includes('429') ||
    lower.includes('quota') ||
    lower.includes('rate limit') ||
    lower.includes('resource_exhausted') ||
    lower.includes('too many requests')
  );
}

function isOverloadedError(err, sanitizedMsg) {
  const lower = sanitizedMsg.toLowerCase();
  return (
    err?.status === 503 ||
    sanitizedMsg.includes('503') ||
    lower.includes('overloaded') ||
    lower.includes('unavailable') ||
    lower.includes('high demand')
  );
}

function isModelNotFoundError(err, sanitizedMsg) {
  const lower = sanitizedMsg.toLowerCase();
  return err?.status === 404 || lower.includes('is not found') || lower.includes('not supported for generatecontent');
}

function isTransientGeminiError(err, sanitizedMsg) {
  if (isRateLimitError(err, sanitizedMsg) || isOverloadedError(err, sanitizedMsg)) {
    return true;
  }
  if (err?.status === 500 || err?.status === 502 || err?.status === 504) {
    return true;
  }
  if (err?.name === 'AbortError' || err?.name === 'TimeoutError') {
    return true;
  }
  if (err?.cause?.code && TRANSIENT_CAUSE_CODES.has(err.cause.code)) {
    return true;
  }
  const lower = sanitizedMsg.toLowerCase();
  return (
    lower.includes('timeout') ||
    lower.includes('timed out') ||
    lower.includes('fetch failed') ||
    lower.includes('econnreset') ||
    lower.includes('etimedout') ||
    lower.includes('socket hang up') ||
    lower.includes('network')
  );
}

function buildCandidateModels(primaryModel) {
  return Array.from(new Set([primaryModel, ...FALLBACK_FLASH_MODELS].filter(Boolean)));
}

async function executeWithModelFallback({
  primaryModel,
  genAI,
  buildModelConfig,
  callModel,
  apiKey,
  sleepFn,
  retryBackoffMs,
  logger,
  uid,
}) {
  const candidates = buildCandidateModels(primaryModel);
  let lastTransientErr = null;
  let lastError = null;
  let retryIndex = 0;

  for (let i = 0; i < candidates.length; i++) {
    const modelName = candidates[i];
    try {
      const model = genAI.getGenerativeModel(buildModelConfig(modelName));
      const result = await callModel(model);
      return { modelName, result };
    } catch (err) {
      lastError = err;
      const sanitizedMsg = sanitizeErrorMessage(err?.message, apiKey);
      const hasMoreCandidates = i < candidates.length - 1;

      if (hasMoreCandidates && isModelNotFoundError(err, sanitizedMsg)) {
        logger.warn('Gemini model unavailable, falling back to next Flash model', {
          uid,
          model: modelName,
          nextModel: candidates[i + 1],
        });
        continue;
      }

      if (hasMoreCandidates && isTransientGeminiError(err, sanitizedMsg)) {
        lastTransientErr = err;
        const delayMs = retryBackoffMs[Math.min(retryIndex, retryBackoffMs.length - 1)] ?? 0;
        retryIndex += 1;
        logger.warn('Gemini transient error, retrying with fallback model', {
          uid,
          model: modelName,
          nextModel: candidates[i + 1],
          delayMs,
          status: err?.status,
          message: sanitizedMsg,
        });
        if (delayMs > 0) {
          await sleepFn(delayMs);
        }
        continue;
      }

      throw lastTransientErr && isModelNotFoundError(err, sanitizedMsg) ? lastTransientErr : err;
    }
  }

  throw lastTransientErr || lastError;
}

export function createGeminiHandler(deps = {}) {
  const verifyIdToken = deps.verifyIdToken || createFirebaseTokenVerifier();
  const createClient = deps.createClient || ((apiKey) => new GoogleGenerativeAI(apiKey));
  const fetchFn = deps.fetchFn || fetch;
  const getApiKey = deps.getApiKey || (() => process.env.GEMINI_API_KEY);
  const logger = deps.logger || console;
  const resolveModel = deps.resolveModel || createModelResolver(fetchFn);
  const sleepFn = deps.sleepFn || ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  const retryBackoffMs = Array.isArray(deps.retryBackoffMs) ? deps.retryBackoffMs : RETRY_BACKOFF_MS;

  return async function handleGeminiRequest(req, res) {
    if (req.method === 'OPTIONS') {
      if (typeof res.status === 'function' && typeof res.send === 'function') {
        return res.status(204).send('');
      }
      res.statusCode = 204;
      res.end();
      return res;
    }
    if (req.method !== 'POST') {
      return sendJson(res, 405, { error: 'METHOD_NOT_ALLOWED', message: 'Only POST requests are supported.' });
    }

    // 1. Verify Firebase Auth ID Token
    const token = extractBearerToken(req.headers?.authorization);
    if (!token) {
      return sendJson(res, 401, {
        error: 'UNAUTHORIZED',
        message: 'Authentication required. Missing Bearer token.',
      });
    }

    let decodedToken;
    try {
      decodedToken = await verifyIdToken(token);
    } catch (authErr) {
      if (authErr?.isInitError) {
        throw authErr;
      }
      logger.warn('Firebase Auth ID token verification failed', {
        code: authErr?.code || 'auth/invalid-token',
      });
      return sendJson(res, 401, {
        error: 'UNAUTHORIZED',
        message: 'Invalid or expired authentication token.',
      });
    }

    // 2. Check server-side Gemini API key
    const rawApiKey = getApiKey();
    const apiKey = typeof rawApiKey === 'string' ? rawApiKey.trim() : '';
    if (!apiKey || apiKey === 'MISSING_KEY' || apiKey === 'your_gemini_api_key') {
      logger.error('GEMINI_API_KEY is not configured on the backend.');
      return sendJson(res, 503, {
        error: 'SERVICE_UNAVAILABLE',
        message: 'AI Engine Offline: Server Gemini API key is not configured.',
      });
    }

    // 3. Parse and validate body
    let body;
    try {
      body = parseRequestBody(req.body);
    } catch {
      return sendBadRequest(res, 'INVALID_JSON', 'Request body must be valid JSON.');
    }

    if (!isPlainObject(body) || typeof body.mode !== 'string') {
      return sendBadRequest(res, 'INVALID_REQUEST', 'Request must specify a valid mode.');
    }

    try {
      const selectedModel = await resolveModel(apiKey);
      const genAI = createClient(apiKey);

      if (body.mode === 'agent') {
        const contentsCheck = validateAgentContents(body.contents);
        if (contentsCheck.error) {
          return sendBadRequest(res, 'INVALID_REQUEST', contentsCheck.error);
        }

        const systemCheck = validateSystemInstruction(body.systemInstruction);
        if (systemCheck?.error) {
          return sendBadRequest(res, 'INVALID_REQUEST', systemCheck.error);
        }

        const toolsCheck = validateTools(body.tools);
        if (toolsCheck?.error) {
          return sendBadRequest(res, 'INVALID_REQUEST', toolsCheck.error);
        }

        const baseModelConfig = {};
        if (systemCheck?.value !== undefined) {
          baseModelConfig.systemInstruction = systemCheck.value;
        }
        if (toolsCheck?.value !== undefined) {
          baseModelConfig.tools = toolsCheck.value;
        }

        const { modelName: usedModel, result } = await executeWithModelFallback({
          primaryModel: selectedModel,
          genAI,
          buildModelConfig: (modelName) => ({ ...baseModelConfig, model: modelName }),
          callModel: (model) => model.generateContent({ contents: contentsCheck.value }),
          apiKey,
          sleepFn,
          retryBackoffMs,
          logger,
          uid: decodedToken.uid,
        });
        const response = result.response;

        const rawCandidate = response.candidates?.[0];
        const rawContent = rawCandidate?.content;
        const candidateContent = {
          role: rawContent?.role || 'model',
          parts: Array.isArray(rawContent?.parts) ? rawContent.parts : [],
        };

        const functionCalls =
          typeof response.functionCalls === 'function' ? response.functionCalls() || [] : [];

        let text = '';
        try {
          text = typeof response.text === 'function' ? response.text() || '' : '';
        } catch (textErr) {
          if (functionCalls.length === 0) {
            throw textErr;
          }
        }

        return sendJson(res, 200, {
          model: usedModel,
          uid: decodedToken.uid,
          candidateContent,
          functionCalls,
          text,
        });
      }

      if (body.mode === 'autofill') {
        const autofillCheck = validateAutofillPayload(body);
        if (autofillCheck.error) {
          return sendBadRequest(res, 'INVALID_REQUEST', autofillCheck.error);
        }

        const { documentType, expectedFields, file } = autofillCheck.value;
        const prompt = buildAutofillPrompt(documentType, expectedFields);

        const { modelName: usedModel, result } = await executeWithModelFallback({
          primaryModel: selectedModel,
          genAI,
          buildModelConfig: (modelName) => ({
            model: modelName,
            generationConfig: { responseMimeType: 'application/json' },
            systemInstruction: AUTOFILL_SYSTEM_INSTRUCTION,
          }),
          callModel: (model) =>
            model.generateContent([
              { text: prompt },
              {
                inlineData: {
                  data: file.data,
                  mimeType: file.mimeType,
                },
              },
            ]),
          apiKey,
          sleepFn,
          retryBackoffMs,
          logger,
          uid: decodedToken.uid,
        });

        const text = typeof result.response?.text === 'function' ? result.response.text() || '' : '';

        return sendJson(res, 200, {
          model: usedModel,
          uid: decodedToken.uid,
          text,
        });
      }

      return sendBadRequest(res, 'INVALID_REQUEST', 'Unsupported mode.');
    } catch (err) {
      const sanitizedMsg = sanitizeErrorMessage(err?.message, apiKey);
      const lowerMsg = sanitizedMsg.toLowerCase();

      if (isRateLimitError(err, sanitizedMsg)) {
        const retryAfterSeconds = extractRetryAfterSeconds(err);
        logger.warn('Gemini rate limit reached', {
          uid: decodedToken.uid,
          retryAfterSeconds,
          message: sanitizedMsg,
        });
        return sendJson(res, 429, {
          error: 'RATE_LIMITED',
          message: 'AI rate limit reached. Please wait a few seconds and try again.',
          details: sanitizedMsg,
          retryAfterSeconds,
        });
      }

      if (err?.status === 401 || err?.status === 403 || lowerMsg.includes('api key')) {
        logger.error('Gemini API authentication failure', {
          uid: decodedToken.uid,
          status: err?.status,
          message: sanitizedMsg,
        });
        return sendJson(res, 503, {
          error: 'AI_AUTH_ERROR',
          message: 'AI service configuration is invalid or unauthorized.',
          details: sanitizedMsg,
        });
      }

      if (err?.status === 400) {
        logger.warn('Gemini rejected request payload', { uid: decodedToken.uid, message: sanitizedMsg });
        return sendBadRequest(
          res,
          'INVALID_AI_REQUEST',
          'The AI request payload was rejected.',
          sanitizedMsg
        );
      }

      if (err?.name === 'GoogleGenerativeAIResponseError' || lowerMsg.includes('safety')) {
        logger.warn('Gemini response blocked', { uid: decodedToken.uid });
        return sendJson(res, 422, {
          error: 'CONTENT_BLOCKED',
          message: 'The AI could not generate a response for this input.',
        });
      }

      if (isOverloadedError(err, sanitizedMsg)) {
        logger.warn('Gemini service overloaded', {
          uid: decodedToken.uid,
          status: err?.status || 503,
          message: sanitizedMsg,
        });
        return sendJson(res, 503, {
          error: 'AI_OVERLOADED',
          message: 'AI service temporarily overloaded. Please try again.',
          details: sanitizedMsg,
        });
      }

      logger.error('Gemini proxy upstream failure', {
        uid: decodedToken.uid,
        status: err?.status || 500,
        message: sanitizedMsg,
      });
      return sendJson(res, 502, {
        error: 'AI_UPSTREAM_ERROR',
        message: 'AI service temporarily unavailable. Please try again.',
        details: sanitizedMsg,
      });
    }
  };
}

let cachedDefaultHandler = null;

function getDefaultHandler() {
  if (!cachedDefaultHandler) {
    cachedDefaultHandler = createGeminiHandler({
      verifyIdToken: createFirebaseTokenVerifier(),
    });
  }
  return cachedDefaultHandler;
}

export default async function handler(req, res) {
  let isAllowedOrigin = false;
  try {
    isAllowedOrigin = applyCorsHeaders(req, res);

    if (req?.method === 'OPTIONS') {
      const origin = req.headers?.origin;
      if (origin && !isAllowedOrigin) {
        return sendJson(res, 403, {
          error: 'FORBIDDEN_ORIGIN',
          message: 'Origin not allowed.',
        });
      }
      if (typeof res.status === 'function' && typeof res.send === 'function') {
        return res.status(204).send('');
      }
      res.statusCode = 204;
      res.end();
      return res;
    }

    const geminiHandler = getDefaultHandler();
    return await geminiHandler(req, res);
  } catch (err) {
    try {
      applyCorsHeaders(req, res);
    } catch {
      // Ignore secondary header errors
    }

    const sanitizedMsg = sanitizeErrorMessage(err?.message, process.env.GEMINI_API_KEY);
    console.error('Unhandled error in /api/gemini:', sanitizedMsg);

    if (res && !res.headersSent && !res.writableEnded) {
      return sendJson(res, 500, {
        error: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred in the AI proxy.',
      });
    }
    return res;
  }
}
