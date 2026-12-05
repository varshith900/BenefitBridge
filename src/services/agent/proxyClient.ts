import { GEMINI_PROXY_URL, getAuthIdToken } from '../../lib/firebase';

export class GeminiProxyError extends Error {
  public readonly status: number;
  public readonly code?: string;
  public readonly retryAfterSeconds?: number;
  public readonly details?: string;

  constructor(
    message: string,
    status: number,
    code?: string,
    retryAfterSeconds?: number,
    details?: string
  ) {
    super(message);
    this.name = 'GeminiProxyError';
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
    this.details = details;
  }
}

export async function callGeminiProxy<T>(payload: Record<string, unknown>): Promise<T> {
  const idToken = await getAuthIdToken();

  const response = await fetch(GEMINI_PROXY_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(payload),
  });

  const rawText = await response.text();
  let parsed: Record<string, unknown> | null = null;
  if (rawText) {
    try {
      parsed = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const errorCode = typeof parsed?.error === 'string' ? parsed.error : undefined;
    const baseMessage =
      typeof parsed?.message === 'string'
        ? parsed.message
        : `AI proxy request failed with status ${response.status}.`;
    const details =
      typeof parsed?.details === 'string' && parsed.details.trim()
        ? parsed.details.trim()
        : undefined;
    const errorMessage =
      details && details !== baseMessage ? `${baseMessage} (${details})` : baseMessage;
    const retryAfterSeconds =
      typeof parsed?.retryAfterSeconds === 'number' ? parsed.retryAfterSeconds : undefined;

    throw new GeminiProxyError(errorMessage, response.status, errorCode, retryAfterSeconds, details);
  }

  if (!parsed) {
    throw new GeminiProxyError('AI proxy returned an invalid response.', 502);
  }

  return parsed as T;
}
