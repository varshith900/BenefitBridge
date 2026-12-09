import type { User } from 'firebase/auth';
import { addDoc, collection } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';

export type SupportTopic =
  | 'Account & Vault'
  | 'Scheme Eligibility'
  | 'Technical Issue'
  | 'Other';

export interface SupportTicketInput {
  name: string;
  email: string;
  topic: SupportTopic;
  message: string;
  source?: string;
}

export interface SupportSubmissionResult {
  ok: boolean;
  emailStatus: 'sent' | 'skipped' | 'backup_only';
  savedToBackup: boolean;
}

function resolveApiUrl(path: string): string {
  const apiBase = import.meta.env.VITE_API_BASE_URL;
  if (typeof apiBase === 'string' && apiBase.trim().length > 0) {
    return `${apiBase.trim().replace(/\/+$/, '')}${path}`;
  }

  const geminiProxy = import.meta.env.VITE_GEMINI_PROXY_URL;
  if (typeof geminiProxy === 'string' && geminiProxy.trim().length > 0) {
    const trimmed = geminiProxy.trim().replace(/\/+$/, '');
    if (trimmed.endsWith('/api/gemini')) {
      return `${trimmed.slice(0, -'/api/gemini'.length)}${path}`;
    }
  }

  return `https://benefit-bridge-pearl.vercel.app${path}`;
}

export async function submitSupportTicket(
  input: SupportTicketInput
): Promise<SupportSubmissionResult> {
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  const topic = input.topic;
  const message = input.message.trim();
  const source = input.source || 'modal';

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  const currentUser = auth.currentUser;
  if (currentUser) {
    try {
      const token = await currentUser.getIdToken();
      headers.Authorization = `Bearer ${token}`;
    } catch {
      // Proceed without auth header if token refresh fails
    }
  }

  let emailStatus: 'sent' | 'skipped' | 'backup_only' = 'backup_only';
  let apiSucceeded = false;

  try {
    const response = await fetch(resolveApiUrl('/api/support'), {
      method: 'POST',
      headers,
      body: JSON.stringify({ name, email, topic, message }),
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

    if (response.status === 400 || response.status === 413 || response.status === 429) {
      const errMsg =
        typeof parsed?.message === 'string'
          ? parsed.message
          : 'Please check your support message and try again.';
      throw new Error(errMsg);
    }

    if (response.ok) {
      apiSucceeded = true;
      emailStatus = parsed?.skipped ? 'skipped' : 'sent';
    }
  } catch (err) {
    if (
      err instanceof Error &&
      !err.message.includes('Failed to fetch') &&
      !err.message.includes('NetworkError') &&
      !err.message.includes('Load failed')
    ) {
      throw err;
    }
  }

  let savedToBackup = false;
  try {
    await addDoc(collection(db, 'support_tickets'), {
      name,
      email,
      topic,
      message,
      uid: currentUser?.uid ?? null,
      createdAt: Date.now(),
      source,
      emailStatus,
    });
    savedToBackup = true;
  } catch {
    savedToBackup = false;
  }

  if (!apiSucceeded && !savedToBackup) {
    throw new Error('Unable to submit your support request right now. Please try again shortly.');
  }

  return {
    ok: true,
    emailStatus,
    savedToBackup,
  };
}

export async function triggerWelcomeEmail(
  user: User,
  displayName?: string | null
): Promise<{ ok: boolean }> {
  try {
    const idToken = await user.getIdToken(true);
    const response = await fetch(resolveApiUrl('/api/welcome'), {
      method: 'POST',
      keepalive: true,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        displayName: displayName || user.displayName || undefined,
      }),
    });
    return { ok: response.ok };
  } catch {
    // Intentionally swallow errors so signup UX is never delayed or blocked
    return { ok: false };
  }
}
