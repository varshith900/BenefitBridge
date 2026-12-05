const test = require('node:test');
const assert = require('node:assert/strict');
const { createGeminiHandler } = require('./geminiHandler');

function createMockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
    send(payload) {
      this.body = payload;
      return this;
    },
  };
}

const silentLogger = {
  warn() {},
  error() {},
  info() {},
};

test('rejects missing Authorization header with 401 before calling Gemini', async () => {
  let geminiCalled = false;
  const handler = createGeminiHandler({
    verifyIdToken: async () => ({ uid: 'user-1' }),
    createClient: () => {
      geminiCalled = true;
      return {};
    },
    getApiKey: () => 'server-secret-key',
    logger: silentLogger,
  });

  const res = createMockRes();
  await handler({ method: 'POST', headers: {}, body: { mode: 'agent' } }, res);

  assert.equal(res.statusCode, 401);
  assert.equal(res.body.error, 'UNAUTHORIZED');
  assert.equal(geminiCalled, false);
});

test('rejects invalid Firebase ID token with 401', async () => {
  const handler = createGeminiHandler({
    verifyIdToken: async () => {
      throw new Error('Firebase ID token has expired');
    },
    getApiKey: () => 'server-secret-key',
    logger: silentLogger,
  });

  const res = createMockRes();
  await handler(
    {
      method: 'POST',
      headers: { authorization: 'Bearer expired-token' },
      body: { mode: 'agent' },
    },
    res
  );

  assert.equal(res.statusCode, 401);
  assert.equal(res.body.error, 'UNAUTHORIZED');
});

test('returns 503 when server GEMINI_API_KEY is missing without leaking details', async () => {
  const handler = createGeminiHandler({
    verifyIdToken: async () => ({ uid: 'user-1' }),
    getApiKey: () => '',
    logger: silentLogger,
  });

  const res = createMockRes();
  await handler(
    {
      method: 'POST',
      headers: { authorization: 'Bearer valid-token' },
      body: { mode: 'agent', contents: [{ role: 'user', parts: [{ text: 'hi' }] }] },
    },
    res
  );

  assert.equal(res.statusCode, 503);
  assert.equal(res.body.error, 'SERVICE_UNAVAILABLE');
});

test('validates agent contents and rejects malformed payloads with 400', async () => {
  const handler = createGeminiHandler({
    verifyIdToken: async () => ({ uid: 'user-1' }),
    getApiKey: () => 'server-secret-key',
    resolveModel: async () => 'gemini-2.5-flash',
    logger: silentLogger,
  });

  const res = createMockRes();
  await handler(
    {
      method: 'POST',
      headers: { authorization: 'Bearer valid-token' },
      body: { mode: 'agent', contents: [{ role: 'admin', parts: [{ text: 'bad' }] }] },
    },
    res
  );

  assert.equal(res.statusCode, 400);
  assert.equal(res.body.error, 'INVALID_REQUEST');
});

test('handles agent tool-calling turn including parallel functionCalls', async () => {
  let capturedModelConfig = null;
  let capturedContents = null;

  const handler = createGeminiHandler({
    verifyIdToken: async () => ({ uid: 'user-123' }),
    getApiKey: () => 'server-secret-key',
    resolveModel: async () => 'gemini-2.5-flash',
    createClient: () => ({
      getGenerativeModel(config) {
        capturedModelConfig = config;
        return {
          async generateContent(req) {
            capturedContents = req.contents;
            return {
              response: {
                candidates: [
                  {
                    content: {
                      role: 'model',
                      parts: [
                        { functionCall: { name: 'get_user_profile', args: {} } },
                        {
                          functionCall: {
                            name: 'check_eligibility',
                            args: { benefitIds: ['pm-kisan', 'nsp-scholarship'] },
                          },
                        },
                      ],
                    },
                  },
                ],
                functionCalls: () => [
                  { name: 'get_user_profile', args: {} },
                  {
                    name: 'check_eligibility',
                    args: { benefitIds: ['pm-kisan', 'nsp-scholarship'] },
                  },
                ],
                text: () => '',
              },
            };
          },
        };
      },
    }),
    logger: silentLogger,
  });

  const res = createMockRes();
  await handler(
    {
      method: 'POST',
      headers: { authorization: 'Bearer valid-token' },
      body: {
        mode: 'agent',
        systemInstruction: 'You are the BenefitBridge Autonomous Case Manager.',
        tools: [
          {
            functionDeclarations: [
              { name: 'get_user_profile', description: 'Get profile', parameters: { type: 'object', properties: {} } },
              { name: 'check_eligibility', description: 'Batch check', parameters: { type: 'object', properties: {} } },
            ],
          },
        ],
        contents: [{ role: 'user', parts: [{ text: 'Check my eligibility' }] }],
      },
    },
    res
  );

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.model, 'gemini-2.5-flash');
  assert.equal(res.body.uid, 'user-123');
  assert.equal(res.body.functionCalls.length, 2);
  assert.deepEqual(res.body.functionCalls[1].args.benefitIds, ['pm-kisan', 'nsp-scholarship']);
  assert.equal(capturedModelConfig.model, 'gemini-2.5-flash');
  assert.equal(capturedContents.length, 1);
});

test('handles autofill extraction mode and rejects disallowed mime types', async () => {
  const handler = createGeminiHandler({
    verifyIdToken: async () => ({ uid: 'user-123' }),
    getApiKey: () => 'server-secret-key',
    resolveModel: async () => 'gemini-2.5-flash',
    createClient: () => ({
      getGenerativeModel(config) {
        assert.equal(config.generationConfig.responseMimeType, 'application/json');
        return {
          async generateContent(parts) {
            assert.equal(parts.length, 2);
            assert.equal(parts[1].inlineData.mimeType, 'image/png');
            return {
              response: {
                text: () => '[{"field":"state","value":"MH","confidence":"High","evidence":"Maharashtra"}]',
              },
            };
          },
        };
      },
    }),
    logger: silentLogger,
  });

  const badRes = createMockRes();
  await handler(
    {
      method: 'POST',
      headers: { authorization: 'Bearer valid-token' },
      body: {
        mode: 'autofill',
        documentType: 'Aadhaar Card',
        expectedFields: [{ key: 'state', label: 'State' }],
        file: { data: 'abc123', mimeType: 'application/x-msdownload' },
      },
    },
    badRes
  );
  assert.equal(badRes.statusCode, 400);

  const okRes = createMockRes();
  await handler(
    {
      method: 'POST',
      headers: { authorization: 'Bearer valid-token' },
      body: {
        mode: 'autofill',
        documentType: 'Aadhaar Card',
        expectedFields: [{ key: 'state', label: 'State' }],
        file: { data: 'ZmFrZS1wbmc=', mimeType: 'image/png' },
      },
    },
    okRes
  );
  assert.equal(okRes.statusCode, 200);
  assert.match(okRes.body.text, /"state"/);
});

test('maps 429 rate-limit errors cleanly and redacts API keys on upstream errors', async () => {
  const secretKey = 'SECRET_TEST_KEY_123456';

  const rateLimitHandler = createGeminiHandler({
    verifyIdToken: async () => ({ uid: 'user-123' }),
    getApiKey: () => secretKey,
    resolveModel: async () => 'gemini-2.5-flash',
    createClient: () => ({
      getGenerativeModel() {
        return {
          async generateContent() {
            const err = new Error('429 Too Many Requests retryDelay: 42s');
            err.status = 429;
            throw err;
          },
        };
      },
    }),
    logger: silentLogger,
  });

  const rateRes = createMockRes();
  await rateLimitHandler(
    {
      method: 'POST',
      headers: { authorization: 'Bearer valid-token' },
      body: { mode: 'agent', contents: [{ role: 'user', parts: [{ text: 'hi' }] }] },
    },
    rateRes
  );
  assert.equal(rateRes.statusCode, 429);
  assert.equal(rateRes.body.error, 'RATE_LIMITED');
  assert.equal(rateRes.body.retryAfterSeconds, 42);

  const leakHandler = createGeminiHandler({
    verifyIdToken: async () => ({ uid: 'user-123' }),
    getApiKey: () => secretKey,
    resolveModel: async () => 'gemini-2.5-flash',
    createClient: () => ({
      getGenerativeModel() {
        return {
          async generateContent() {
            throw new Error(`Upstream failure with key=${secretKey}`);
          },
        };
      },
    }),
    logger: silentLogger,
  });

  const errRes = createMockRes();
  await leakHandler(
    {
      method: 'POST',
      headers: { authorization: 'Bearer valid-token' },
      body: { mode: 'agent', contents: [{ role: 'user', parts: [{ text: 'hi' }] }] },
    },
    errRes
  );
  assert.equal(errRes.statusCode, 502);
  assert.equal(JSON.stringify(errRes.body).includes(secretKey), false);
});

test('normalizes functionResponse turns to role user and returns details on 400 errors', async () => {
  let capturedContents = null;

  const handler = createGeminiHandler({
    verifyIdToken: async () => ({ uid: 'user-123' }),
    getApiKey: () => 'server-secret-key',
    resolveModel: async () => 'gemini-2.5-flash',
    createClient: () => ({
      getGenerativeModel() {
        return {
          async generateContent(req) {
            capturedContents = req.contents;
            return {
              response: {
                candidates: [{ content: { role: 'model', parts: [{ text: 'Done' }] } }],
                functionCalls: () => [],
                text: () => 'Done',
              },
            };
          },
        };
      },
    }),
    logger: silentLogger,
  });

  const res = createMockRes();
  await handler(
    {
      method: 'POST',
      headers: { authorization: 'Bearer valid-token' },
      body: {
        mode: 'agent',
        contents: [
          { role: 'user', parts: [{ text: 'Check profile' }] },
          {
            role: 'model',
            parts: [{ functionCall: { name: 'get_user_profile', args: {}, id: 'call_1' }, thoughtSignature: 'sig' }],
          },
          {
            role: 'function',
            parts: [{ functionResponse: { id: 'call_1', name: 'get_user_profile', response: { state: 'MH' } } }],
          },
        ],
      },
    },
    res
  );

  assert.equal(res.statusCode, 200);
  assert.equal(capturedContents[2].role, 'user');
  assert.equal(capturedContents[2].parts[0].functionResponse.id, 'call_1');

  const upstream400Handler = createGeminiHandler({
    verifyIdToken: async () => ({ uid: 'user-123' }),
    getApiKey: () => 'SECRET_KEY_VALUE',
    resolveModel: async () => 'gemini-2.5-flash',
    createClient: () => ({
      getGenerativeModel() {
        return {
          async generateContent() {
            const err = new Error('400 Bad Request: invalid part with key=SECRET_KEY_VALUE');
            err.status = 400;
            throw err;
          },
        };
      },
    }),
    logger: silentLogger,
  });

  const badRes = createMockRes();
  await upstream400Handler(
    {
      method: 'POST',
      headers: { authorization: 'Bearer valid-token' },
      body: { mode: 'agent', contents: [{ role: 'user', parts: [{ text: 'hi' }] }] },
    },
    badRes
  );

  assert.equal(badRes.statusCode, 400);
  assert.equal(badRes.body.error, 'INVALID_AI_REQUEST');
  assert.match(badRes.body.details, /\[REDACTED_API_KEY\]/);
  assert.equal(badRes.body.details.includes('SECRET_KEY_VALUE'), false);
});

test('retries with backoff and falls back across Flash models on transient errors', async () => {
  const attemptedModels = [];
  const sleepCalls = [];

  const handler = createGeminiHandler({
    verifyIdToken: async () => ({ uid: 'user-123' }),
    getApiKey: () => 'server-secret-key',
    resolveModel: async () => 'gemini-2.5-flash',
    sleepFn: async (ms) => {
      sleepCalls.push(ms);
    },
    createClient: () => ({
      getGenerativeModel(config) {
        attemptedModels.push(config.model);
        return {
          async generateContent() {
            if (config.model === 'gemini-2.5-flash') {
              const err = new Error('503 Service Unavailable: model is overloaded');
              err.status = 503;
              throw err;
            }
            if (config.model === 'gemini-2.5-flash-lite') {
              const err = new Error('429 Too Many Requests');
              err.status = 429;
              throw err;
            }
            return {
              response: {
                candidates: [{ content: { role: 'model', parts: [{ text: 'Fallback ok' }] } }],
                functionCalls: () => [],
                text: () => 'Fallback ok',
              },
            };
          },
        };
      },
    }),
    logger: silentLogger,
  });

  const res = createMockRes();
  await handler(
    {
      method: 'POST',
      headers: { authorization: 'Bearer valid-token' },
      body: { mode: 'agent', contents: [{ role: 'user', parts: [{ text: 'hi' }] }] },
    },
    res
  );

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.model, 'gemini-2.0-flash');
  assert.equal(res.body.text, 'Fallback ok');
  assert.deepEqual(attemptedModels, ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash']);
  assert.deepEqual(sleepCalls, [800, 1800]);
});

test('returns distinct 503 AI_OVERLOADED and 429 RATE_LIMITED responses with sanitized details', async () => {
  const secretKey = 'SECRET_TEST_KEY_999999';

  const overloadedHandler = createGeminiHandler({
    verifyIdToken: async () => ({ uid: 'user-123' }),
    getApiKey: () => secretKey,
    resolveModel: async () => 'gemini-2.5-flash',
    sleepFn: async () => {},
    createClient: () => ({
      getGenerativeModel() {
        return {
          async generateContent() {
            const err = new Error(`503 Model overloaded for key=${secretKey}`);
            err.status = 503;
            throw err;
          },
        };
      },
    }),
    logger: silentLogger,
  });

  const overloadedRes = createMockRes();
  await overloadedHandler(
    {
      method: 'POST',
      headers: { authorization: 'Bearer valid-token' },
      body: { mode: 'agent', contents: [{ role: 'user', parts: [{ text: 'hi' }] }] },
    },
    overloadedRes
  );

  assert.equal(overloadedRes.statusCode, 503);
  assert.equal(overloadedRes.body.error, 'AI_OVERLOADED');
  assert.equal(overloadedRes.body.message, 'AI service temporarily overloaded. Please try again.');
  assert.match(overloadedRes.body.details, /\[REDACTED_API_KEY\]/);
  assert.equal(overloadedRes.body.details.includes(secretKey), false);

  const rateHandler = createGeminiHandler({
    verifyIdToken: async () => ({ uid: 'user-123' }),
    getApiKey: () => secretKey,
    resolveModel: async () => 'gemini-2.5-flash',
    sleepFn: async () => {},
    createClient: () => ({
      getGenerativeModel() {
        return {
          async generateContent() {
            const err = new Error(`429 RESOURCE_EXHAUSTED retryDelay: 12s key=${secretKey}`);
            err.status = 429;
            throw err;
          },
        };
      },
    }),
    logger: silentLogger,
  });

  const rateRes = createMockRes();
  await rateHandler(
    {
      method: 'POST',
      headers: { authorization: 'Bearer valid-token' },
      body: { mode: 'agent', contents: [{ role: 'user', parts: [{ text: 'hi' }] }] },
    },
    rateRes
  );

  assert.equal(rateRes.statusCode, 429);
  assert.equal(rateRes.body.error, 'RATE_LIMITED');
  assert.equal(rateRes.body.message, 'AI rate limit reached. Please wait a few seconds and try again.');
  assert.equal(rateRes.body.retryAfterSeconds, 12);
  assert.match(rateRes.body.details, /\[REDACTED_API_KEY\]/);
  assert.equal(rateRes.body.details.includes(secretKey), false);
});
