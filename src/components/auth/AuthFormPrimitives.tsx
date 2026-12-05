import { useState } from 'react';
import { AlertCircle, Eye, EyeOff, Loader2, Lock, Mail } from 'lucide-react';
import { cn } from '../../lib/utils';
import { useLanguage } from '../../hooks/useLanguage';

export function AuthErrorBanner({ message }: { message: string }) {
  if (!message) return null;

  return (
    <div
      role="alert"
      className="mb-5 rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50/90 dark:bg-red-950/40 px-4 py-3 flex items-start gap-3"
    >
      <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
      <p className="text-[13px] leading-relaxed font-medium text-red-800 dark:text-red-200">
        {message}
      </p>
    </div>
  );
}

interface AuthEmailFieldProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}

export function AuthEmailField({
  id = 'email',
  value,
  onChange,
  disabled,
}: AuthEmailFieldProps) {
  const { t } = useLanguage();
  return (
    <div>
      <label
        htmlFor={id}
        className="block text-[13px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] mb-1.5"
      >
        {t('auth.emailLabel')}
      </label>
      <div className="relative">
        <div className="pointer-events-none absolute inset-y-0 left-0 pl-3.5 flex items-center">
          <Mail className="w-4 h-4 text-[#475569] dark:text-[#94A3B8]" />
        </div>
        <input
          id={id}
          type="email"
          autoComplete="email"
          required
          disabled={disabled}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="citizen@example.com"
          className={cn(
            'block w-full h-11 pl-10 pr-3.5 rounded-lg text-sm',
            'border border-[#E5E7EB] dark:border-white/[0.12]',
            'bg-[#FFFFFF] dark:bg-[#090D16] text-[#0F172A] dark:text-[#F8FAFC]',
            'placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B]',
            'focus:outline-none focus:ring-2 focus:ring-[#047857]/20 dark:focus:ring-[#10B981]/25',
            'focus:border-[#047857] dark:focus:border-[#10B981]',
            'disabled:opacity-60 disabled:cursor-not-allowed transition-colors'
          )}
        />
      </div>
    </div>
  );
}

interface AuthPasswordFieldProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: 'current-password' | 'new-password';
  hint?: string;
  disabled?: boolean;
}

export function AuthPasswordField({
  id = 'password',
  value,
  onChange,
  autoComplete,
  hint,
  disabled,
}: AuthPasswordFieldProps) {
  const [showPassword, setShowPassword] = useState(false);
  const { t } = useLanguage();

  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <label
          htmlFor={id}
          className="block text-[13px] font-semibold text-[#0F172A] dark:text-[#F8FAFC]"
        >
          {t('auth.passwordLabel')}
        </label>
        {hint && (
          <span className="font-mono text-[10px] uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]">
            {hint}
          </span>
        )}
      </div>
      <div className="relative">
        <div className="pointer-events-none absolute inset-y-0 left-0 pl-3.5 flex items-center">
          <Lock className="w-4 h-4 text-[#475569] dark:text-[#94A3B8]" />
        </div>
        <input
          id={id}
          type={showPassword ? 'text' : 'password'}
          autoComplete={autoComplete}
          required
          disabled={disabled}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="••••••••"
          className={cn(
            'block w-full h-11 pl-10 pr-11 rounded-lg text-sm',
            'border border-[#E5E7EB] dark:border-white/[0.12]',
            'bg-[#FFFFFF] dark:bg-[#090D16] text-[#0F172A] dark:text-[#F8FAFC]',
            'placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B]',
            'focus:outline-none focus:ring-2 focus:ring-[#047857]/20 dark:focus:ring-[#10B981]/25',
            'focus:border-[#047857] dark:focus:border-[#10B981]',
            'disabled:opacity-60 disabled:cursor-not-allowed transition-colors'
          )}
        />
        <button
          type="button"
          onClick={() => setShowPassword((prev) => !prev)}
          disabled={disabled}
          aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
          className="absolute inset-y-0 right-0 px-3 flex items-center justify-center text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] focus-visible:outline-none focus-visible:text-[#047857] dark:focus-visible:text-[#10B981] transition-colors cursor-pointer disabled:opacity-50"
        >
          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
}

interface AuthPrimaryButtonProps {
  label: string;
  loadingLabel: string;
  isLoading: boolean;
}

export function AuthPrimaryButton({
  label,
  loadingLabel,
  isLoading,
}: AuthPrimaryButtonProps) {
  return (
    <button
      type="submit"
      disabled={isLoading}
      className={cn(
        'w-full h-11 inline-flex items-center justify-center gap-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer',
        'bg-[#047857] hover:bg-[#065F46] text-white',
        'dark:bg-[#10B981] dark:hover:bg-[#059669] dark:text-[#090D16]',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#047857] dark:focus-visible:ring-[#10B981] dark:focus-visible:ring-offset-[#111827]',
        'disabled:opacity-60 disabled:cursor-not-allowed'
      )}
    >
      {isLoading && <Loader2 className="w-4 h-4 animate-spin" />}
      <span>{isLoading ? loadingLabel : label}</span>
    </button>
  );
}

export function AuthDivider() {
  const { t } = useLanguage();
  return (
    <div className="my-6 relative">
      <div className="absolute inset-0 flex items-center" aria-hidden="true">
        <div className="w-full border-t border-[#E5E7EB] dark:border-white/[0.08]" />
      </div>
      <div className="relative flex justify-center">
        <span className="px-3 bg-[#FFFFFF] dark:bg-[#111827] font-mono text-[11px] uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]">
          {t('auth.orContinueWith')}
        </span>
      </div>
    </div>
  );
}

interface GoogleAuthButtonProps {
  onClick: () => void;
  disabled: boolean;
  label?: string;
}

export function GoogleAuthButton({
  onClick,
  disabled,
  label,
}: GoogleAuthButtonProps) {
  const { t } = useLanguage();
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'w-full h-11 inline-flex items-center justify-center gap-2.5 rounded-lg text-sm font-semibold transition-colors cursor-pointer',
        'border border-[#E5E7EB] dark:border-white/[0.12]',
        'bg-[#FFFFFF] dark:bg-[#161F33] text-[#0F172A] dark:text-[#F8FAFC]',
        'hover:bg-[#FAF9F6] dark:hover:bg-[#1E293B] hover:border-[#0F172A]/20 dark:hover:border-white/20',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#047857] dark:focus-visible:ring-[#10B981] dark:focus-visible:ring-offset-[#111827]',
        'disabled:opacity-60 disabled:cursor-not-allowed'
      )}
    >
      <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
          fill="#4285F4"
        />
        <path
          d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
          fill="#34A853"
        />
        <path
          d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
          fill="#FBBC05"
        />
        <path
          d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
          fill="#EA4335"
        />
      </svg>
      <span>{label || t('auth.continueWithGoogle')}</span>
    </button>
  );
}
