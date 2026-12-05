import {
  applyCorsHeaders,
  createFirebaseTokenVerifier,
  escapeHtml,
  extractBearerToken,
  handleCorsPreflight,
  isPlainObject,
  parseRequestBody,
  sanitizeSecrets,
  sendBadRequest,
  sendJson,
  sendResendEmail,
} from './_shared.js';

const ALLOWED_TOPICS = new Set([
  'Account & Vault',
  'Scheme Eligibility',
  'Technical Issue',
  'Other',
]);

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MAX_PAYLOAD_BYTES = 24 * 1024;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 5;

const rateLimitStore = new Map();

function getClientIp(req) {
  const forwarded = req?.headers?.['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  const realIp = req?.headers?.['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.trim();
  }
  return req?.socket?.remoteAddress || 'unknown';
}

function checkRateLimit(key, now = Date.now()) {
  for (const [entryKey, entry] of rateLimitStore.entries()) {
    if (now >= entry.resetAt) {
      rateLimitStore.delete(entryKey);
    }
  }

  const existing = rateLimitStore.get(key);
  if (!existing || now >= existing.resetAt) {
    rateLimitStore.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (existing.count >= RATE_LIMIT_MAX_REQUESTS) {
    const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
    return { allowed: false, retryAfterSeconds };
  }

  existing.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

function validateSupportPayload(body) {
  if (!isPlainObject(body)) {
    return { error: 'Request body must be a JSON object.' };
  }

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const topic = typeof body.topic === 'string' ? body.topic.trim() : '';
  const message = typeof body.message === 'string' ? body.message.trim() : '';

  if (!name || name.length > 120) {
    return { error: 'Please provide your name (1 to 120 characters).' };
  }
  if (!email || email.length > 254 || !EMAIL_REGEX.test(email)) {
    return { error: 'Please provide a valid email address.' };
  }
  if (!ALLOWED_TOPICS.has(topic)) {
    return { error: 'Please select a valid support topic.' };
  }
  if (message.length < 5 || message.length > 4000) {
    return { error: 'Message must be between 5 and 4,000 characters.' };
  }

  return {
    value: { name, email, topic, message },
  };
}

function buildSupportEmail({ name, email, topic, message, uid }) {
  const submittedAt = new Date().toISOString();
  const safeName = escapeHtml(name);
  const safeEmail = escapeHtml(email);
  const safeTopic = escapeHtml(topic);
  const safeMessage = escapeHtml(message).replace(/\n/g, '<br />');
  const safeUid = uid ? escapeHtml(uid) : 'Guest (unauthenticated)';

  const text = [
    'New BenefitBridge Support Request',
    '=================================',
    `Topic: ${topic}`,
    `Name: ${name}`,
    `Reply-To Email: ${email}`,
    `User ID: ${uid || 'Guest (unauthenticated)'}`,
    `Submitted At: ${submittedAt}`,
    '',
    'Message:',
    message,
  ].join('\n');

  const html = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:24px;background-color:#FAF9F6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0F172A;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background:#FFFFFF;border:1px solid #E5E7EB;border-radius:12px;overflow:hidden;">
      <tr>
        <td style="padding:20px 24px;border-bottom:1px solid #E5E7EB;background:#0F172A;color:#F8FAFC;">
          <p style="margin:0;font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:#10B981;font-weight:700;">BenefitBridge Support Desk</p>
          <h1 style="margin:6px 0 0;font-size:20px;font-weight:700;color:#F8FAFC;">${safeTopic}</h1>
        </td>
      </tr>
      <tr>
        <td style="padding:24px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:20px;background:#FAF9F6;border:1px solid #E5E7EB;border-radius:8px;padding:12px 16px;">
            <tr><td style="padding:4px 0;font-size:13px;color:#475569;"><strong style="color:#0F172A;">From:</strong> ${safeName} (${safeEmail})</td></tr>
            <tr><td style="padding:4px 0;font-size:13px;color:#475569;"><strong style="color:#0F172A;">User ID:</strong> ${safeUid}</td></tr>
            <tr><td style="padding:4px 0;font-size:13px;color:#475569;"><strong style="color:#0F172A;">Submitted:</strong> ${escapeHtml(submittedAt)}</td></tr>
          </table>
          <p style="margin:0 0 8px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:#475569;">Message</p>
          <div style="font-size:14px;line-height:1.6;color:#0F172A;background:#FFFFFF;border:1px solid #E5E7EB;border-radius:8px;padding:16px;">
            ${safeMessage}
          </div>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return {
    subject: `[BenefitBridge Support] ${topic} — ${name}`,
    text,
    html,
  };
}

let cachedVerifier = null;
function getVerifier() {
  if (!cachedVerifier) {
    cachedVerifier = createFirebaseTokenVerifier();
  }
  return cachedVerifier;
}

export default async function handler(req, res) {
  try {
    if (handleCorsPreflight(req, res)) {
      return res;
    }

    if (req?.method !== 'POST') {
      return sendJson(res, 405, {
        error: 'METHOD_NOT_ALLOWED',
        message: 'Only POST requests are supported.',
      });
    }

    const contentLength = Number(req?.headers?.['content-length'] || 0);
    if (Number.isFinite(contentLength) && contentLength > MAX_PAYLOAD_BYTES) {
      return sendJson(res, 413, {
        error: 'PAYLOAD_TOO_LARGE',
        message: 'Support submission exceeds maximum allowed size.',
      });
    }

    const clientIp = getClientIp(req);
    const rateCheck = checkRateLimit(`support:${clientIp}`);
    if (!rateCheck.allowed) {
      if (typeof res.setHeader === 'function') {
        res.setHeader('Retry-After', String(rateCheck.retryAfterSeconds));
      }
      return sendJson(res, 429, {
        error: 'RATE_LIMITED',
        message: 'Too many support requests. Please wait a few minutes before trying again.',
        retryAfterSeconds: rateCheck.retryAfterSeconds,
      });
    }

    let uid = null;
    const token = extractBearerToken(req?.headers?.authorization);
    if (token) {
      try {
        const decoded = await getVerifier()(token);
        uid = decoded.uid;
      } catch {
        return sendJson(res, 401, {
          error: 'UNAUTHORIZED',
          message: 'Invalid or expired authentication token.',
        });
      }
    }

    let body;
    try {
      body = parseRequestBody(req.body, MAX_PAYLOAD_BYTES);
    } catch (parseErr) {
      if (parseErr?.status === 413) {
        return sendJson(res, 413, {
          error: 'PAYLOAD_TOO_LARGE',
          message: 'Support submission exceeds maximum allowed size.',
        });
      }
      return sendBadRequest(res, 'INVALID_JSON', 'Request body must be valid JSON.');
    }

    const validation = validateSupportPayload(body);
    if (validation.error) {
      return sendBadRequest(res, 'INVALID_REQUEST', validation.error);
    }

    const { name, email, topic, message } = validation.value;
    const resendApiKey = (process.env.RESEND_API_KEY || '').trim();
    const adminEmail = (process.env.SUPPORT_ADMIN_EMAIL || '').trim();
    const fromEmail =
      (process.env.EMAIL_FROM || '').trim() || 'BenefitBridge Support <onboarding@resend.dev>';

    if (!resendApiKey || !adminEmail) {
      return sendJson(res, 200, {
        ok: true,
        skipped: 'EMAIL_NOT_CONFIGURED',
      });
    }

    const emailContent = buildSupportEmail({ name, email, topic, message, uid });

    await sendResendEmail({
      apiKey: resendApiKey,
      payload: {
        from: fromEmail,
        to: [adminEmail],
        reply_to: email,
        subject: emailContent.subject,
        html: emailContent.html,
        text: emailContent.text,
      },
    });

    return sendJson(res, 200, {
      ok: true,
      delivered: true,
    });
  } catch (err) {
    try {
      applyCorsHeaders(req, res);
    } catch {
      // Ignore secondary header errors
    }

    const sanitized = sanitizeSecrets(err?.message, [
      process.env.RESEND_API_KEY,
      process.env.SUPPORT_ADMIN_EMAIL,
    ]);
    console.error('Support endpoint error:', sanitized);

    if (res && !res.headersSent && !res.writableEnded) {
      const status = err?.status === 429 ? 429 : 502;
      return sendJson(res, status, {
        error: status === 429 ? 'RATE_LIMITED' : 'EMAIL_DELIVERY_FAILED',
        message:
          status === 429
            ? 'Support email service is temporarily rate limited. Please try again shortly.'
            : 'Unable to send support email right now. Your message will still be saved.',
      });
    }
    return res;
  }
}
