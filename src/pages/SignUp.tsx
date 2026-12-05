import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../hooks/useLanguage';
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
  const { t } = useLanguage();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleEmailSignUp = async (e: FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setError(t('auth.fillAllFields'));
      return;
    }
    if (password.length < 6) {
      setError(t('auth.passwordMinLength'));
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
      sessionLabel={t('auth.signup.sessionLabel')}
      heading={t('auth.signup.heading')}
      subheading={t('auth.signup.subheading')}
      switchPrompt={t('auth.signup.switchPrompt')}
      switchActionLabel={t('auth.signup.switchAction')}
      switchTo="/login"
      companionEyebrow={t('auth.signup.companionEyebrow')}
      companionHeading={
        <>
          {t('auth.signup.companionHeadingPrefix')}{' '}
          <span className="text-[#047857] dark:text-[#10B981]">
            {t('auth.signup.companionHeadingHighlight')}
          </span>
        </>
      }
      companionDescription={t('auth.signup.companionDesc')}
    >
      <AuthErrorBanner message={error} />

      <form onSubmit={handleEmailSignUp} className="space-y-4">
        <AuthEmailField value={email} onChange={setEmail} disabled={loading} />

        <AuthPasswordField
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          hint={t('auth.signup.passwordHint')}
          disabled={loading}
        />

        <div className="pt-1">
          <AuthPrimaryButton
            label={t('auth.signup.submit')}
            loadingLabel={t('auth.signup.submitting')}
            isLoading={loading}
          />
        </div>
      </form>

      <AuthDivider />

      <GoogleAuthButton
        onClick={handleGoogle}
        disabled={loading}
        label={t('auth.continueWithGoogle')}
      />

      <p className="mt-5 text-[12px] leading-relaxed text-center text-[#475569] dark:text-[#94A3B8]">
        {t('auth.signup.termsPrefix')}{' '}
        <Link
          to="/terms"
          className="font-medium text-[#0F172A] dark:text-[#F8FAFC] hover:text-[#047857] dark:hover:text-[#10B981] underline underline-offset-4 transition-colors"
        >
          {t('auth.signup.termsOfService')}
        </Link>{' '}
        {t('auth.signup.and')}{' '}
        <Link
          to="/privacy"
          className="font-medium text-[#0F172A] dark:text-[#F8FAFC] hover:text-[#047857] dark:hover:text-[#10B981] underline underline-offset-4 transition-colors"
        >
          {t('auth.signup.privacyPolicy')}
        </Link>
        .
      </p>
    </AuthEditorialLayout>
  );
}
