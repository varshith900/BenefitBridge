const { onRequest } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');
const logger = require('firebase-functions/logger');
const { initializeApp, getApps } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { createGeminiHandler } = require('./geminiHandler');

if (getApps().length === 0) {
  initializeApp();
}

const geminiApiKey = defineSecret('GEMINI_API_KEY');

const handler = createGeminiHandler({
  verifyIdToken: (token) => getAuth().verifyIdToken(token),
  logger,
});

exports.geminiProxy = onRequest(
  {
    region: 'us-central1',
    cors: true,
    secrets: [geminiApiKey],
    timeoutSeconds: 60,
    memory: '256MiB',
  },
  handler
);
