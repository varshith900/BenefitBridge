import { useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../hooks/useLanguage';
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
import {
  AuthModeTabs,
  AuthPhoneField,
  AuthPinField,
  type AuthMode,
} from '../components/auth/PhonePinFields';

interface LocationState {
  from?: {
    pathname?: string;
    search?: string;
    hash?: string;
  };
}

export function Login() {
  const { signInWithGoogle, signInWithPhonePin } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();

  const [authMode, setAuthMode] = useState<AuthMode>('phone-pin');
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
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

  const handlePhonePinLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (!phone || !pin) {
      setError(t('auth.fillAllFields'));
      return;
    }

    setError('');
    setLoading(true);
    try {
      await signInWithPhonePin(phone, pin);
      navigate(redirectTo, { replace: true });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('auth.mobilePinInvalid'));
    } finally {
      setLoading(false);
    }
  };

  const handleEmailLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setError(t('auth.fillAllFields'));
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
      sessionLabel={t('auth.login.sessionLabel')}
      heading={t('auth.login.heading')}
      subheading={t('auth.login.subheading')}
      switchPrompt={t('auth.login.switchPrompt')}
      switchActionLabel={t('auth.login.switchAction')}
      switchTo="/signup"
      companionEyebrow={t('auth.login.companionEyebrow')}
      companionHeading={
        <>
          {t('auth.login.companionHeadingPrefix')}{' '}
          <span className="text-[#047857] dark:text-[#10B981]">
            {t('auth.login.companionHeadingHighlight')}
          </span>
        </>
      }
      companionDescription={t('auth.login.companionDesc')}
    >
      <AuthModeTabs
        mode={authMode}
        onChange={(mode) => {
          setAuthMode(mode);
          setError('');
        }}
        disabled={loading}
      />

      <AuthErrorBanner message={error} />

      {authMode === 'phone-pin' ? (
        <form onSubmit={handlePhonePinLogin} className="space-y-4">
          <AuthPhoneField value={phone} onChange={setPhone} disabled={loading} />

          <AuthPinField
            label={t('auth.login.pinLabel')}
            value={pin}
            onChange={setPin}
            disabled={loading}
          />

          <div className="pt-1">
            <AuthPrimaryButton
              label={t('auth.login.submit')}
              loadingLabel={t('auth.login.submitting')}
              isLoading={loading}
            />
          </div>
        </form>
      ) : (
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
              label={t('auth.login.submit')}
              loadingLabel={t('auth.login.submitting')}
              isLoading={loading}
            />
          </div>
        </form>
      )}

      <AuthDivider />

      <GoogleAuthButton
        onClick={handleGoogle}
        disabled={loading}
        label={t('auth.continueWithGoogle')}
      />
    </AuthEditorialLayout>
  );
}
