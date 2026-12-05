import { useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { useAuth } from '../hooks/useAuth';
import { auth } from '../lib/firebase';
import { getFirebaseAuthErrorMessage } from '../lib/authErrors';
import { AuthEditorialLayout } from '../components/auth/AuthEditorialLayout';
import {
  AuthDivider,
  AuthEmailField,
  AuthErrorBanner,
  AuthPasswordField,
  AuthPrimaryButton,
  GoogleAuthButton,
} from '../components/auth/AuthFormPrimitives';

interface LocationState {
  from?: {
    pathname?: string;
    search?: string;
    hash?: string;
  };
}

export function Login() {
  const { signInWithGoogle } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const fromLocation = (location.state as LocationState | null)?.from;
  const redirectTo =
    fromLocation?.pathname &&
    fromLocation.pathname !== '/login' &&
    fromLocation.pathname !== '/signup'
      ? `${fromLocation.pathname}${fromLocation.search ?? ''}${fromLocation.hash ?? ''}`
      : '/dashboard';

  const handleEmailLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setError('Please fill in all fields');
      return;
    }

    setError('');
    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email, password);
      navigate(redirectTo, { replace: true });
    } catch (err: unknown) {
      setError(getFirebaseAuthErrorMessage(err, 'signin'));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    setLoading(true);
    try {
      await signInWithGoogle();
      navigate(redirectTo, { replace: true });
    } catch (err: unknown) {
      setError(getFirebaseAuthErrorMessage(err, 'signin'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthEditorialLayout
      mode="signin"
      sessionLabel="Session · Verified Citizen Access"
      heading="Sign in to your workspace."
      subheading="Resume your eligibility checks, document proofs, and active scheme applications."
      switchPrompt="New to BenefitBridge?"
      switchActionLabel="Create an account"
      switchTo="/signup"
      companionEyebrow="Workspace Access · Citizen Case Manager"
      companionHeading={
        <>
          Your verified proofs and scheme rules,{' '}
          <span className="text-[#047857] dark:text-[#10B981]">ready when you return.</span>
        </>
      }
      companionDescription="Pick up directly inside your UID-isolated workspace with deterministic rule checks, Document Vault readiness, and server-proxied AI guidance."
    >
      <AuthErrorBanner message={error} />

      <form onSubmit={handleEmailLogin} className="space-y-4">
        <AuthEmailField value={email} onChange={setEmail} disabled={loading} />

        <AuthPasswordField
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
          disabled={loading}
        />

        <div className="pt-1">
          <AuthPrimaryButton
            label="Sign In"
            loadingLabel="Signing in..."
            isLoading={loading}
          />
        </div>
      </form>

      <AuthDivider />

      <GoogleAuthButton
        onClick={handleGoogle}
        disabled={loading}
        label="Continue with Google"
      />
    </AuthEditorialLayout>
  );
}
