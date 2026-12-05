import {
  applyCorsHeaders,
  createFirebaseTokenVerifier,
  escapeHtml,
  extractBearerToken,
  handleCorsPreflight,
  isPlainObject,
  parseRequestBody,
  sanitizeSecrets,
  sendJson,
  sendResendEmail,
} from './_shared.js';

const APP_BASE_URL = 'https://benefitbridge-a5107.web.app';
const MAX_PAYLOAD_BYTES = 8 * 1024;

function buildWelcomeEmail({ displayName }) {
  const greetingName = displayName && displayName.trim() ? displayName.trim() : 'Citizen';
  const safeName = escapeHtml(greetingName);
  const dashboardUrl = `${APP_BASE_URL}/dashboard`;

  const subject = 'Welcome to BenefitBridge — Your Civic Benefits Workspace';

  const text = [
    `Hello ${greetingName},`,
    '',
    'Welcome to BenefitBridge. Your UID-isolated citizen workspace is ready.',
    '',
    'Here is what you can do next:',
    '1. Complete your Eligibility Profile (income, state, category, education) for deterministic scheme matching.',
    '2. Upload key proofs (Income, Caste, Domicile Certificates, Marksheets) to your Document Vault with format & size readiness checks.',
    '3. Use the AI Case Manager to audit missing proofs, track deadlines, and prepare structured portal applications.',
    '',
    `Open your workspace: ${dashboardUrl}`,
    '',
    'This is an automated message from BenefitBridge.',
  ].join('\n');

  const html = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:24px;background-color:#FAF9F6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0F172A;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background:#FFFFFF;border:1px solid #E5E7EB;border-radius:14px;overflow:hidden;">
      <tr>
        <td style="padding:28px 28px 22px;background:#0F172A;color:#F8FAFC;">
          <p style="margin:0;font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#10B981;font-weight:700;">BenefitBridge · Citizen Workspace</p>
          <h1 style="margin:10px 0 0;font-size:24px;line-height:1.25;font-weight:700;color:#F8FAFC;">Welcome to BenefitBridge, ${safeName}.</h1>
        </td>
      </tr>
      <tr>
        <td style="padding:28px;">
          <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#334155;">
            Your UID-isolated workspace is active. BenefitBridge helps you discover central and state welfare schemes, verify your document readiness, and manage applications in one place.
          </p>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:20px 0;background:#FAF9F6;border:1px solid #E5E7EB;border-radius:10px;">
            <tr>
              <td style="padding:16px 18px;border-bottom:1px solid #E5E7EB;">
                <p style="margin:0;font-size:13px;font-weight:700;color:#0F172A;">1. Complete Your Eligibility Profile</p>
                <p style="margin:4px 0 0;font-size:13px;line-height:1.5;color:#475569;">Set state, annual income, education, and category once for deterministic rule matching.</p>
              </td>
            </tr>
            <tr>
              <td style="padding:16px 18px;border-bottom:1px solid #E5E7EB;">
                <p style="margin:0;font-size:13px;font-weight:700;color:#0F172A;">2. Verify Proofs in Document Vault</p>
                <p style="margin:4px 0 0;font-size:13px;line-height:1.5;color:#475569;">Store certificates and marksheets with automated format and 700 KB portal readiness checks.</p>
              </td>
            </tr>
            <tr>
              <td style="padding:16px 18px;">
                <p style="margin:0;font-size:13px;font-weight:700;color:#0F172A;">3. Track Deadlines &amp; Apply Directly</p>
                <p style="margin:4px 0 0;font-size:13px;line-height:1.5;color:#475569;">Review official eligibility criteria and jump directly to verified government portals.</p>
              </td>
            </tr>
          </table>
          <div style="margin:24px 0 8px;">
            <a href="${dashboardUrl}" style="display:inline-block;padding:12px 22px;background:#047857;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:600;border-radius:10px;">
              Open Your Workspace
            </a>
          </div>
          <p style="margin:24px 0 0;padding-top:16px;border-top:1px solid #E5E7EB;font-size:12px;line-height:1.5;color:#64748B;">
            You received this automated welcome email because a BenefitBridge account was created with this address. Please do not reply to this message; use the in-app Contact Support form if you need assistance.
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { subject, html, text };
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

    const token = extractBearerToken(req?.headers?.authorization);
    if (!token) {
      return sendJson(res, 401, {
        error: 'UNAUTHORIZED',
        message: 'Authentication required. Missing Bearer token.',
      });
    }

    let decodedToken;
    try {
      decodedToken = await getVerifier()(token);
    } catch {
      return sendJson(res, 401, {
        error: 'UNAUTHORIZED',
        message: 'Invalid or expired authentication token.',
      });
    }

    const recipientEmail =
      typeof decodedToken.email === 'string' ? decodedToken.email.trim() : '';
    if (!recipientEmail) {
      return sendJson(res, 400, {
        error: 'EMAIL_MISSING',
        message: 'Authenticated account does not have an email address.',
      });
    }

    let body = {};
    try {
      const parsed = parseRequestBody(req.body, MAX_PAYLOAD_BYTES);
      if (isPlainObject(parsed)) {
        body = parsed;
      }
    } catch {
      // Optional body; ignore malformed optional displayName payload
    }

    const resendApiKey = (process.env.RESEND_API_KEY || '').trim();
    if (!resendApiKey) {
      return sendJson(res, 200, {
        ok: true,
        skipped: 'EMAIL_NOT_CONFIGURED',
      });
    }

    const fromEmail =
      (process.env.EMAIL_FROM || '').trim() || 'BenefitBridge <onboarding@resend.dev>';
    const displayName =
      (typeof body.displayName === 'string' && body.displayName.trim()) ||
      (typeof decodedToken.name === 'string' && decodedToken.name.trim()) ||
      recipientEmail.split('@')[0];

    const emailContent = buildWelcomeEmail({ displayName });

    await sendResendEmail({
      apiKey: resendApiKey,
      payload: {
        from: fromEmail,
        to: [recipientEmail],
        reply_to: 'no-reply@benefitbridge.app',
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

    const sanitized = sanitizeSecrets(err?.message, [process.env.RESEND_API_KEY]);
    console.error('Welcome endpoint error:', sanitized);

    if (res && !res.headersSent && !res.writableEnded) {
      return sendJson(res, 502, {
        error: 'EMAIL_DELIVERY_FAILED',
        message: 'Unable to send welcome email right now.',
      });
    }
    return res;
  }
}
