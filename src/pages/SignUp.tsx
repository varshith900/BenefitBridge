import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { useAuth } from '../hooks/useAuth';
import { auth } from '../lib/firebase';
import { getFirebaseAuthErrorMessage } from '../lib/authErrors';
import { triggerWelcomeEmail } from '../services/emailService';
import { AuthEditorialLayout } from '../components/auth/AuthEditorialLayout';
import {
  AuthDivider,
  AuthEmailField,
  AuthErrorBanner,
  AuthPasswordField,
  AuthPrimaryButton,
  GoogleAuthButton,
} from '../components/auth/AuthFormPrimitives';

export function SignUp() {
  const { signInWithGoogle } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleEmailSignUp = async (e: FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setError('Please fill in all fields');
      return;
    }
    if (password.length < 6) {
      setError('Password should be at least 6 characters.');
      return;
    }

    setError('');
    setLoading(true);
    try {
      const credential = await createUserWithEmailAndPassword(auth, email, password);
      void triggerWelcomeEmail(credential.user);
      navigate('/onboarding', { replace: true });
    } catch (err: unknown) {
      setError(getFirebaseAuthErrorMessage(err, 'signup'));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    setLoading(true);
    try {
      await signInWithGoogle();
      navigate('/onboarding', { replace: true });
    } catch (err: unknown) {
      setError(getFirebaseAuthErrorMessage(err, 'signup'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthEditorialLayout
      mode="signup"
      sessionLabel="New Profile · UID-Isolated Setup"
      heading="Create your citizen account."
      subheading="Set up your eligibility profile once to match central and state welfare schemes."
      switchPrompt="Already registered?"
      switchActionLabel="Sign in"
      switchTo="/login"
      companionEyebrow="Account Provisioning · Direct Portal Workflow"
      companionHeading={
        <>
          One structured profile for every{' '}
          <span className="text-[#047857] dark:text-[#10B981]">eligible benefit.</span>
        </>
      }
      companionDescription="BenefitBridge isolates your identity documents per account, evaluates official eligibility criteria deterministically, and links directly to government portals."
    >
      <AuthErrorBanner message={error} />

      <form onSubmit={handleEmailSignUp} className="space-y-4">
        <AuthEmailField value={email} onChange={setEmail} disabled={loading} />

        <AuthPasswordField
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          hint="Min. 6 characters"
          disabled={loading}
        />

        <div className="pt-1">
          <AuthPrimaryButton
            label="Create Account"
            loadingLabel="Creating account..."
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

      <p className="mt-5 text-[12px] leading-relaxed text-center text-[#475569] dark:text-[#94A3B8]">
        By creating an account, you agree to our{' '}
        <Link
          to="/terms"
          className="font-medium text-[#0F172A] dark:text-[#F8FAFC] hover:text-[#047857] dark:hover:text-[#10B981] underline underline-offset-4 transition-colors"
        >
          Terms of Service
        </Link>{' '}
        and{' '}
        <Link
          to="/privacy"
          className="font-medium text-[#0F172A] dark:text-[#F8FAFC] hover:text-[#047857] dark:hover:text-[#10B981] underline underline-offset-4 transition-colors"
        >
          Privacy Policy
        </Link>
        .
      </p>
    </AuthEditorialLayout>
  );
}
