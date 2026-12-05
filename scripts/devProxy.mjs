import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import apiHandler from '../api/gemini.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const PORT = Number(process.env.PROXY_PORT || 8787);
const MAX_BODY_BYTES = 20 * 1024 * 1024; // 20MB cap for local autofill testing

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) {
    return false;
  }
  const content = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      continue;
    }
    const eqIndex = line.indexOf('=');
    if (eqIndex === -1) {
      continue;
    }
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (key && process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
  return true;
}

loadEnvFile(path.join(ROOT_DIR, 'functions', '.env'));
loadEnvFile(path.join(ROOT_DIR, '.env.local'));
loadEnvFile(path.join(ROOT_DIR, '.env'));

if (!process.env.FIREBASE_PROJECT_ID && process.env.VITE_FIREBASE_PROJECT_ID) {
  process.env.FIREBASE_PROJECT_ID = process.env.VITE_FIREBASE_PROJECT_ID;
}

function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;

    req.on('data', (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      resolve(Buffer.concat(chunks).toString('utf8'));
    });

    req.on('error', reject);
  });
}

function enhanceResponse(res) {
  let statusCode = 200;

  res.status = function status(code) {
    statusCode = code;
    res.statusCode = code;
    return res;
  };

  res.json = function json(payload) {
    if (!res.headersSent) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
    }
    res.statusCode = statusCode;
    res.end(JSON.stringify(payload));
    return res;
  };

  res.send = function send(payload) {
    res.statusCode = statusCode;
    if (payload === undefined || payload === null) {
      res.end();
      return res;
    }
    if (typeof payload === 'object' && !Buffer.isBuffer(payload)) {
      if (!res.headersSent) {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
      }
      res.end(JSON.stringify(payload));
      return res;
    }
    res.end(payload);
    return res;
  };

  return res;
}

const server = http.createServer(async (req, res) => {
  const enhancedRes = enhanceResponse(res);
  const requestUrl = new URL(req.url || '/', `http://localhost:${PORT}`);

  if (requestUrl.pathname !== '/api/gemini' && requestUrl.pathname !== '/api/gemini/') {
    return enhancedRes.status(404).json({
      error: 'NOT_FOUND',
      message: 'Use /api/gemini for the local Gemini proxy.',
    });
  }

  let rawBody = '';
  if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
    try {
      rawBody = await readRequestBody(req);
    } catch (err) {
      if (err?.message === 'PAYLOAD_TOO_LARGE') {
        return enhancedRes.status(413).json({
          error: 'PAYLOAD_TOO_LARGE',
          message: 'Request body exceeds local proxy size limit.',
        });
      }
      return enhancedRes.status(400).json({
        error: 'BAD_REQUEST',
        message: 'Failed to read request body.',
      });
    }
  }

  const reqProxy = Object.assign(req, { body: rawBody });
  return apiHandler(reqProxy, enhancedRes);
});

server.listen(PORT, '127.0.0.1', () => {
  const projectId = process.env.FIREBASE_PROJECT_ID || 'benefitbridge-a5107';
  const hasKey = Boolean(
    process.env.GEMINI_API_KEY &&
      process.env.GEMINI_API_KEY.trim() &&
      process.env.GEMINI_API_KEY.trim() !== 'your_gemini_api_key'
  );
  console.log(`BenefitBridge local Gemini proxy running at http://localhost:${PORT}/api/gemini`);
  console.log(`Firebase Project ID: ${projectId}`);
  console.log(`GEMINI_API_KEY loaded: ${hasKey ? 'yes' : 'no (set it in functions/.env)'}`);
});
