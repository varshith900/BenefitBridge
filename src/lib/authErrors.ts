interface FirebaseAuthErrorLike {
  code?: string;
  message?: string;
}

export function getFirebaseAuthErrorMessage(
  err: unknown,
  mode: 'signin' | 'signup'
): string {
  const error = (err ?? {}) as FirebaseAuthErrorLike;
  const code = error.code;

  if (code === 'auth/popup-blocked') {
    return 'Popup blocked by your browser. Allow popups for this site in your address bar and try again.';
  }

  if (code === 'auth/popup-closed-by-user') {
    return mode === 'signin'
      ? 'Google sign-in was closed before completion.'
      : 'Google sign-up was closed before completion.';
  }

  if (code === 'auth/invalid-email') {
    return 'Please enter a valid email address.';
  }

  if (code === 'auth/too-many-requests') {
    return 'Too many attempts detected. Please wait a moment before trying again.';
  }

  if (mode === 'signin') {
    if (
      code === 'auth/invalid-credential' ||
      code === 'auth/user-not-found' ||
      code === 'auth/wrong-password'
    ) {
      return 'Invalid email or password.';
    }
    return error.message || 'Failed to sign in.';
  }

  if (code === 'auth/email-already-in-use') {
    return 'This email is already registered. Please sign in instead.';
  }

  if (code === 'auth/weak-password') {
    return 'Password should be at least 6 characters.';
  }

  return error.message || 'Failed to create an account.';
}
