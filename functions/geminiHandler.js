const { GoogleGenerativeAI } = require('@google/generative-ai');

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

function sanitizeErrorMessage(message, apiKey) {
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

function extractBearerToken(authHeader) {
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

function validateAgentContents(contents) {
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

    const normalizedRole = turn.role === 'function' ? 'user' : turn.role;
    sanitizedTurns.push({
      role: normalizedRole,
      parts: sanitizedParts,
    });
  }

  return { value: sanitizedTurns };
}

function validateAutofillPayload(body) {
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

function buildAutofillPrompt(documentType, expectedFields) {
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

function createModelResolver(fetchFn) {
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

function createGeminiHandler(deps = {}) {
  const verifyIdToken = deps.verifyIdToken;
  const createClient = deps.createClient || ((apiKey) => new GoogleGenerativeAI(apiKey));
  const fetchFn = deps.fetchFn || fetch;
  const getApiKey = deps.getApiKey || (() => process.env.GEMINI_API_KEY);
  const logger = deps.logger || console;
  const resolveModel = deps.resolveModel || createModelResolver(fetchFn);
  const sleepFn = deps.sleepFn || ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  const retryBackoffMs = Array.isArray(deps.retryBackoffMs) ? deps.retryBackoffMs : RETRY_BACKOFF_MS;

  return async function handleGeminiRequest(req, res) {
    if (req.method === 'OPTIONS') {
      return res.status(204).send('');
    }
    if (req.method !== 'POST') {
      return res.status(405).json({ error: 'METHOD_NOT_ALLOWED', message: 'Only POST requests are supported.' });
    }

    // 1. Verify Firebase Auth ID Token
    const token = extractBearerToken(req.headers?.authorization);
    if (!token) {
      return res.status(401).json({
        error: 'UNAUTHORIZED',
        message: 'Authentication required. Missing Bearer token.',
      });
    }

    let decodedToken;
    try {
      decodedToken = await verifyIdToken(token);
    } catch (authErr) {
      logger.warn('Firebase Auth ID token verification failed', {
        code: authErr?.code || 'auth/invalid-token',
      });
      return res.status(401).json({
        error: 'UNAUTHORIZED',
        message: 'Invalid or expired authentication token.',
      });
    }

    // 2. Check server-side Gemini API key
    const rawApiKey = getApiKey();
    const apiKey = typeof rawApiKey === 'string' ? rawApiKey.trim() : '';
    if (!apiKey || apiKey === 'MISSING_KEY' || apiKey === 'your_gemini_api_key') {
      logger.error('GEMINI_API_KEY is not configured on the backend.');
      return res.status(503).json({
        error: 'SERVICE_UNAVAILABLE',
        message: 'AI Engine Offline: Server Gemini API key is not configured.',
      });
    }

    // 3. Parse and validate body
    let body;
    try {
      body = parseRequestBody(req.body);
    } catch {
      return res.status(400).json({
        error: 'INVALID_JSON',
        message: 'Request body must be valid JSON.',
        details: 'Request body must be valid JSON.',
      });
    }

    if (!isPlainObject(body) || typeof body.mode !== 'string') {
      return res.status(400).json({
        error: 'INVALID_REQUEST',
        message: 'Request must specify a valid mode.',
        details: 'Request must specify a valid mode.',
      });
    }

    try {
      const selectedModel = await resolveModel(apiKey);
      const genAI = createClient(apiKey);

      if (body.mode === 'agent') {
        const contentsCheck = validateAgentContents(body.contents);
        if (contentsCheck.error) {
          return res.status(400).json({
            error: 'INVALID_REQUEST',
            message: contentsCheck.error,
            details: contentsCheck.error,
          });
        }

        const systemCheck = validateSystemInstruction(body.systemInstruction);
        if (systemCheck?.error) {
          return res.status(400).json({
            error: 'INVALID_REQUEST',
            message: systemCheck.error,
            details: systemCheck.error,
          });
        }

        const toolsCheck = validateTools(body.tools);
        if (toolsCheck?.error) {
          return res.status(400).json({
            error: 'INVALID_REQUEST',
            message: toolsCheck.error,
            details: toolsCheck.error,
          });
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

        return res.status(200).json({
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
          return res.status(400).json({
            error: 'INVALID_REQUEST',
            message: autofillCheck.error,
            details: autofillCheck.error,
          });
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

        return res.status(200).json({
          model: usedModel,
          uid: decodedToken.uid,
          text,
        });
      }

      return res.status(400).json({
        error: 'INVALID_REQUEST',
        message: 'Unsupported mode.',
        details: 'Unsupported mode.',
      });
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
        return res.status(429).json({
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
        return res.status(503).json({
          error: 'AI_AUTH_ERROR',
          message: 'AI service configuration is invalid or unauthorized.',
          details: sanitizedMsg,
        });
      }

      if (err?.status === 400) {
        logger.warn('Gemini rejected request payload', { uid: decodedToken.uid, message: sanitizedMsg });
        return res.status(400).json({
          error: 'INVALID_AI_REQUEST',
          message: 'The AI request payload was rejected.',
          details: sanitizedMsg,
        });
      }

      if (err?.name === 'GoogleGenerativeAIResponseError' || lowerMsg.includes('safety')) {
        logger.warn('Gemini response blocked', { uid: decodedToken.uid });
        return res.status(422).json({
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
        return res.status(503).json({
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
      return res.status(502).json({
        error: 'AI_UPSTREAM_ERROR',
        message: 'AI service temporarily unavailable. Please try again.',
        details: sanitizedMsg,
      });
    }
  };
}

module.exports = {
  createGeminiHandler,
  createModelResolver,
  extractBearerToken,
  sanitizeErrorMessage,
  validateAgentContents,
  validateAutofillPayload,
  buildAutofillPrompt,
};
