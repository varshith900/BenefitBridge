const PHONE_AUTH_DOMAIN = '@phone.benefitbridge.local';

/**
 * Normalizes an Indian mobile number input (stripping spaces, +91, 0, etc.)
 * and validates that it is a 10-digit number starting with 6-9.
 */
export function normalizeIndianMobile(raw: string): string {
  let digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }

  if (!/^[6-9]\d{9}$/.test(digits)) {
    throw new Error('Please enter a valid 10-digit Indian mobile number starting with 6–9.');
  }
  return digits;
}

/**
 * Validates a 4-digit numeric PIN.
 */
export function validatePin(raw: string): string {
  const pin = raw.trim();
  if (!/^\d{4}$/.test(pin)) {
    throw new Error('Please enter a valid 4-digit numeric PIN.');
  }
  return pin;
}

/**
 * Maps a 10-digit mobile number to a synthetic internal Firebase Auth email.
 */
export function toPhoneAuthEmail(digits: string): string {
  return `${digits}${PHONE_AUTH_DOMAIN}`;
}

/**
 * Deterministically pads a 4-digit PIN to satisfy Firebase's minimum password length.
 */
export function toPhoneAuthPassword(pin: string): string {
  return `BB#PIN#${pin}`;
}

/**
 * Returns true if the Firebase user email is a synthetic phone-PIN account.
 */
export function isPhoneAuthEmail(email: string | null | undefined): boolean {
  return Boolean(email && email.endsWith(PHONE_AUTH_DOMAIN));
}

/**
 * Translates Firebase Auth errors for phone+PIN flows into clear user-facing messages.
 */
export function translatePhonePinAuthError(err: unknown): Error {
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code: unknown }).code)
      : '';

  switch (code) {
    case 'auth/email-already-in-use':
      return new Error('This mobile number is already registered. Please log in instead.');
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
      return new Error('Invalid mobile number or 4-digit PIN.');
    case 'auth/too-many-requests':
      return new Error('Too many failed attempts. Please wait a few minutes and try again.');
    case 'auth/network-request-failed':
      return new Error('Network error. Please check your internet connection and try again.');
    default:
      if (err instanceof Error) {
        return err;
      }
      return new Error('Authentication failed. Please try again.');
  }
}
